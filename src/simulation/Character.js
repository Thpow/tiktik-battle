const { CHARACTER, WEAPONS, BATTLE } = require('../config/constants');

class Character {
    constructor(id, x, y, color, initialVelocity = null, lightsaberColor = null) {
        this.id = id;
        this.health = CHARACTER.MAX_HEALTH;
        this.maxHealth = CHARACTER.MAX_HEALTH;
        this.lastShotTime = 0;
        this.isDead = false;
        this.swordAngle = Math.random() * Math.PI * 2; // Random starting angle
        this.lastHitBy = {}; // Track last hit time from each attacker
        this.lastHitTime = 0; // Track last hit time overall
        this.invincibleUntil = 0; // Invincibility period after being hit
        this.isInvincible = false; // Current invincibility state
        this.initialSpeed = CHARACTER.INITIAL_VELOCITY; // Store initial speed for boost calculation
        this.bounceCount = 0; // Track number of wall bounces
        
        // Create the main body (circle) with improved physics for bouncing
        const fallbackColors = WEAPONS.SWORD.LIGHTSABER_COLORS;
        const randomIndex = Math.floor(Math.random() * fallbackColors.length);
        this.lightsaberColor = lightsaberColor || color || fallbackColors[randomIndex];
        // Keep the character body color matched to their lightsaber for cohesive visuals
        this.color = this.lightsaberColor;
        
        // Random Jedi image
        this.jediImage = CHARACTER.JEDI_IMAGES[
            Math.floor(Math.random() * CHARACTER.JEDI_IMAGES.length)
        ];
        
        // Simple kinematic properties (no physics engine!)
        this.position = { x, y };
        this.radius = CHARACTER.RADIUS;
        
        // Set velocity - constant speed like DVD logo
        if (initialVelocity) {
            this.velocity = { ...initialVelocity };
        } else {
            const angle = Math.random() * Math.PI * 2;
            const speed = CHARACTER.INITIAL_VELOCITY;
            this.velocity = {
                x: Math.cos(angle) * speed,
                y: Math.sin(angle) * speed
            };
        }
        
        // Store speed for consistency
        this.speed = Math.sqrt(this.velocity.x ** 2 + this.velocity.y ** 2);
        
        // Sword properties
        this.swordPosition = { x: 0, y: 0 };
        this.swordLength = WEAPONS.SWORD.LENGTH;
        this.swordOrbitRadius = WEAPONS.SWORD.ORBIT_RADIUS;
        this.updateSwordPosition();
    }
    
    update(deltaTime) {
        if (this.isDead) return;
        
        // Simple kinematic update - constant velocity
        const dt = deltaTime / 1000; // Convert to seconds
        this.position.x += this.velocity.x * dt * 60; // Scale by 60 for frame rate independence
        this.position.y += this.velocity.y * dt * 60;
        
        // Update invincibility status
        const currentTime = Date.now();
        this.isInvincible = currentTime < this.invincibleUntil;
        
        // Calculate dynamic sword rotation speed based on health
        const healthPercent = this.health / this.maxHealth;
        const rotationSpeed = WEAPONS.SWORD.BASE_ROTATION_SPEED + 
            (1 - healthPercent) * (WEAPONS.SWORD.MAX_ROTATION_SPEED - WEAPONS.SWORD.BASE_ROTATION_SPEED);
        
        // Update sword rotation (direction stored in swordDirection: 1 or -1)
        if (!this.swordDirection) this.swordDirection = 1;
        this.swordAngle += rotationSpeed * this.swordDirection;
        
        // Update sword position
        this.updateSwordPosition();
    }
    
    updateSwordPosition() {
        this.swordPosition = {
            x: this.position.x + Math.cos(this.swordAngle) * this.swordOrbitRadius,
            y: this.position.y + Math.sin(this.swordAngle) * this.swordOrbitRadius
        };
    }
    
    // Check if sword hits a point
    swordHitsPoint(x, y, radius = 0) {
        // Calculate sword line segment
        const swordStartX = this.position.x + Math.cos(this.swordAngle) * (this.swordOrbitRadius - 10);
        const swordStartY = this.position.y + Math.sin(this.swordAngle) * (this.swordOrbitRadius - 10);
        const swordEndX = this.position.x + Math.cos(this.swordAngle) * (this.swordOrbitRadius + this.swordLength);
        const swordEndY = this.position.y + Math.sin(this.swordAngle) * (this.swordOrbitRadius + this.swordLength);
        
        // Distance from point to line segment
        const distance = this.pointToLineDistance(x, y, swordStartX, swordStartY, swordEndX, swordEndY);
        return distance < (radius + WEAPONS.SWORD.WIDTH / 2 + 5); // Small margin for hits
    }
    
    pointToLineDistance(px, py, x1, y1, x2, y2) {
        const A = px - x1;
        const B = py - y1;
        const C = x2 - x1;
        const D = y2 - y1;
        
        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        let param = -1;
        
        if (lenSq !== 0) param = dot / lenSq;
        
        let xx, yy;
        
        if (param < 0) {
            xx = x1;
            yy = y1;
        } else if (param > 1) {
            xx = x2;
            yy = y2;
        } else {
            xx = x1 + param * C;
            yy = y1 + param * D;
        }
        
        const dx = px - xx;
        const dy = py - yy;
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    takeDamage(amount, fromPosition = null, attackerId = null) {
        if (this.isDead) return { health: 0, hitAllowed: false };
        
        const currentTime = Date.now();
        
        // Check invincibility period
        if (currentTime < this.invincibleUntil) {
            this.isInvincible = true;
            return { health: this.health, hitAllowed: false, invincible: true };
        }
        this.isInvincible = false;
        
        this.health = Math.max(0, this.health - amount);
        this.lastHitTime = currentTime;
        
        // Grant invincibility period after being hit
        this.invincibleUntil = currentTime + CHARACTER.INVINCIBILITY_DURATION;
        this.isInvincible = true;
        
        if (this.health <= 0) {
            this.isDead = true;
        }
        
        return { health: this.health, hitAllowed: true };
    }
    
    // Simple collision with another character
    collidesWith(other) {
        const dx = this.position.x - other.position.x;
        const dy = this.position.y - other.position.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        return distance < (this.radius + other.radius);
    }
    
    // Bounce off another character
    bounceOffCharacter(other) {
        const dx = this.position.x - other.position.x;
        const dy = this.position.y - other.position.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance === 0) return; // Avoid division by zero
        
        // Normalize collision vector
        const nx = dx / distance;
        const ny = dy / distance;
        
        // Reflect velocity for this character
        const dotProduct = this.velocity.x * nx + this.velocity.y * ny;
        this.velocity.x = this.velocity.x - 2 * dotProduct * nx;
        this.velocity.y = this.velocity.y - 2 * dotProduct * ny;
        
        // Reflect velocity for other character (opposite direction)
        const otherDotProduct = other.velocity.x * (-nx) + other.velocity.y * (-ny);
        other.velocity.x = other.velocity.x - 2 * otherDotProduct * (-nx);
        other.velocity.y = other.velocity.y - 2 * otherDotProduct * (-ny);
        
        // SPEED UP both characters on bounce!
        this.speedUpOnBounce();
        other.speedUpOnBounce();
        
        // Normalize to maintain speed for both
        this.normalizeVelocity();
        other.normalizeVelocity();
        
        // Push apart to prevent overlap
        const overlap = (this.radius + other.radius) - distance;
        if (overlap > 0) {
            this.position.x += nx * overlap * 0.5;
            this.position.y += ny * overlap * 0.5;
            other.position.x -= nx * overlap * 0.5;
            other.position.y -= ny * overlap * 0.5;
        }
    }
    
    // Bounce off wall (circular boundary) - returns true if bounced
    bounceOffWall(centerX, centerY, arenaRadius) {
        const dx = this.position.x - centerX;
        const dy = this.position.y - centerY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Check if hitting wall
        if (distance + this.radius >= arenaRadius) {
            // Normalize to wall
            const nx = dx / distance;
            const ny = dy / distance;
            
            // Reflect velocity off wall normal
            const dotProduct = this.velocity.x * nx + this.velocity.y * ny;
            this.velocity.x = this.velocity.x - 2 * dotProduct * nx;
            this.velocity.y = this.velocity.y - 2 * dotProduct * ny;
            
            // SPEED UP on bounce!
            this.speedUpOnBounce();
            
            // Normalize to maintain speed
            this.normalizeVelocity();
            
            // Push back inside arena
            const pushBack = (distance + this.radius) - arenaRadius;
            this.position.x -= nx * pushBack;
            this.position.y -= ny * pushBack;
            
            return true; // Bounced
        }
        return false; // No bounce
    }
    
    speedUpOnBounce() {
        // Subtle speed increase: add 1% of INITIAL speed per bounce
        this.speed += this.initialSpeed * CHARACTER.SPEED_BOOST_PER_BOUNCE;
        
        // Cap at maximum velocity to prevent infinite acceleration
        if (this.speed > CHARACTER.MAX_VELOCITY) {
            this.speed = CHARACTER.MAX_VELOCITY;
        }
        
        this.bounceCount++;
    }
    
    normalizeVelocity() {
        const currentSpeed = Math.sqrt(this.velocity.x ** 2 + this.velocity.y ** 2);
        if (currentSpeed > 0.1) {
            this.velocity.x = (this.velocity.x / currentSpeed) * this.speed;
            this.velocity.y = (this.velocity.y / currentSpeed) * this.speed;
        }
    }
    
    // Reverse sword spinning direction
    reverseSwordDirection() {
        if (!this.swordDirection) this.swordDirection = 1;
        this.swordDirection *= -1;
    }
    
    // Check if swords clash with another character's sword
    swordClashesWith(other) {
        // Get both sword line segments
        const sword1Start = {
            x: this.position.x + Math.cos(this.swordAngle) * (this.swordOrbitRadius - 10),
            y: this.position.y + Math.sin(this.swordAngle) * (this.swordOrbitRadius - 10)
        };
        const sword1End = {
            x: this.position.x + Math.cos(this.swordAngle) * (this.swordOrbitRadius + this.swordLength),
            y: this.position.y + Math.sin(this.swordAngle) * (this.swordOrbitRadius + this.swordLength)
        };
        
        const sword2Start = {
            x: other.position.x + Math.cos(other.swordAngle) * (other.swordOrbitRadius - 10),
            y: other.position.y + Math.sin(other.swordAngle) * (other.swordOrbitRadius - 10)
        };
        const sword2End = {
            x: other.position.x + Math.cos(other.swordAngle) * (other.swordOrbitRadius + other.swordLength),
            y: other.position.y + Math.sin(other.swordAngle) * (other.swordOrbitRadius + other.swordLength)
        };
        
        // Calculate minimum distance between two line segments
        const distance = this.lineSegmentDistance(
            sword1Start.x, sword1Start.y, sword1End.x, sword1End.y,
            sword2Start.x, sword2Start.y, sword2End.x, sword2End.y
        );
        
        return distance < WEAPONS.SWORD.CLASH_DISTANCE;
    }
    
    lineSegmentDistance(x1, y1, x2, y2, x3, y3, x4, y4) {
        // Check all point-to-line distances
        const d1 = this.pointToLineDistance(x1, y1, x3, y3, x4, y4);
        const d2 = this.pointToLineDistance(x2, y2, x3, y3, x4, y4);
        const d3 = this.pointToLineDistance(x3, y3, x1, y1, x2, y2);
        const d4 = this.pointToLineDistance(x4, y4, x1, y1, x2, y2);
        
        return Math.min(d1, d2, d3, d4);
    }
    
    getState() {
        const currentTime = Date.now();
        this.isInvincible = currentTime < this.invincibleUntil;
        
        return {
            id: this.id,
            position: { x: this.position.x, y: this.position.y },
            velocity: { x: this.velocity.x, y: this.velocity.y },
            speed: this.speed, // Current speed (increases with bounces)
            health: this.health,
            maxHealth: this.maxHealth,
            color: this.color,
            isDead: this.isDead,
            swordAngle: this.swordAngle,
            swordPosition: { ...this.swordPosition },
            isInvincible: this.isInvincible,
            invincibleUntil: this.invincibleUntil,
            lightsaberColor: this.lightsaberColor,
            jediImage: this.jediImage
        };
    }
}

module.exports = Character;
