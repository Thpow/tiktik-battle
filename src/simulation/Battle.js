const Character = require('./Character');
const Arena = require('./Arena');
const { PHYSICS, BATTLE, CHARACTER, ARENA: ARENA_CONFIG, WEAPONS } = require('../config/constants');

class Battle {
    constructor(config = {}) {
        this.id = config.id || Date.now();
        this.seed = config.seed || Math.random();
        this.arenaShape = config.arenaShape || this.getRandomArenaShape();
        this.numCharacters = config.numCharacters || 2;
        
        // Battle state (NO PHYSICS ENGINE!)
        this.characters = [];
        this.arena = null;
        this.arenaCenter = { x: ARENA_CONFIG.WIDTH / 2, y: ARENA_CONFIG.HEIGHT / 2 };
        this.arenaRadius = ARENA_CONFIG.MIN_SIZE / 2;
        this.startTime = Date.now();
        this.currentTime = this.startTime;
        this.events = [];
        this.winner = null;
        this.isComplete = false;
        
        // Metrics tracking
        this.healthHistory = [];
        this.damageEvents = [];
        this.leadChanges = 0;
        this.lastLeader = null;
        
        this.initialize();
    }
    
    initialize() {
        // Create characters with random positions and velocities
        const lightsaberColors = this.getUniqueLightsaberColors(this.numCharacters);

        for (let i = 0; i < this.numCharacters; i++) {
            const spawnPoint = this.getRandomSpawnPoint();
            const baseColor = CHARACTER.COLORS[i % CHARACTER.COLORS.length];
            const lightsaberColor = lightsaberColors[i] || baseColor;
            
            // Random velocity direction
            const angle = Math.random() * Math.PI * 2;
            const speed = CHARACTER.INITIAL_VELOCITY;
            const initialVelocity = {
                x: Math.cos(angle) * speed,
                y: Math.sin(angle) * speed
            };
            
            const character = new Character(
                i,
                spawnPoint.x,
                spawnPoint.y,
                baseColor,
                initialVelocity,
                lightsaberColor
            );
            this.characters.push(character);
        }
        
        // Initialize freeze frame tracking
        this.freezeFrames = [];
        this.currentFreezeFrame = null;
        
        // Track last clash time between characters to prevent duplicate sounds
        this.lastClashTime = {};
        
        // Track events for audio (reset each frame)
        this.collisionEvents = [];
        this.bounceEvents = [];
        
        // Log initial state
        this.logEvent('battle_start', {
            arena: this.arenaShape,
            characters: this.characters.map(c => c.getState())
        });
    }
    
    getRandomSpawnPoint() {
        // Calculate safe spawn distance
        // Need room for character radius + sword orbit + sword length
        const characterRadius = CHARACTER.RADIUS;
        const swordReach = WEAPONS.SWORD.ORBIT_RADIUS + WEAPONS.SWORD.LENGTH;
        const minDistanceBetweenCharacters = (characterRadius + swordReach) * 2.5 + 40; // More spacing
        
        let attempts = 0;
        const maxAttempts = 100;
        
        while (attempts < maxAttempts) {
            const angle = Math.random() * Math.PI * 2;
            const margin = characterRadius + swordReach + 30;
            const maxRadius = this.arenaRadius - margin;
            const distance = (Math.random() * 0.5 + 0.3) * maxRadius; // Spawn between 30% and 80% of radius
            
            const position = {
                x: this.arenaCenter.x + Math.cos(angle) * distance,
                y: this.arenaCenter.y + Math.sin(angle) * distance
            };
            
            // Check if too close to any existing character
            let tooClose = false;
            for (const character of this.characters) {
                const dx = position.x - character.position.x;
                const dy = position.y - character.position.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                
                if (dist < minDistanceBetweenCharacters) {
                    tooClose = true;
                    break;
                }
            }
            
            if (!tooClose) {
                return position;
            }
            
            attempts++;
        }
        
        // Fallback: spawn at random safe distance (more spaced out)
        const angle = Math.random() * Math.PI * 2;
        const margin = characterRadius + swordReach + 30;
        const maxRadius = this.arenaRadius - margin;
        return {
            x: this.arenaCenter.x + Math.cos(angle) * maxRadius * 0.6,
            y: this.arenaCenter.y + Math.sin(angle) * maxRadius * 0.6
        };
    }
    
    simulate(headless = true) {
        const timeStep = headless ? PHYSICS.TIME_STEP * BATTLE.SIMULATION_SPEED : PHYSICS.TIME_STEP;
        
        while (!this.isComplete && this.currentTime - this.startTime < BATTLE.MAX_DURATION) {
            this.step(timeStep);
            
            if (!headless) {
                break;
            }
        }
        
        if (this.isComplete || this.currentTime - this.startTime >= BATTLE.MAX_DURATION) {
            this.finalizeBattle();
        }
        
        return this.getState();
    }
    
    step(deltaTime) {
        this.currentTime += deltaTime;
        
        // Clear event trackers for this frame
        this.collisionEvents = [];
        this.bounceEvents = [];
        
        // Check if we're in a freeze frame
        if (this.currentFreezeFrame) {
            const elapsed = this.currentTime - this.currentFreezeFrame.time;
            if (elapsed >= this.currentFreezeFrame.duration) {
                this.currentFreezeFrame = null;
            } else {
                return; // Skip update during freeze
            }
        }
        
        // Apply magnetism between characters
        this.applyMagnetism();
        
        // Update all characters
        this.characters.forEach(character => {
            if (!character.isDead) {
                character.update(deltaTime);
            }
        });
        
        // Check wall collisions and track bounces
        this.characters.forEach(character => {
            if (!character.isDead) {
                const bounced = character.bounceOffWall(this.arenaCenter.x, this.arenaCenter.y, this.arenaRadius);
                if (bounced) {
                    this.bounceEvents.push({
                        type: 'wall',
                        timestamp: this.currentTime,
                        characterId: character.id
                    });
                }
            }
        });
        
        // Check character-to-character collisions
        for (let i = 0; i < this.characters.length; i++) {
            if (this.characters[i].isDead) continue;
            
            for (let j = i + 1; j < this.characters.length; j++) {
                if (this.characters[j].isDead) continue;
                
                if (this.characters[i].collidesWith(this.characters[j])) {
                    this.characters[i].bounceOffCharacter(this.characters[j]);
                    
                    // Track body collision event
                    this.collisionEvents.push({
                        type: 'character',
                        timestamp: this.currentTime,
                        character1: i,
                        character2: j
                    });
                }
            }
        }
        
        // Check sword clashes FIRST (before damage checks)
        for (let i = 0; i < this.characters.length; i++) {
            if (this.characters[i].isDead) continue;
            
            for (let j = i + 1; j < this.characters.length; j++) {
                if (this.characters[j].isDead) continue;
                
                // Check if swords clash
                if (this.characters[i].swordClashesWith(this.characters[j])) {
                    this.handleSwordClash(i, j);
                }
            }
        }
        
        // Check sword hits (damage)
        for (let i = 0; i < this.characters.length; i++) {
            if (this.characters[i].isDead) continue;
            
            for (let j = 0; j < this.characters.length; j++) {
                if (i === j || this.characters[j].isDead) continue;
                
                // Check if character i's sword hits character j
                if (this.characters[i].swordHitsPoint(
                    this.characters[j].position.x,
                    this.characters[j].position.y,
                    this.characters[j].radius
                )) {
                    this.handleSwordHit(i, j);
                }
            }
        }
        
        // Check if battle is complete
        const aliveCharacters = this.characters.filter(c => !c.isDead);
        if (aliveCharacters.length <= 1) {
            this.isComplete = true;
        }
    }
    
    applyMagnetism() {
        // Apply subtle magnetism to pull characters together for more interactions
        for (let i = 0; i < this.characters.length; i++) {
            if (this.characters[i].isDead) continue;
            
            for (let j = i + 1; j < this.characters.length; j++) {
                if (this.characters[j].isDead) continue;
                
                const char1 = this.characters[i];
                const char2 = this.characters[j];
                
                const dx = char2.position.x - char1.position.x;
                const dy = char2.position.y - char1.position.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                // Only apply magnetism within range
                if (distance > 0 && distance < CHARACTER.MAGNETISM_RANGE) {
                    // Calculate magnetism force (stronger when closer)
                    const forceFactor = (1 - distance / CHARACTER.MAGNETISM_RANGE) * CHARACTER.MAGNETISM_STRENGTH;
                    const forceX = (dx / distance) * forceFactor;
                    const forceY = (dy / distance) * forceFactor;
                    
                    // Apply force to both characters (pull towards each other)
                    char1.velocity.x += forceX;
                    char1.velocity.y += forceY;
                    char2.velocity.x -= forceX;
                    char2.velocity.y -= forceY;
                    
                    // Cap velocity
                    const vel1 = Math.sqrt(char1.velocity.x ** 2 + char1.velocity.y ** 2);
                    if (vel1 > CHARACTER.MAX_VELOCITY) {
                        char1.velocity.x = (char1.velocity.x / vel1) * CHARACTER.MAX_VELOCITY;
                        char1.velocity.y = (char1.velocity.y / vel1) * CHARACTER.MAX_VELOCITY;
                    }
                    
                    const vel2 = Math.sqrt(char2.velocity.x ** 2 + char2.velocity.y ** 2);
                    if (vel2 > CHARACTER.MAX_VELOCITY) {
                        char2.velocity.x = (char2.velocity.x / vel2) * CHARACTER.MAX_VELOCITY;
                        char2.velocity.y = (char2.velocity.y / vel2) * CHARACTER.MAX_VELOCITY;
                    }
                }
            }
        }
    }
    
    getUniqueLightsaberColors(count) {
        const baseColors = [...WEAPONS.SWORD.LIGHTSABER_COLORS];
        
        // Shuffle to keep matchups visually varied
        for (let i = baseColors.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [baseColors[i], baseColors[j]] = [baseColors[j], baseColors[i]];
        }
        
        const colors = [];
        const used = new Set();
        
        for (let i = 0; i < count; i++) {
            if (baseColors.length > 0) {
                const color = baseColors.pop();
                colors.push(color);
                used.add(color);
            } else {
                const generated = this.generateAdditionalLightsaberColor(used.size);
                colors.push(generated);
                used.add(generated);
            }
        }
        
        return colors;
    }
    
    generateAdditionalLightsaberColor(index) {
        const goldenAngle = 137.508;
        const hue = (index * goldenAngle) % 360;
        return this.hslToHex(hue, 1, 0.5);
    }
    
    hslToHex(h, s, l) {
        const c = (1 - Math.abs(2 * l - 1)) * s;
        const hp = h / 60;
        const x = c * (1 - Math.abs((hp % 2) - 1));
        let r1 = 0;
        let g1 = 0;
        let b1 = 0;
        
        if (hp >= 0 && hp < 1) {
            r1 = c;
            g1 = x;
        } else if (hp >= 1 && hp < 2) {
            r1 = x;
            g1 = c;
        } else if (hp >= 2 && hp < 3) {
            g1 = c;
            b1 = x;
        } else if (hp >= 3 && hp < 4) {
            g1 = x;
            b1 = c;
        } else if (hp >= 4 && hp < 5) {
            r1 = x;
            b1 = c;
        } else if (hp >= 5 && hp < 6) {
            r1 = c;
            b1 = x;
        }
        
        const m = l - c / 2;
        const r = Math.round((r1 + m) * 255);
        const g = Math.round((g1 + m) * 255);
        const b = Math.round((b1 + m) * 255);
        
        return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase()}`;
    }
    
    handleSwordHit(attackerId, targetId) {
        const attacker = this.characters[attackerId];
        const target = this.characters[targetId];
        
        if (!target.isDead && attacker) {
            const damage = WEAPONS.SWORD.DAMAGE;
            const result = target.takeDamage(damage, attacker.position, attackerId);
            
            if (result.hitAllowed) {
                // Reverse BOTH sword directions on successful hit
                if (!attacker.swordDirection) attacker.swordDirection = 1;
                if (!target.swordDirection) target.swordDirection = 1;
                attacker.swordDirection *= -1;
                target.swordDirection *= -1;
                
                // Only create freeze frame if it's a 1v1
                const aliveCount = this.characters.filter(c => !c.isDead).length;
                if (aliveCount === 2) {
                    this.addFreezeFrame({
                        time: this.currentTime,
                        duration: BATTLE.FREEZE_FRAME_DURATION,
                        position: { ...target.position },
                        damage: damage,
                        type: 'swordHit',
                        is1v1: true
                    });
                }
                
                this.logEvent('damage', {
                    attacker: attackerId,
                    target: targetId,
                    weapon: 'sword',
                    damage: damage,
                    targetHealth: result.health
                });
                
                this.damageEvents.push({
                    time: this.currentTime,
                    attacker: attackerId,
                    target: targetId,
                    damage: damage
                });
            }
        }
    }
    
    handleSwordClash(char1Id, char2Id) {
        const char1 = this.characters[char1Id];
        const char2 = this.characters[char2Id];
        
        if (!char1.isDead && !char2.isDead) {
            // Check cooldown to prevent rapid repeated clashes
            const clashKey = `${Math.min(char1Id, char2Id)}_${Math.max(char1Id, char2Id)}`;
            const lastClash = this.lastClashTime[clashKey] || 0;
            const clashCooldown = 100; // 100ms cooldown (shorter at 60fps)
            
            if (this.currentTime - lastClash < clashCooldown) {
                return; // Skip if too soon after last clash
            }
            
            this.lastClashTime[clashKey] = this.currentTime;
            
            // Don't reverse sword directions on clashes - only on player hits (prevents glitching)
            
            // Create freeze frame event for clash (no freeze, just for audio tracking)
            const midpointX = (char1.position.x + char2.position.x) / 2;
            const midpointY = (char1.position.y + char2.position.y) / 2;
            
            this.addFreezeFrame({
                time: this.currentTime,
                duration: 0, // No freeze for clashes
                position: { x: midpointX, y: midpointY },
                damage: 0,
                type: 'swordClash'
            });
            
            this.logEvent('sword_clash', {
                character1: char1Id,
                character2: char2Id
            });
        }
    }
    
    addFreezeFrame(freezeFrame) {
        this.freezeFrames.push(freezeFrame);
        this.currentFreezeFrame = freezeFrame;
    }
    
    recordHealthState() {
        const state = {
            time: this.currentTime - this.startTime,
            healths: {}
        };
        
        this.characters.forEach(character => {
            state.healths[character.id] = character.health;
        });
        
        this.healthHistory.push(state);
        
        // Track lead changes
        const currentLeader = this.getCurrentLeader();
        if (currentLeader !== this.lastLeader && this.lastLeader !== null) {
            this.leadChanges++;
        }
        this.lastLeader = currentLeader;
    }
    
    getCurrentLeader() {
        const aliveCharacters = this.characters.filter(c => !c.isDead);
        if (aliveCharacters.length === 0) return null;
        
        return aliveCharacters.reduce((leader, character) => {
            return character.health > leader.health ? character : leader;
        }).id;
    }
    
    finalizeBattle() {
        if (!this.winner && !this.isComplete) {
            const aliveCharacters = this.characters.filter(c => !c.isDead);
            if (aliveCharacters.length > 0) {
                this.winner = aliveCharacters.reduce((winner, character) => {
                    return character.health > winner.health ? character : winner;
                }).id;
            }
        }
    }
    
    logEvent(type, data) {
        this.events.push({
            type,
            time: this.currentTime - this.startTime,
            data
        });
    }
    
    getState() {
        return {
            id: this.id,
            seed: this.seed,
            arenaShape: this.arenaShape,
            duration: this.currentTime - this.startTime,
            winner: this.winner,
            isComplete: this.isComplete,
            characters: this.characters.map(c => c.getState()),
            events: this.events,
            healthHistory: this.healthHistory,
            damageEvents: this.damageEvents,
            leadChanges: this.leadChanges,
            bullets: 0, // No bullets in simple version
            freezeFrames: this.freezeFrames,
            currentFreezeFrame: this.currentFreezeFrame
        };
    }
    
    getRandomArenaShape() {
        const shapes = ARENA_CONFIG.SHAPES;
        return shapes[Math.floor(Math.random() * shapes.length)];
    }
}

module.exports = Battle;
