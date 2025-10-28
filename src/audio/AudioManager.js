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
     * 1. SWORD HIT PLAYER - when sword damages a character
     */
    addSwordHit(timestamp) {
        this.addEvent('SWORD_HIT', timestamp, { volume: 0.9, variation: 1.0 });
    }

    /**
     * 2. SWORD CLASH - when two swords collide
     */
    addSwordClash(timestamp) {
        this.addEvent('SWORD_CLASH', timestamp, { volume: 0.85, variation: 1.0 });
    }

    /**
     * 3. BODY HIT BODY - when two character bodies collide
     */
    addBodyHit(timestamp) {
        this.addEvent('BODY_HIT', timestamp, { volume: 0.6, variation: 1.0 });
    }

    /**
     * 4. BORDER BOOP - when character bounces off arena wall
     */
    addBorderBoop(timestamp) {
        this.addEvent('BORDER_BOOP', timestamp, { volume: 0.5, variation: 1.0 });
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

        // Prepare audio files with variations (NO audio limiting - let all sounds through)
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
