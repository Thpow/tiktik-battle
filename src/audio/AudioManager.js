const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const AudioSynthesizer = require('./AudioSynthesizer');
const { AUDIO, VIDEO } = require('../config/constants');

const execAsync = promisify(exec);

class AudioManager {
    constructor(battleId) {
        this.battleId = battleId;
        this.audioEvents = [];
        this.synthesizer = new AudioSynthesizer();
        this.tempDir = path.join(process.cwd(), 'output', 'audio', battleId);
        this.soundFiles = {};
    }

    /**
     * Add an audio event to be played at a specific time
     * @param {string} type - Type of sound (SWORD_HIT, WALL_BOUNCE, etc.)
     * @param {number} timestamp - Time in milliseconds when the sound should play
     * @param {Object} options - Additional options (volume, pitch variation, etc.)
     */
    addEvent(type, timestamp, options = {}) {
        this.audioEvents.push({
            type,
            timestamp,
            volume: options.volume || 1.0,
            variation: options.variation || 1.0,
            ...options
        });
    }

    /**
     * Add a sword hitting player sound with variation based on damage/intensity
     */
    addSwordHitPlayer(timestamp, damage) {
        // Vary pitch based on damage - higher damage = lower pitch (more impact)
        const variation = 1.0 - (damage / 100) * 0.2; // Range: 0.8 to 1.0
        const volume = 0.8 + (damage / 100) * 0.2;     // Range: 0.8 to 1.0
        
        this.addEvent('SWORD_HIT_PLAYER', timestamp, { 
            volume, 
            variation,
            damage 
        });
    }

    /**
     * Add a sword clash sound (sword hitting sword)
     */
    addSwordClash(timestamp) {
        // Random variation for metallic ring variety
        const variation = 0.9 + Math.random() * 0.2; // Range: 0.9 to 1.1
        
        this.addEvent('SWORD_CLASH', timestamp, { 
            volume: 0.85, 
            variation
        });
    }

    /**
     * Add a wall bounce sound with variation
     */
    addWallBounce(timestamp, velocity) {
        // Vary pitch based on velocity
        const variation = 0.8 + (Math.min(velocity, 20) / 20) * 0.4; // Range: 0.8 to 1.2
        const volume = 0.4 + (Math.min(velocity, 20) / 20) * 0.4;     // Range: 0.4 to 0.8
        
        this.addEvent('WALL_BOUNCE', timestamp, { 
            volume, 
            variation,
            velocity 
        });
    }

    /**
     * Add character collision sound with velocity-based variation
     */
    addCharacterBounce(timestamp, velocity = 8) {
        // Vary pitch and volume based on velocity (softer for ASMR)
        const variation = 0.85 + (Math.min(velocity, 20) / 20) * 0.3; // Range: 0.85 to 1.15
        const volume = 0.35 + (Math.min(velocity, 20) / 20) * 0.25;   // Range: 0.35 to 0.6 (reduced)
        
        this.addEvent('CHARACTER_BOUNCE', timestamp, { 
            volume, 
            variation,
            velocity 
        });
    }

    /**
     * Add death sound
     */
    addDeath(timestamp, characterId) {
        this.addEvent('DEATH', timestamp, { 
            volume: 0.7,
            characterId 
        });
    }

    /**
     * Add winner fanfare
     */
    addWinner(timestamp) {
        this.addEvent('WINNER', timestamp, { 
            volume: 0.9 
        });
    }

    /**
     * Prepare all audio files for the battle
     */
    async prepareAudioFiles() {
        // Ensure temp directory exists
        await fs.mkdir(this.tempDir, { recursive: true });

        // Get unique sound types needed
        const soundTypes = [...new Set(this.audioEvents.map(e => e.type))];

        // Generate sound files with variations
        for (const type of soundTypes) {
            const events = this.audioEvents.filter(e => e.type === type);
            
            // Generate a few variations for each sound type
            const variations = [...new Set(events.map(e => e.variation || 1.0))];
            
            for (const variation of variations) {
                const filename = `${type.toLowerCase()}_${variation.toFixed(2)}.wav`;
                const filepath = path.join(this.tempDir, filename);
                
                await this.synthesizer.generateSound(type, filepath, variation);
                
                // Store the file path for later use
                const key = `${type}_${variation.toFixed(2)}`;
                this.soundFiles[key] = filepath;
            }
        }

        console.log(`✅ Generated ${Object.keys(this.soundFiles).length} sound files`);
    }

    /**
     * Generate background music for the entire video duration
     */
    async generateBackgroundMusic(duration) {
        const bgMusicPath = path.join(this.tempDir, 'background_music.wav');
        await this.synthesizer.generateBackgroundMusic(duration / 1000, bgMusicPath);
        this.soundFiles['BACKGROUND_MUSIC'] = bgMusicPath;
        return bgMusicPath;
    }

    /**
     * Create an FFmpeg filter complex string for mixing all audio
     */
    createFFmpegFilterComplex() {
        let inputIndex = 1; // Start from 1 (0 is video)
        const inputs = [];
        const delays = [];
        const volumes = [];

        // Sort events by timestamp
        const sortedEvents = [...this.audioEvents].sort((a, b) => a.timestamp - b.timestamp);

        // Create filter chain for each audio event
        for (const event of sortedEvents) {
            const key = `${event.type}_${(event.variation || 1.0).toFixed(2)}`;
            const soundFile = this.soundFiles[key];
            
            if (!soundFile) continue;

            inputs.push(`-i "${soundFile}"`);
            
            // Apply delay and volume
            const delayMs = Math.round(event.timestamp);
            const volume = event.volume || 1.0;
            
            delays.push(`[${inputIndex}:a]adelay=delays=${delayMs}:all=1,volume=${volume}[a${inputIndex}]`);
            volumes.push(`[a${inputIndex}]`);
            
            inputIndex++;
        }

        // Add background music if enabled
        if (this.soundFiles['BACKGROUND_MUSIC'] && AUDIO.BACKGROUND_MUSIC.enabled) {
            inputs.push(`-i "${this.soundFiles['BACKGROUND_MUSIC']}"`);
            delays.push(`[${inputIndex}:a]volume=${AUDIO.BACKGROUND_MUSIC.volume}[bg]`);
            volumes.push(`[bg]`);
            inputIndex++;
        }

        // Mix all audio streams
        const mixInputs = volumes.join('');
        const filterComplex = [
            ...delays,
            `${mixInputs}amix=inputs=${volumes.length}:duration=longest:dropout_transition=0[audio]`
        ].join(';');

        return {
            inputs: inputs.join(' '),
            filterComplex,
            outputAudioMap: '-map "[audio]"'
        };
    }

    /**
     * Export audio configuration for FFmpeg video encoding with audio limiting
     */
    async exportForVideo(videoDuration) {
        if (this.audioEvents.length === 0) {
            console.log('No audio events to export');
            return null;
        }

        // Apply audio limiting for ASMR-like smoothness
        this.applyAudioLimiting();

        // Prepare audio files with variations
        await this.prepareAudioFiles();

        // Build FFmpeg filter complex
        const audioConfig = this.createFFmpegFilterComplex();
        
        return {
            audioInputs: audioConfig.inputs,
            filterComplex: audioConfig.filterComplex,
            audioMap: audioConfig.outputAudioMap
        };
    }

    /**
     * Apply audio limiting to prevent chaos and create ASMR-like smoothness
     */
    applyAudioLimiting() {
        // Sort events by timestamp
        this.audioEvents.sort((a, b) => a.timestamp - b.timestamp);
        
        // Apply volume ducking when too many sounds play at once
        const windowSize = 100; // 100ms window
        
        for (let i = 0; i < this.audioEvents.length; i++) {
            const event = this.audioEvents[i];
            
            // Count nearby events
            let nearbyCount = 0;
            for (let j = 0; j < this.audioEvents.length; j++) {
                if (i !== j) {
                    const timeDiff = Math.abs(this.audioEvents[j].timestamp - event.timestamp);
                    if (timeDiff < windowSize) {
                        nearbyCount++;
                    }
                }
            }
            
            // Reduce volume when crowded (ASMR smoothing)
            if (nearbyCount > 0) {
                const duckingFactor = 1 / (1 + nearbyCount * 0.2); // Gentle ducking
                event.volume *= duckingFactor;
            }
            
            // Extra ducking for wall bounces during chaos
            if (event.type === 'WALL_BOUNCE' && nearbyCount > 2) {
                event.volume *= 0.6; // Additional reduction for wall bounces
            }
        }
        
        console.log('✨ Applied audio limiting for smooth ASMR experience');
    }

    /**
     * Get statistics about audio events
     */
    getStats() {
        const stats = {};
        this.audioEvents.forEach(event => {
            stats[event.type] = (stats[event.type] || 0) + 1;
        });
        return stats;
    }

    /**
     * Clean up temporary audio files
     */
    async cleanup() {
        try {
            await fs.rm(this.tempDir, { recursive: true, force: true });
        } catch (error) {
            console.warn('Could not clean up audio files:', error.message);
        }
    }
}

module.exports = AudioManager;
