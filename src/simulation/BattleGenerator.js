const { Worker } = require('worker_threads');
const os = require('os');
const path = require('path');
const fs = require('fs').promises;
const Battle = require('./Battle');
const IntensityAnalyzer = require('../metrics/IntensityAnalyzer');
const { ARENA } = require('../config/constants');

class BattleGenerator {
    constructor(options = {}) {
        this.numBattles = options.numBattles || 100;
        this.parallelism = options.parallelism || os.cpus().length;
        this.targetIntensity = options.targetIntensity || 0.75;
        this.maxAttempts = options.maxAttempts || 1000;
        
        this.battles = [];
        this.bestBattle = null;
        this.stats = {
            totalGenerated: 0,
            passedThreshold: 0,
            averageIntensity: 0,
            generationTime: 0
        };
    }
    
    async generateUntilIntense() {
        console.log(`🎮 Generating 1000 battles and picking the most intense one...`);
        const startTime = Date.now();
        
        const totalBattles = 1000;
        let attempts = 0;
        
        // Generate ALL 1000 battles and track the best one
        while (attempts < totalBattles) {
            const batchSize = Math.min(50, totalBattles - attempts);
            const batch = await this.generateBatch(batchSize);
            
            for (const battleResult of batch) {
                attempts++;
                this.stats.totalGenerated++;
                
                // Track BEST battle regardless of threshold
                if (!this.bestBattle || battleResult.intensity.finalScore > this.bestBattle.intensity.finalScore) {
                    this.bestBattle = battleResult;
                    console.log(`✨ New best battle found! Score: ${battleResult.intensity.finalScore.toFixed(3)} (${battleResult.intensity.details.battleRating})`);
                }
                
                if (battleResult.intensity.passesThreshold) {
                    this.stats.passedThreshold++;
                }
            }
            
            if (attempts % 100 === 0) {
                console.log(`📊 Progress: ${attempts}/1000 battles generated, best score: ${this.bestBattle?.intensity.finalScore.toFixed(3) || 0}`);
            }
        }
        
        this.stats.generationTime = Date.now() - startTime;
        
        if (this.bestBattle) {
            console.log(`\n🏆 Best battle found:`);
            console.log(`   Score: ${this.bestBattle.intensity.finalScore.toFixed(3)}`);
            console.log(`   Rating: ${this.bestBattle.intensity.details.battleRating}`);
            console.log(`   Duration: ${this.bestBattle.intensity.details.duration}`);
            console.log(`   Lead Changes: ${this.bestBattle.intensity.details.leadChanges}`);
            console.log(`   Winner Health: ${this.bestBattle.intensity.details.winnerFinalHealth}`);
            
            // Save the best battle for rendering
            await this.saveBattle(this.bestBattle);
        } else {
            console.log(`⚠️ No battles passed the threshold after ${attempts} attempts`);
        }
        
        return this.bestBattle;
    }
    
    async generateBatch(batchSize) {
        const battles = [];
        const promises = [];
        
        // Generate battles in parallel using worker pool simulation
        for (let i = 0; i < batchSize; i++) {
            promises.push(this.generateSingleBattle());
        }
        
        const results = await Promise.all(promises);
        
        results.forEach(result => {
            if (result) {
                battles.push(result);
                this.stats.averageIntensity = 
                    (this.stats.averageIntensity * (battles.length - 1) + result.intensity.finalScore) / battles.length;
            }
        });
        
        return battles;
    }
    
    async generateSingleBattle() {
        try {
            // Random configuration
            const config = {
                id: `battle_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                seed: Math.random(),
                arenaShape: ARENA.SHAPES[Math.floor(Math.random() * ARENA.SHAPES.length)],
                numCharacters: 2 + Math.floor(Math.random() * 3) // 2-4 characters
            };
            
            // Run battle simulation
            const battle = new Battle(config);
            const battleState = battle.simulate(true); // Headless simulation
            
            // Analyze intensity
            const analyzer = new IntensityAnalyzer(battleState);
            const intensity = analyzer.analyze();
            
            return {
                config,
                state: battleState,
                intensity
            };
        } catch (error) {
            console.error('Error generating battle:', error);
            return null;
        }
    }
    
    async saveBattle(battleResult) {
        const outputDir = path.join(process.cwd(), 'output', 'battles');
        await fs.mkdir(outputDir, { recursive: true });
        
        const filename = `${battleResult.config.id}.json`;
        const filepath = path.join(outputDir, filename);
        
        await fs.writeFile(filepath, JSON.stringify(battleResult, null, 2));
        console.log(`\n💾 Battle saved to: ${filepath}`);
        
        return filepath;
    }
    
    getStatistics() {
        return {
            ...this.stats,
            successRate: this.stats.passedThreshold / this.stats.totalGenerated,
            generationRate: this.stats.totalGenerated / (this.stats.generationTime / 1000),
            bestScore: this.bestBattle?.intensity.finalScore || 0
        };
    }
}

// Worker thread code for parallel execution (optional enhancement)
if (!module.parent) {
    const { parentPort, workerData } = require('worker_threads');
    
    if (parentPort && workerData) {
        const battle = new Battle(workerData.config);
        const battleState = battle.simulate(true);
        const analyzer = new IntensityAnalyzer(battleState);
        const intensity = analyzer.analyze();
        
        parentPort.postMessage({
            config: workerData.config,
            state: battleState,
            intensity
        });
    }
}

module.exports = BattleGenerator;
