#!/usr/bin/env node

const chalk = require('chalk');
const BattleGenerator = require('./simulation/BattleGenerator');
const VideoRenderer = require('./rendering/VideoRenderer');

async function main() {
    console.log(chalk.cyan('\n🎮 TikTok Battle Video Generator\n'));
    console.log(chalk.gray('Generating 1000 battles and rendering the most intense one...\n'));
    
    try {
        // Generate 1000 battles and find the best one
        const generator = new BattleGenerator({
            numBattles: 1000,
            targetIntensity: 0.0,
            maxAttempts: 1000,
            parallelism: 4
        });
        
        const bestBattle = await generator.generateUntilIntense();
        
        if (!bestBattle) {
            console.log(chalk.red('\n❌ No battles generated'));
            process.exit(1);
        }
        
        // Show statistics
        const stats = generator.getStatistics();
        console.log(chalk.cyan('\n📊 Generation Statistics:'));
        console.log(`   Total battles: ${stats.totalGenerated}`);
        console.log(`   Best score: ${chalk.green(stats.bestScore.toFixed(3))}`);
        console.log(`   Average intensity: ${stats.averageIntensity.toFixed(3)}`);
        console.log(`   Battles above 0.75: ${stats.passedThreshold}`);
        console.log(`   Generation rate: ${stats.generationRate.toFixed(1)} battles/second`);
        console.log(`   Time taken: ${(stats.generationTime / 1000).toFixed(1)} seconds`);
        
        // Render video
        console.log(chalk.cyan('\n🎬 Rendering video of the most intense battle...'));
        const renderer = new VideoRenderer(bestBattle);
        const videoPath = await renderer.render();
        
        console.log(chalk.green('\n✅ SUCCESS!'));
        console.log(chalk.cyan(`   Video: ${videoPath}`));
        console.log(chalk.yellow('\n📱 Ready to upload to TikTok!\n'));
        
    } catch (error) {
        console.error(chalk.red('\n❌ Error:'), error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

main();
