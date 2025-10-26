// Battle configuration constants
module.exports = {
    // Physics settings
    PHYSICS: {
        GRAVITY: { x: 0, y: 0 }, // NO GRAVITY - constant velocity!
        TIME_STEP: 1000 / 60,    // 60 FPS
        VELOCITY_ITERATIONS: 6,
        POSITION_ITERATIONS: 3
    },

    // Arena configurations
    ARENA: {
        WIDTH: 800,
        HEIGHT: 800,
        SHAPES: ['circle', 'square', 'hexagon', 'triangle', 'star', 'octagon'],
        WALL_THICKNESS: 20,
        MIN_SIZE: 600,
        MAX_SIZE: 800,
        BOUNDARY_SEGMENTS: 128 // More segments = better collision detection, prevents phase-through
    },

    // Character settings
    CHARACTER: {
        RADIUS: 25,
        MAX_HEALTH: 100,
        SPEED: 0,  // No active movement - only bouncing!
        INITIAL_VELOCITY: 8, // Random initial velocity magnitude - higher for more action
        MAX_VELOCITY: 20, // Maximum velocity to prevent infinite acceleration
        BOUNCE_SPEEDUP: 1.03, // Multiply speed by this on each bounce (3% increase)
        SPEED_BOOST_PER_BOUNCE: 0.01, // 1% speed increase per wall bounce
        RESTITUTION: 1.0, // PERFECT ELASTICITY - no energy loss!
        FRICTION: 0, // ZERO friction
        FRICTION_AIR: 0, // ZERO air resistance - constant velocity!
        DENSITY: 0.001, // Light mass
        HIT_COOLDOWN: 0, // No cooldown - immediate damage
        INVINCIBILITY_DURATION: 1000, // 1 second of invincibility after being hit
        COLORS: [
            '#FF6B6B', // Red
            '#4ECDC4', // Teal
            '#45B7D1', // Blue
            '#96CEB4', // Green
            '#FECA57', // Yellow
            '#DDA0DD', // Plum
            '#FF9FF3', // Pink
            '#54A0FF'  // Sky Blue
        ],
        JEDI_IMAGES: [
            'yoda', 'luke', 'obiwan', 'mace', 'anakin', 'ahsoka', 'qui-gon', 'rey'
        ]
    },

    // Weapon configurations
    WEAPONS: {
        SWORD: {
            LENGTH: 60,
            WIDTH: 8,
            DAMAGE: 5, // Damage per hit
            BASE_ROTATION_SPEED: 0.15, // Base rotation speed at full health
            MAX_ROTATION_SPEED: 0.35, // Maximum rotation speed at low health
            ORBIT_RADIUS: 40, // Distance from character center
            COOLDOWN: 500,
            CLASH_DISTANCE: 15, // Distance for sword clash detection
            LIGHTSABER_COLORS: [
                '#00FF00', // Green
                '#0000FF', // Blue
                '#FF0000', // Red
                '#FF00FF', // Purple/Magenta
                '#FFFF00', // Yellow
                '#00FFFF', // Cyan
                '#FFA500', // Orange
                '#FFFFFF'  // White
            ]
        },
        GUN: {
            BULLET_SPEED: 10, // Reduced bullet speed
            BULLET_RADIUS: 5,
            DAMAGE: 5, // Reduced for longer battles
            FIRE_RATE: 400, // Slower fire rate
            RANGE: 400
        }
    },

    // Battle settings
    BATTLE: {
        MAX_DURATION: 60000, // 60 seconds
        MIN_DURATION: 5000,  // 5 seconds
        OPTIMAL_DURATION: { MIN: 15000, MAX: 30000 }, // 15-30 seconds
        SIMULATION_SPEED: 10, // Run 10x faster when headless
        FREEZE_FRAME_DURATION: 100, // Milliseconds to freeze on hit
        KNOCKBACK_FORCE: 0.04, // Moderate knockback - balanced for combat flow
        CHARACTER_BOUNCE_MULTIPLIER: 1.5 // Extra bounce between characters
    },

    // Intensity metrics thresholds
    METRICS: {
        INTENSITY_THRESHOLD: 0.75,
        WEIGHTS: {
            CLOSENESS: 0.30,
            LEAD_CHANGES: 0.25,
            ACTION_DENSITY: 0.20,
            COMEBACK_FACTOR: 0.15,
            DURATION_SCORE: 0.10
        },
        COMEBACK_THRESHOLD: 30, // 30% health deficit recovery
        OPTIMAL_LEAD_CHANGES: 5
    },

    // Video rendering settings
    VIDEO: {
        WIDTH: 1080,
        HEIGHT: 1920,
        FPS: 30,
        BITRATE: '8000k',
        CODEC: 'libx264',
        PRESET: 'medium',
        CRF: 23,
        FORMAT: 'mp4'
    },

    // Audio settings - Synthesized waveform sounds
    AUDIO: {
        SAMPLE_RATE: 44100,
        BIT_DEPTH: 16,
        CHANNELS: 2,
        
        // Sound effect definitions using waveforms
        SOUNDS: {
            SWORD_HIT_PLAYER: {
                waveform: 'sawtooth',  // Harsh, cutting sound for hitting flesh
                frequency: 120,        // Low frequency for impact
                duration: 0.2,         // 200ms
                volume: 0.9,
                envelope: { attack: 0.01, decay: 0.08, sustain: 0.4, release: 0.11 },
                modulation: { type: 'pitch', amount: -60, time: 0.15 }  // Deep pitch bend down
            },
            SWORD_CLASH: {
                waveform: 'square',    // Metallic clang sound
                frequency: 880,        // High frequency for metal-on-metal
                duration: 0.12,        // 120ms - shorter, sharper
                volume: 0.85,
                envelope: { attack: 0.001, decay: 0.04, sustain: 0.2, release: 0.079 },
                modulation: { type: 'pitch', amount: 150, time: 0.06 }  // Quick pitch up for metallic ring
            },
            WALL_BOUNCE: {
                waveform: 'sine',      // Smooth bounce sound (ASMR-friendly)
                frequency: 440,        // A4 note
                duration: 0.08,        // 80ms - shorter for less overlap
                volume: 0.4,           // Reduced for gentler sound
                envelope: { attack: 0.001, decay: 0.015, sustain: 0.15, release: 0.064 },
                modulation: { type: 'pitch', amount: 80, time: 0.04 }  // Gentler pitch up
            },
            WINNER: {
                waveform: 'square',    // Victory fanfare
                frequency: 523,        // C5 note
                duration: 1.5,         // 1.5 seconds
                volume: 0.9,
                envelope: { attack: 0.05, decay: 0.2, sustain: 0.8, release: 1.25 },
                arpeggio: [523, 659, 784, 1047]  // C-E-G-C major chord arpeggio
            },
            CHARACTER_BOUNCE: {
                waveform: 'triangle',  // Softer collision (ASMR-friendly)
                frequency: 330,        // E4 note - slightly higher for distinction
                duration: 0.09,        // 90ms
                volume: 0.45,          // Reduced for gentler sound
                envelope: { attack: 0.002, decay: 0.015, sustain: 0.12, release: 0.073 },
                modulation: { type: 'pitch', amount: 60, time: 0.05 }  // Gentle pitch variation
            },
            DEATH: {
                waveform: 'sawtooth',  // Harsh defeat sound
                frequency: 100,        // Low frequency
                duration: 0.8,         // 800ms
                volume: 0.7,
                envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.69 },
                modulation: { type: 'pitch', amount: -80, time: 0.8 }  // Pitch drop
            }
        },
        
        // Background music using layered waveforms
        BACKGROUND_MUSIC: {
            enabled: true,
            volume: 0.15,          // Lower volume for background
            tempo: 120,            // BPM
            layers: [
                { waveform: 'sine', frequency: 110, pattern: 'bass' },     // Bass line
                { waveform: 'square', frequency: 440, pattern: 'melody' }  // Lead melody
            ]
        }
    }
};
