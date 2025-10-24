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
        for (let i = 0; i < this.numCharacters; i++) {
            const spawnPoint = this.getRandomSpawnPoint();
            const color = CHARACTER.COLORS[i % CHARACTER.COLORS.length];
            
            // Random velocity direction
            const angle = Math.random() * Math.PI * 2;
            const speed = CHARACTER.INITIAL_VELOCITY;
            const initialVelocity = {
                x: Math.cos(angle) * speed,
                y: Math.sin(angle) * speed
            };
            
            const character = new Character(i, spawnPoint.x, spawnPoint.y, color, initialVelocity);
            this.characters.push(character);
        }
        
        // Initialize freeze frame tracking
        this.freezeFrames = [];
        this.currentFreezeFrame = null;
        
        // Track sound events
        this.soundEvents = [];
        this.swordClashes = [];
        
        // Log initial state
        this.logEvent('battle_start', {
            arena: this.arenaShape,
            characters: this.characters.map(c => c.getState())
        });
    }
    
    getRandomSpawnPoint() {
        const angle = Math.random() * Math.PI * 2;
        const margin = CHARACTER.RADIUS + 20;
        const maxRadius = this.arenaRadius - margin;
        const distance = Math.random() * maxRadius * 0.6;
        
        return {
            x: this.arenaCenter.x + Math.cos(angle) * distance,
            y: this.arenaCenter.y + Math.sin(angle) * distance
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
        
        // Check if we're in a freeze frame
        if (this.currentFreezeFrame) {
            const elapsed = this.currentTime - this.currentFreezeFrame.time;
            if (elapsed >= this.currentFreezeFrame.duration) {
                this.currentFreezeFrame = null;
            } else {
                return; // Skip update during freeze
            }
        }
        
        // Update all characters
        this.characters.forEach(character => {
            if (!character.isDead) {
                character.update(deltaTime);
            }
        });
        
        // Check wall collisions
        this.characters.forEach(character => {
            if (!character.isDead) {
                character.bounceOffWall(this.arenaCenter.x, this.arenaCenter.y, this.arenaRadius);
            }
        });
        
        // Check character-to-character collisions
        for (let i = 0; i < this.characters.length; i++) {
            if (this.characters[i].isDead) continue;
            
            for (let j = i + 1; j < this.characters.length; j++) {
                if (this.characters[j].isDead) continue;
                
                if (this.characters[i].collidesWith(this.characters[j])) {
                    this.characters[i].bounceOffCharacter(this.characters[j]);
                    
                    // Sound event
                    if (!this.lastBounceTime || this.currentTime - this.lastBounceTime > 300) {
                        this.soundEvents.push({
                            time: this.currentTime,
                            type: 'character_bounce',
                            position: {
                                x: (this.characters[i].position.x + this.characters[j].position.x) / 2,
                                y: (this.characters[i].position.y + this.characters[j].position.y) / 2
                            }
                        });
                        this.lastBounceTime = this.currentTime;
                    }
                }
            }
        }
        
        // Check sword hits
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
        
        // Track health history
        this.recordHealthState();
        
        // Check for battle end
        const aliveCharacters = this.characters.filter(c => !c.isDead);
        if (aliveCharacters.length <= 1) {
            this.isComplete = true;
            this.winner = aliveCharacters[0]?.id || null;
            
            this.logEvent('battle_end', {
                winner: this.winner,
                duration: this.currentTime - this.startTime,
                survivors: aliveCharacters.map(c => c.getState())
            });
        }
    }
    
    handleSwordHit(attackerId, targetId) {
        const attacker = this.characters[attackerId];
        const target = this.characters[targetId];
        
        if (!target.isDead && attacker) {
            const damage = WEAPONS.SWORD.DAMAGE;
            const result = target.takeDamage(damage, attacker.position, attackerId);
            
            if (result.hitAllowed) {
                // Create freeze frame event
                this.addFreezeFrame({
                    time: this.currentTime,
                    duration: BATTLE.FREEZE_FRAME_DURATION,
                    position: { ...target.position },
                    damage: damage,
                    type: 'sword'
                });
                
                // Add sound event
                this.soundEvents.push({
                    time: this.currentTime,
                    type: 'sword_hit',
                    position: { ...target.position }
                });
                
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
            currentFreezeFrame: this.currentFreezeFrame,
            soundEvents: this.soundEvents,
            swordClashes: this.swordClashes
        };
    }
    
    getRandomArenaShape() {
        const shapes = ARENA_CONFIG.SHAPES;
        return shapes[Math.floor(Math.random() * shapes.length)];
    }
}

module.exports = Battle;
