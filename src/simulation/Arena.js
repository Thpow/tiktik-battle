const Matter = require('matter-js');
const { ARENA, CHARACTER } = require('../config/constants');

class Arena {
    constructor(shape, engine) {
        this.shape = shape;
        this.engine = engine;
        this.walls = [];
        this.center = { x: ARENA.WIDTH / 2, y: ARENA.HEIGHT / 2 };
        this.size = ARENA.MIN_SIZE + Math.random() * (ARENA.MAX_SIZE - ARENA.MIN_SIZE);
        
        this.createWalls();
    }
    
    createWalls() {
        // Create SOLID circular boundary using many segments to prevent phase-through
        const segments = ARENA.BOUNDARY_SEGMENTS; // More segments = smoother circle, better collision
        const radius = this.size / 2;
        const angleStep = (Math.PI * 2) / segments;
        
        for (let i = 0; i < segments; i++) {
            const angle1 = i * angleStep;
            const angle2 = (i + 1) * angleStep;
            
            const x1 = this.center.x + Math.cos(angle1) * radius;
            const y1 = this.center.y + Math.sin(angle1) * radius;
            const x2 = this.center.x + Math.cos(angle2) * radius;
            const y2 = this.center.y + Math.sin(angle2) * radius;
            
            // Create rectangle segment between points
            const segmentAngle = Math.atan2(y2 - y1, x2 - x1);
            const segmentLength = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            
            const wall = Matter.Bodies.rectangle(
                midX,
                midY,
                segmentLength,
                ARENA.WALL_THICKNESS,
                {
                    isStatic: true,
                    angle: segmentAngle,
                    restitution: 1.0, // PERFECTLY ELASTIC - no energy loss
                    friction: 0,
                    frictionStatic: 0,
                    slop: 0, // CRITICAL: No penetration allowed
                    label: `wall_${i}`,
                    render: { fillStyle: '#333333' }
                }
            );
            
            Matter.World.add(this.engine.world, wall);
            this.walls.push(wall);
        }
    }
    
    generateShape() {
        const walls = [];
        
        switch (this.shape) {
            case 'circle':
                return this.createCircularWalls();
            case 'square':
                return this.createSquareWalls();
            case 'hexagon':
                return this.createPolygonWalls(6);
            case 'triangle':
                return this.createPolygonWalls(3);
            case 'star':
                return this.createStarWalls();
            case 'octagon':
                return this.createPolygonWalls(8);
            default:
                return this.createSquareWalls();
        }
    }
    
    createCircularWalls() {
        const walls = [];
        const segments = 32; // Number of segments to approximate circle
        const angleStep = (Math.PI * 2) / segments;
        const radius = this.size / 2;
        
        for (let i = 0; i < segments; i++) {
            const angle1 = i * angleStep;
            const angle2 = (i + 1) * angleStep;
            
            const innerRadius = radius - ARENA.WALL_THICKNESS;
            const outerRadius = radius;
            
            const vertices = [
                { x: Math.cos(angle1) * innerRadius, y: Math.sin(angle1) * innerRadius },
                { x: Math.cos(angle1) * outerRadius, y: Math.sin(angle1) * outerRadius },
                { x: Math.cos(angle2) * outerRadius, y: Math.sin(angle2) * outerRadius },
                { x: Math.cos(angle2) * innerRadius, y: Math.sin(angle2) * innerRadius }
            ];
            
            walls.push({
                x: this.center.x,
                y: this.center.y,
                vertices: vertices
            });
        }
        
        return walls;
    }
    
    createSquareWalls() {
        const halfSize = this.size / 2;
        const thickness = ARENA.WALL_THICKNESS;
        
        return [
            // Top wall
            {
                x: this.center.x,
                y: this.center.y - halfSize,
                vertices: [
                    { x: -halfSize, y: 0 },
                    { x: halfSize, y: 0 },
                    { x: halfSize, y: thickness },
                    { x: -halfSize, y: thickness }
                ]
            },
            // Bottom wall
            {
                x: this.center.x,
                y: this.center.y + halfSize,
                vertices: [
                    { x: -halfSize, y: -thickness },
                    { x: halfSize, y: -thickness },
                    { x: halfSize, y: 0 },
                    { x: -halfSize, y: 0 }
                ]
            },
            // Left wall
            {
                x: this.center.x - halfSize,
                y: this.center.y,
                vertices: [
                    { x: 0, y: -halfSize },
                    { x: thickness, y: -halfSize },
                    { x: thickness, y: halfSize },
                    { x: 0, y: halfSize }
                ]
            },
            // Right wall
            {
                x: this.center.x + halfSize,
                y: this.center.y,
                vertices: [
                    { x: -thickness, y: -halfSize },
                    { x: 0, y: -halfSize },
                    { x: 0, y: halfSize },
                    { x: -thickness, y: halfSize }
                ]
            }
        ];
    }
    
    createPolygonWalls(sides) {
        const walls = [];
        const angleStep = (Math.PI * 2) / sides;
        const radius = this.size / 2;
        
        for (let i = 0; i < sides; i++) {
            const angle1 = i * angleStep - Math.PI / 2;
            const angle2 = (i + 1) * angleStep - Math.PI / 2;
            
            const x1 = Math.cos(angle1) * radius;
            const y1 = Math.sin(angle1) * radius;
            const x2 = Math.cos(angle2) * radius;
            const y2 = Math.sin(angle2) * radius;
            
            // Create wall segment
            const innerRadius = radius - ARENA.WALL_THICKNESS;
            const x1Inner = Math.cos(angle1) * innerRadius;
            const y1Inner = Math.sin(angle1) * innerRadius;
            const x2Inner = Math.cos(angle2) * innerRadius;
            const y2Inner = Math.sin(angle2) * innerRadius;
            
            walls.push({
                x: this.center.x,
                y: this.center.y,
                vertices: [
                    { x: x1, y: y1 },
                    { x: x2, y: y2 },
                    { x: x2Inner, y: y2Inner },
                    { x: x1Inner, y: y1Inner }
                ]
            });
        }
        
        return walls;
    }
    
    createStarWalls() {
        const walls = [];
        const points = 5;
        const outerRadius = this.size / 2;
        const innerRadius = outerRadius * 0.5;
        const angleStep = (Math.PI * 2) / (points * 2);
        
        for (let i = 0; i < points * 2; i++) {
            const angle1 = i * angleStep - Math.PI / 2;
            const angle2 = (i + 1) * angleStep - Math.PI / 2;
            
            const radius1 = i % 2 === 0 ? outerRadius : innerRadius;
            const radius2 = (i + 1) % 2 === 0 ? outerRadius : innerRadius;
            
            const x1 = Math.cos(angle1) * radius1;
            const y1 = Math.sin(angle1) * radius1;
            const x2 = Math.cos(angle2) * radius2;
            const y2 = Math.sin(angle2) * radius2;
            
            // Create thinner walls for star shape
            const thickness = ARENA.WALL_THICKNESS * 0.7;
            const innerScale = 1 - (thickness / Math.min(radius1, radius2));
            
            const x1Inner = Math.cos(angle1) * radius1 * innerScale;
            const y1Inner = Math.sin(angle1) * radius1 * innerScale;
            const x2Inner = Math.cos(angle2) * radius2 * innerScale;
            const y2Inner = Math.sin(angle2) * radius2 * innerScale;
            
            walls.push({
                x: this.center.x,
                y: this.center.y,
                vertices: [
                    { x: x1, y: y1 },
                    { x: x2, y: y2 },
                    { x: x2Inner, y: y2Inner },
                    { x: x1Inner, y: y1Inner }
                ]
            });
        }
        
        return walls;
    }
    
    getRandomSpawnPoint() {
        // Spawn characters INSIDE the circle randomly
        const angle = Math.random() * Math.PI * 2;
        const margin = CHARACTER.RADIUS + ARENA.WALL_THICKNESS + 20; // Keep away from walls
        const maxRadius = (this.size / 2) - margin;
        
        // Random distance from center (not just at edge)
        const distance = Math.random() * maxRadius * 0.7; // Use 70% of available space
        
        const point = {
            x: this.center.x + Math.cos(angle) * distance,
            y: this.center.y + Math.sin(angle) * distance
        };
        
        return point;
    }
    
    getInwardVelocity(spawnPoint, speed) {
        // Random velocity in any direction (not necessarily toward center)
        const angle = Math.random() * Math.PI * 2;
        
        return {
            x: Math.cos(angle) * speed,
            y: Math.sin(angle) * speed
        };
    }
    
    isPointInside(point) {
        // Simple check - for now just ensure point is within bounds
        const dx = point.x - this.center.x;
        const dy = point.y - this.center.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        return distance < (this.size / 2 - ARENA.WALL_THICKNESS - CHARACTER.RADIUS);
    }
}

module.exports = Arena;
