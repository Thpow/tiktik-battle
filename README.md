# TikTok Battle Generator 🎮

Automatically generates 1000 physics-based battles, picks the most intense one, and renders it as a TikTok-ready video.

## What It Does

1. Simulates **1000 battles** with physics-based combat
2. Analyzes each battle's **intensity score**
3. Picks the **most intense battle**
4. Renders it as a **1080x1920 MP4 video**
5. Saves to `output/videos/`

**Runtime:** ~2-3 minutes total

## Quick Start

### Option 1: Local

```bash
# Install
npm install

# Run (generates 1000 battles + renders best one)
npm start
# or
node src/index.js
# or
make generate
```

### Option 2: Docker

```bash
# Build and run
docker-compose up
# or
make docker-build
make docker-run
```

**Output:** `output/videos/battle_xxx.mp4`

## Features

### Physics
- **Zero gravity** - constant velocity bouncing
- **Perfect elasticity** - no energy loss
- **1% speed boost per wall bounce** - gradual intensity buildup
- **Solid circular arena** - no phase-through
- **2-second invincibility** after being hit (golden glow effect)

### Combat
- **Orbiting lightsabers** with dynamic rotation
- **5 damage** per hit
- **Immediate damage** (no cooldown delays)
- **Freeze frames** on impact
- **Damage indicators** that float upward

### Video
- **1080x1920** vertical (TikTok format)
- **30 FPS**
- **Sound effects** (hits, bounces, clashes)
- **Visual effects** (freeze frames, invincibility shields)
- **Automatic rendering** of best battle

## How It Works

### Battle Simulation
- 2 characters spawn randomly inside circular arena
- Each gets random initial velocity
- Characters bounce off walls (speed increases 1% per bounce)
- Lightsabers orbit around characters
- Hit = 5 damage + 2 seconds invincibility
- Battle ends when one reaches 0 HP (max 60 seconds)

### Intensity Scoring

Each battle gets scored 0-1 based on:
- **Closeness (30%)** - How close the health bars stay
- **Lead Changes (25%)** - Back-and-forth action
- **Action Density (20%)** - Hits per second
- **Comeback Factor (15%)** - Dramatic reversals
- **Duration (10%)** - Optimal 15-30 seconds

**Target:** 0.75+ for "INTENSE" rating

### Generation Process

1. Generate battles in batches of 50 (parallel)
2. Track best score continuously
3. Show progress every 100 battles
4. After 1000 battles, render the best one

**Typical Stats:**
- Best score: 0.75-0.85
- Average: 0.35-0.45  
- Battles above 0.75: 30-60
- Generation: 40-60 seconds
- Rendering: 30-90 seconds

## Project Structure

```
tiktikbattle/
├── src/
│   ├── config/
│   │   └── constants.js       # Physics & game constants
│   ├── simulation/
│   │   ├── Battle.js          # Battle simulation engine
│   │   ├── BattleGenerator.js # Generate & analyze 1000 battles
│   │   ├── Character.js       # Character physics & combat
│   │   └── Arena.js          # Circular arena with walls
│   ├── metrics/
│   │   └── IntensityAnalyzer.js # Battle intensity scoring
│   ├── rendering/
│   │   └── VideoRenderer.js   # Canvas rendering & FFmpeg
│   └── index.js              # Main entry point
├── output/
│   ├── videos/               # Final MP4 files
│   ├── battles/              # Battle JSON data
│   └── frames/               # Temporary PNG frames
├── Dockerfile
├── docker-compose.yml
├── package.json
└── README.md
```

## Configuration

Edit `src/config/constants.js` to customize:

```javascript
CHARACTER: {
    INITIAL_VELOCITY: 8,           // Starting speed
    SPEED_BOOST_PER_BOUNCE: 0.01,  // 1% speed increase per bounce
    INVINCIBILITY_DURATION: 2000,  // 2 seconds after hit
    MAX_HEALTH: 100
}

WEAPONS: {
    SWORD: {
        DAMAGE: 5,                  // Damage per hit
        ORBIT_RADIUS: 40,           // Distance from character
        ROTATION_SPEED: 0.15        // Rotation speed
    }
}

BATTLE: {
    MAX_DURATION: 60000,           // 60 second timeout
    SIMULATION_SPEED: 4            // 4x speedup for generation
}
```

## Requirements

- **Node.js** 18+
- **FFmpeg** (for video encoding)
- **Canvas dependencies** (for rendering)
  - Linux: `sudo apt-get install libcairo2-dev libjpeg-dev libpango1.0-dev libgif-dev librsvg2-dev`
  - macOS: `brew install pkg-config cairo pango libpng jpeg giflib librsvg`

## Output

### Video Files
`output/videos/battle_<timestamp>_<id>.mp4`

- **Resolution:** 1080x1920 (9:16 vertical)
- **Frame Rate:** 30 FPS
- **Codec:** H.264
- **Audio:** AAC stereo with sound effects
- **Duration:** Varies (15-60 seconds)
- **File Size:** 200-800 KB typically

### Battle Data
`output/battles/battle_<timestamp>_<id>.json`

Contains:
- Full battle state history
- Intensity metrics
- Event timeline
- Final statistics

## Development

```bash
# Clean output
make clean

# Install dependencies
make install

# Run generation
make generate
```

## Troubleshooting

### FFmpeg not found
```bash
# Ubuntu/Debian
sudo apt-get install ffmpeg

# macOS
brew install ffmpeg
```

### Canvas build errors
```bash
# Install system dependencies first
# Ubuntu/Debian:
sudo apt-get install build-essential libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev

# macOS:
brew install pkg-config cairo pango libpng jpeg giflib librsvg
```

### Out of memory
Reduce parallelism in `src/simulation/BattleGenerator.js`:
```javascript
parallelism: 2  // Default is 4
```

## License

MIT
