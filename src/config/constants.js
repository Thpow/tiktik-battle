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
        INITIAL_VELOCITY: 8, // Random initial velocity magnitude - faster action
        MAX_VELOCITY: 18, // Maximum velocity to prevent infinite acceleration
        BOUNCE_SPEEDUP: 1.025, // Multiply speed by this on each bounce (2.5% increase)
        SPEED_BOOST_PER_BOUNCE: 0.01, // 1% speed increase per wall bounce
        MAGNETISM_STRENGTH: 0.15, // Subtle magnetism pulling characters together
        MAGNETISM_RANGE: 250, // Range at which magnetism starts to apply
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
            BASE_ROTATION_SPEED: 0.08, // Base rotation speed at full health (slower)
            MAX_ROTATION_SPEED: 0.18, // Maximum rotation speed at low health (slower)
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
        FPS: 60,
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
        
        // Sound effects configuration - 4 specific sounds
        SOUNDS: {
            SWORD_HIT: {
                waveform: 'sawtooth',  // Harsh impact when sword hits player
                frequency: 180,        // Mid-low impact
                duration: 0.12,
                volume: 0.9,
                envelope: { attack: 0.001, decay: 0.04, sustain: 0.25, release: 0.079 },
                modulation: { type: 'pitch', amount: -60, time: 0.08 }
            },
            SWORD_CLASH: {
                waveform: 'square',    // Metallic clang when swords collide
                frequency: 880,        // High pitched metal ring
                duration: 0.1,
                volume: 0.85,
                envelope: { attack: 0.001, decay: 0.03, sustain: 0.15, release: 0.069 },
                modulation: { type: 'pitch', amount: 150, time: 0.05 }
            },
            BODY_HIT: {
                waveform: 'triangle',  // Soft thud when bodies collide
                frequency: 220,        // Low-mid frequency
                duration: 0.08,
                volume: 0.6,
                envelope: { attack: 0.002, decay: 0.02, sustain: 0.1, release: 0.058 },
                modulation: { type: 'pitch', amount: 40, time: 0.04 }
            },
            BORDER_BOOP: {
                waveform: 'sine',      // Clean boop when hitting arena wall
                frequency: 440,        // A4 note
                duration: 0.06,
                volume: 0.5,
                envelope: { attack: 0.001, decay: 0.01, sustain: 0.08, release: 0.049 },
                modulation: { type: 'pitch', amount: 100, time: 0.03 }
            },
            DEATH: {
                waveform: 'sawtooth',
                frequency: 100,
                duration: 0.8,
                volume: 0.7,
                envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.69 },
                modulation: { type: 'pitch', amount: -80, time: 0.8 }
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
