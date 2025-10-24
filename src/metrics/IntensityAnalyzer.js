const { METRICS, BATTLE } = require('../config/constants');

class IntensityAnalyzer {
    constructor(battleState) {
        this.battleState = battleState;
        this.scores = {};
        this.finalScore = 0;
    }
    
    analyze() {
        // Calculate all individual metrics
        this.scores.closeness = this.calculateCloseness();
        this.scores.leadChanges = this.calculateLeadChanges();
        this.scores.actionDensity = this.calculateActionDensity();
        this.scores.comebackFactor = this.calculateComebackFactor();
        this.scores.durationScore = this.calculateDurationScore();
        
        // Calculate weighted final score
        this.finalScore = this.calculateWeightedScore();
        
        return {
            finalScore: this.finalScore,
            scores: this.scores,
            passesThreshold: this.finalScore >= METRICS.INTENSITY_THRESHOLD,
            details: this.getDetailedAnalysis()
        };
    }
    
    calculateCloseness() {
        const { healthHistory } = this.battleState;
        if (!healthHistory || healthHistory.length < 2) return 0;
        
        let totalDifferential = 0;
        let samples = 0;
        
        healthHistory.forEach(snapshot => {
            const healths = Object.values(snapshot.healths);
            if (healths.length >= 2) {
                const sorted = healths.sort((a, b) => b - a);
                const leader = sorted[0];
                const second = sorted[1];
                
                if (leader + second > 0) {
                    const differential = Math.abs(leader - second) / (leader + second);
                    totalDifferential += differential;
                    samples++;
                }
            }
        });
        
        // Lower differential means closer battle (invert for scoring)
        const avgDifferential = samples > 0 ? totalDifferential / samples : 1;
        const closenessScore = 1 - avgDifferential;
        
        // Bonus for very close final margin
        const winner = this.battleState.characters.find(c => c.id === this.battleState.winner);
        if (winner) {
            const finalHealthPercent = winner.health / winner.maxHealth;
            if (finalHealthPercent < 0.2) {
                return Math.min(1, closenessScore * 1.3); // 30% bonus for nail-biter endings
            }
        }
        
        return Math.max(0, Math.min(1, closenessScore));
    }
    
    calculateLeadChanges() {
        const leadChanges = this.battleState.leadChanges || 0;
        const optimalChanges = METRICS.OPTIMAL_LEAD_CHANGES;
        
        // Score peaks at optimal number of lead changes
        if (leadChanges <= optimalChanges) {
            return leadChanges / optimalChanges;
        } else {
            // Too many lead changes can be chaotic
            const excess = leadChanges - optimalChanges;
            return Math.max(0, 1 - (excess / optimalChanges) * 0.5);
        }
    }
    
    calculateActionDensity() {
        const { damageEvents, duration } = this.battleState;
        if (!damageEvents || damageEvents.length === 0) return 0;
        
        const durationSeconds = duration / 1000;
        const eventsPerSecond = damageEvents.length / durationSeconds;
        
        // Optimal action density: 2-5 events per second
        const minOptimal = 2;
        const maxOptimal = 5;
        
        if (eventsPerSecond < minOptimal) {
            return eventsPerSecond / minOptimal;
        } else if (eventsPerSecond <= maxOptimal) {
            return 1;
        } else {
            // Too much action can be overwhelming
            return Math.max(0, 1 - (eventsPerSecond - maxOptimal) / maxOptimal * 0.3);
        }
    }
    
    calculateComebackFactor() {
        const { healthHistory, winner, damageEvents } = this.battleState;
        if (!healthHistory || healthHistory.length < 5) return 0;
        
        let maxDeficit = 0;
        let comebackDetected = false;
        
        // Check if winner was ever significantly behind
        healthHistory.forEach((snapshot, index) => {
            if (index < healthHistory.length - 1) {
                const winnerHealth = snapshot.healths[winner];
                const otherHealths = Object.entries(snapshot.healths)
                    .filter(([id]) => parseInt(id) !== winner)
                    .map(([_, health]) => health);
                
                const maxOtherHealth = Math.max(...otherHealths);
                
                if (maxOtherHealth > winnerHealth) {
                    const deficit = (maxOtherHealth - winnerHealth) / maxOtherHealth;
                    maxDeficit = Math.max(maxDeficit, deficit);
                    
                    if (deficit >= METRICS.COMEBACK_THRESHOLD / 100) {
                        comebackDetected = true;
                    }
                }
            }
        });
        
        if (comebackDetected) {
            // The bigger the comeback, the higher the score
            return Math.min(1, maxDeficit * 2);
        }
        
        return 0;
    }
    
    calculateDurationScore() {
        const duration = this.battleState.duration;
        const { MIN_DURATION, OPTIMAL_DURATION } = BATTLE;
        
        if (duration < MIN_DURATION) {
            // Too short - anticlimactic
            return duration / MIN_DURATION * 0.5;
        } else if (duration >= OPTIMAL_DURATION.MIN && duration <= OPTIMAL_DURATION.MAX) {
            // Perfect duration for TikTok
            return 1;
        } else if (duration < OPTIMAL_DURATION.MIN) {
            // Acceptable but not optimal
            const gap = OPTIMAL_DURATION.MIN - duration;
            const range = OPTIMAL_DURATION.MIN - MIN_DURATION;
            return 0.5 + (1 - gap / range) * 0.5;
        } else {
            // Too long - may lose viewer attention
            const excess = duration - OPTIMAL_DURATION.MAX;
            const maxExcess = BATTLE.MAX_DURATION - OPTIMAL_DURATION.MAX;
            return Math.max(0.3, 1 - (excess / maxExcess) * 0.7);
        }
    }
    
    calculateWeightedScore() {
        const { WEIGHTS } = METRICS;
        
        return (
            this.scores.closeness * WEIGHTS.CLOSENESS +
            this.scores.leadChanges * WEIGHTS.LEAD_CHANGES +
            this.scores.actionDensity * WEIGHTS.ACTION_DENSITY +
            this.scores.comebackFactor * WEIGHTS.COMEBACK_FACTOR +
            this.scores.durationScore * WEIGHTS.DURATION_SCORE
        );
    }
    
    getDetailedAnalysis() {
        const duration = this.battleState.duration / 1000;
        const winner = this.battleState.characters.find(c => c.id === this.battleState.winner);
        const winnerHealthPercent = winner ? (winner.health / winner.maxHealth * 100).toFixed(1) : 0;
        
        return {
            duration: `${duration.toFixed(1)}s`,
            totalDamageEvents: this.battleState.damageEvents.length,
            eventsPerSecond: (this.battleState.damageEvents.length / duration).toFixed(2),
            leadChanges: this.battleState.leadChanges,
            winnerFinalHealth: `${winnerHealthPercent}%`,
            battleRating: this.getBattleRating()
        };
    }
    
    getBattleRating() {
        if (this.finalScore >= 0.9) return 'LEGENDARY';
        if (this.finalScore >= 0.8) return 'EPIC';
        if (this.finalScore >= 0.7) return 'INTENSE';
        if (this.finalScore >= 0.6) return 'EXCITING';
        if (this.finalScore >= 0.5) return 'GOOD';
        if (this.finalScore >= 0.4) return 'AVERAGE';
        return 'BORING';
    }
}

module.exports = IntensityAnalyzer;
