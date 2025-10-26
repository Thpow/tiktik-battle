const fs = require('fs').promises;
const path = require('path');
const { AUDIO } = require('../config/constants');

class AudioSynthesizer {
    constructor() {
        this.sampleRate = AUDIO.SAMPLE_RATE;
        this.bitDepth = AUDIO.BIT_DEPTH;
        this.channels = AUDIO.CHANNELS;
    }

    /**
     * Generate a waveform sound and save it as a WAV file
     * @param {string} soundType - Type of sound from AUDIO.SOUNDS
     * @param {string} outputPath - Path to save the WAV file
     * @param {number} variation - Optional variation factor (0.8 to 1.2) for pitch/speed
     */
    async generateSound(soundType, outputPath, variation = 1.0) {
        const soundConfig = AUDIO.SOUNDS[soundType];
        if (!soundConfig) {
            throw new Error(`Unknown sound type: ${soundType}`);
        }

        const duration = soundConfig.duration;
        const numSamples = Math.floor(this.sampleRate * duration);
        const samples = new Float32Array(numSamples);

        // Generate base waveform
        if (soundConfig.arpeggio) {
            // Generate arpeggio for winner sound
            this.generateArpeggio(samples, soundConfig, variation);
        } else {
            // Generate single tone with optional modulation
            this.generateTone(samples, soundConfig, variation);
        }

        // Apply envelope (ADSR)
        this.applyEnvelope(samples, soundConfig.envelope);

        // Apply volume
        this.applyVolume(samples, soundConfig.volume);

        // Convert to WAV and save
        const wavBuffer = this.createWAV(samples);
        await fs.writeFile(outputPath, wavBuffer);

        return outputPath;
    }

    generateTone(samples, config, variation = 1.0) {
        const frequency = config.frequency * variation;
        const waveform = config.waveform;
        const modulation = config.modulation;

        for (let i = 0; i < samples.length; i++) {
            const t = i / this.sampleRate;
            let currentFreq = frequency;

            // Apply pitch modulation if specified
            if (modulation && modulation.type === 'pitch') {
                const modProgress = Math.min(t / modulation.time, 1);
                currentFreq = frequency + (modulation.amount * modProgress);
            }

            samples[i] = this.generateWaveformSample(waveform, t, currentFreq);
        }
    }

    generateArpeggio(samples, config, variation = 1.0) {
        const notes = config.arpeggio;
        const noteDuration = config.duration / notes.length;
        const samplesPerNote = Math.floor(this.sampleRate * noteDuration);

        for (let noteIndex = 0; noteIndex < notes.length; noteIndex++) {
            const frequency = notes[noteIndex] * variation;
            const startSample = noteIndex * samplesPerNote;
            const endSample = Math.min(startSample + samplesPerNote, samples.length);

            for (let i = startSample; i < endSample; i++) {
                const t = (i - startSample) / this.sampleRate;
                samples[i] = this.generateWaveformSample(config.waveform, t, frequency);
            }
        }
    }

    generateWaveformSample(waveform, t, frequency) {
        const phase = 2 * Math.PI * frequency * t;

        switch (waveform) {
            case 'sine':
                return Math.sin(phase);

            case 'square':
                return Math.sin(phase) > 0 ? 1 : -1;

            case 'sawtooth':
                return 2 * ((frequency * t) % 1) - 1;

            case 'triangle':
                const p = (frequency * t) % 1;
                return p < 0.5 ? 4 * p - 1 : 3 - 4 * p;

            default:
                return Math.sin(phase); // Default to sine
        }
    }

    applyEnvelope(samples, envelope) {
        const { attack, decay, sustain, release } = envelope;
        const attackSamples = Math.floor(this.sampleRate * attack);
        const decaySamples = Math.floor(this.sampleRate * decay);
        const releaseSamples = Math.floor(this.sampleRate * release);
        const sustainSamples = samples.length - attackSamples - decaySamples - releaseSamples;

        let currentSample = 0;

        // Attack phase
        for (let i = 0; i < attackSamples && currentSample < samples.length; i++, currentSample++) {
            const amplitude = i / attackSamples;
            samples[currentSample] *= amplitude;
        }

        // Decay phase
        for (let i = 0; i < decaySamples && currentSample < samples.length; i++, currentSample++) {
            const amplitude = 1 - ((1 - sustain) * (i / decaySamples));
            samples[currentSample] *= amplitude;
        }

        // Sustain phase
        for (let i = 0; i < sustainSamples && currentSample < samples.length; i++, currentSample++) {
            samples[currentSample] *= sustain;
        }

        // Release phase
        for (let i = 0; i < releaseSamples && currentSample < samples.length; i++, currentSample++) {
            const amplitude = sustain * (1 - (i / releaseSamples));
            samples[currentSample] *= amplitude;
        }
    }

    applyVolume(samples, volume) {
        for (let i = 0; i < samples.length; i++) {
            samples[i] *= volume;
        }
    }

    createWAV(samples) {
        const length = samples.length;
        const arrayBuffer = new ArrayBuffer(44 + length * 2); // 44 byte header + 16-bit samples
        const view = new DataView(arrayBuffer);

        // WAV header
        const writeString = (offset, string) => {
            for (let i = 0; i < string.length; i++) {
                view.setUint8(offset + i, string.charCodeAt(i));
            }
        };

        writeString(0, 'RIFF');
        view.setUint32(4, 36 + length * 2, true);
        writeString(8, 'WAVE');
        writeString(12, 'fmt ');
        view.setUint32(16, 16, true); // fmt chunk size
        view.setUint16(20, 1, true); // PCM format
        view.setUint16(22, 1, true); // Mono
        view.setUint32(24, this.sampleRate, true);
        view.setUint32(28, this.sampleRate * 2, true); // Byte rate
        view.setUint16(32, 2, true); // Block align
        view.setUint16(34, 16, true); // Bits per sample
        writeString(36, 'data');
        view.setUint32(40, length * 2, true);

        // Convert float samples to 16-bit PCM
        let offset = 44;
        for (let i = 0; i < length; i++) {
            const sample = Math.max(-1, Math.min(1, samples[i]));
            view.setInt16(offset, sample * 0x7FFF, true);
            offset += 2;
        }

        return Buffer.from(arrayBuffer);
    }

    /**
     * Generate background music track
     */
    async generateBackgroundMusic(duration, outputPath) {
        const numSamples = Math.floor(this.sampleRate * duration);
        const samples = new Float32Array(numSamples);

        if (!AUDIO.BACKGROUND_MUSIC.enabled) {
            return null;
        }

        const tempo = AUDIO.BACKGROUND_MUSIC.tempo;
        const beatDuration = 60 / tempo; // Duration of one beat in seconds

        // Simple bass pattern (root note on beats)
        const bassFreq = 110; // A2
        for (let i = 0; i < numSamples; i++) {
            const t = i / this.sampleRate;
            const beatPosition = (t / beatDuration) % 4; // 4/4 time

            // Bass plays on beats 1 and 3
            if (beatPosition < 0.25 || (beatPosition >= 2 && beatPosition < 2.25)) {
                samples[i] += 0.3 * Math.sin(2 * Math.PI * bassFreq * t);
            }

            // Simple melody pattern
            const melodyFreqs = [440, 523, 659, 523]; // A4, C5, E5, C5
            const melodyIndex = Math.floor(beatPosition);
            const melodyFreq = melodyFreqs[melodyIndex];
            
            // Add some rhythmic variation
            if (beatPosition % 0.5 < 0.125) {
                samples[i] += 0.2 * this.generateWaveformSample('square', t, melodyFreq);
            }
        }

        // Apply overall volume
        this.applyVolume(samples, AUDIO.BACKGROUND_MUSIC.volume);

        // Save as WAV
        const wavBuffer = this.createWAV(samples);
        await fs.writeFile(outputPath, wavBuffer);

        return outputPath;
    }
}

module.exports = AudioSynthesizer;
