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
            DAMAGE: 5, // Reduced for longer battles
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
    }
};
