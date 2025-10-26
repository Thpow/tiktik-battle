const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const Battle = require('../simulation/Battle');
const AudioManager = require('../audio/AudioManager');
const { VIDEO, CHARACTER, ARENA, WEAPONS, AUDIO } = require('../config/constants');

const execAsync = promisify(exec);

class VideoRenderer {
  constructor(battleData) {
    this.battleData = battleData;
    this.canvas = createCanvas(VIDEO.WIDTH, VIDEO.HEIGHT);
    this.ctx = this.canvas.getContext('2d');
    this.frames = [];
    this.frameIndex = 0;
    this.outputDir = path.join(process.cwd(), 'output');
    this.framesDir = path.join(this.outputDir, 'frames', battleData.config.id);
    this.videosDir = path.join(this.outputDir, 'videos');
    this.damageIndicators = [];
    this.freezeFrameActive = false;
    // Create new AudioManager for frame-accurate audio timing
    this.audioManager = new AudioManager(battleData.config.id);
    this.lastWallBounceFrame = {}; // Track last wall bounce per character
    this.lastCharacterBounceFrame = {}; // Track last collision per character pair
    this.lastCharacterBounceGlobal = -1; // Track last character bounce globally
    this.zoomLevel = 1.0; // Current zoom level for 1v1
    this.targetZoom = 1.0; // Target zoom level
    this.is1v1 = false; // Track if current battle is 1v1
  }

  async render() {
    console.log('🎬 Starting video rendering...');

    // Create directories
    await this.ensureDirectories();

    // Replay the battle and generate frames
    await this.replayBattle();

    // Prepare audio if available
    let audioConfig = null;
    if (this.audioManager) {
      const videoDuration = this.battleData.state.duration;
      audioConfig = await this.audioManager.exportForVideo(videoDuration);
      console.log('🎵 Audio tracks prepared');
    }

    // Encode frames to video using FFmpeg with audio
    const videoPath = await this.encodeVideo(audioConfig);

    // Clean up frames and audio
    await this.cleanup();
    if (this.audioManager) {
      await this.audioManager.cleanup();
    }

    console.log(`✅ Video rendered successfully: ${videoPath}`);
    return videoPath;
  }

  async ensureDirectories() {
    const fs = require('fs').promises;
    await fs.mkdir(this.framesDir, { recursive: true });
    await fs.mkdir(this.videosDir, { recursive: true });
  }

  async replayBattle() {
    // Create a new battle with the same configuration (WITHOUT audio manager)
    const battle = new Battle(this.battleData.config);
    // Remove battle's audio manager to avoid conflicts
    battle.audioManager = null;

    // Calculate frame interval
    const frameInterval = 1000 / VIDEO.FPS;
    const totalFrames = Math.ceil(this.battleData.state.duration / frameInterval);

    console.log(`📹 Generating ${totalFrames} frames...`);

    // Track freeze frames and damage events
    let currentFreezeFrame = null;
    let freezeFrameCounter = 0;

    // Simulate battle frame by frame
    for (let frame = 0; frame < totalFrames; frame++) {
      const prevState = JSON.parse(JSON.stringify(battle.getState()));
      battle.step(frameInterval);
      const currentState = battle.getState();
      
      // Check if it's a 1v1
      const aliveCount = currentState.characters.filter(c => !c.isDead).length;
      this.is1v1 = aliveCount === 2;
      
      // Calculate current video timestamp
      const currentTimestamp = frame * frameInterval;
      
      // Track audio events based on state changes
      this.trackAudioEvents(prevState, currentState, currentTimestamp, frame);

      // Check for new damage events (freeze frames)
      if (currentState.freezeFrames && currentState.freezeFrames.length > prevState.freezeFrames?.length) {
        const newFreezeFrame = currentState.freezeFrames[currentState.freezeFrames.length - 1];
        currentFreezeFrame = newFreezeFrame;
        freezeFrameCounter = Math.ceil(newFreezeFrame.duration / frameInterval);

        // Add damage indicator ONLY for actual hits (not clashes)
        if (newFreezeFrame.type === 'swordHit' && newFreezeFrame.damage > 0) {
          this.damageIndicators.push({
            position: { ...newFreezeFrame.position },
            damage: newFreezeFrame.damage,
            startFrame: frame,
            endFrame: frame + VIDEO.FPS // Show for 1 second
          });
        }
        
        // Zoom in on 1v1 hits
        if (newFreezeFrame.is1v1 && newFreezeFrame.type === 'swordHit') {
          this.targetZoom = 1.15; // Zoom in by 15%
        }
      }
      
      // Smoothly interpolate zoom back to normal
      if (this.zoomLevel < this.targetZoom) {
        this.zoomLevel = Math.min(this.zoomLevel + 0.02, this.targetZoom);
      } else if (this.zoomLevel > this.targetZoom) {
        this.zoomLevel = Math.max(this.zoomLevel - 0.01, 1.0);
      }
      
      // Reset target zoom after a bit
      if (this.targetZoom > 1.0 && freezeFrameCounter === 0) {
        this.targetZoom = 1.0;
      }

      // Handle freeze frame rendering
      if (freezeFrameCounter > 0) {
        this.freezeFrameActive = true;
        freezeFrameCounter--;

        // Render with special effects
        await this.renderFrame(currentState, frame, true);
      } else {
        this.freezeFrameActive = false;
        currentFreezeFrame = null;
        await this.renderFrame(currentState, frame, false);
      }

      if (frame % 30 === 0) {
        const progress = ((frame / totalFrames) * 100).toFixed(1);
        console.log(`   Progress: ${progress}%`);
      }

      if (battle.isComplete) {
        // Add winner sound when battle ends
        if (currentState.winner !== null) {
          this.audioManager.addWinner(currentTimestamp);
        }
        
        // Add end screen frames
        for (let i = 0; i < VIDEO.FPS * 2; i++) {
          await this.renderEndScreen(battle.getState(), frame + i);
        }
        break;
      }
    }
    
    console.log(`🎵 Tracked ${this.audioManager.audioEvents.length} audio events`);
  }
  
  trackAudioEvents(prevState, currentState, timestamp, frame) {
    // Track sword events (freeze frames)
    if (currentState.freezeFrames && currentState.freezeFrames.length > prevState.freezeFrames?.length) {
      const newFreezeFrame = currentState.freezeFrames[currentState.freezeFrames.length - 1];
      
      if (newFreezeFrame.type === 'swordHit') {
        // Sword hit player
        this.audioManager.addSwordHitPlayer(timestamp, newFreezeFrame.damage);
      } else if (newFreezeFrame.type === 'swordClash') {
        // Sword hit sword
        this.audioManager.addSwordClash(timestamp);
      }
    }
    
    // Track character deaths
    for (let i = 0; i < currentState.characters.length; i++) {
      const prevChar = prevState.characters[i];
      const currChar = currentState.characters[i];
      
      if (!prevChar.isDead && currChar.isDead) {
        this.audioManager.addDeath(timestamp, currChar.id);
      }
    }
    
    // Track wall bounces by detecting when characters are at arena edge
    const arenaCenter = { x: ARENA.WIDTH / 2, y: ARENA.HEIGHT / 2 };
    const arenaRadius = ARENA.MIN_SIZE / 2;
    
    for (let i = 0; i < currentState.characters.length; i++) {
      const char = currentState.characters[i];
      if (char.isDead) continue;
      
      const distFromCenter = Math.sqrt(
        Math.pow(char.position.x - arenaCenter.x, 2) +
        Math.pow(char.position.y - arenaCenter.y, 2)
      );
      
      // Check if at wall boundary
      if (distFromCenter + CHARACTER.RADIUS >= arenaRadius - 5) {
        // Prevent duplicate sounds (only play if not played recently)
        const lastBounce = this.lastWallBounceFrame[i] || -100;
        if (frame - lastBounce > 8) { // At least 8 frames apart (~133ms at 60fps)
          const velocity = Math.sqrt(char.velocity.x ** 2 + char.velocity.y ** 2);
          this.audioManager.addWallBounce(timestamp, velocity);
          this.lastWallBounceFrame[i] = frame;
        }
      }
    }
    
    // Track character collisions
    for (let i = 0; i < currentState.characters.length; i++) {
      if (currentState.characters[i].isDead) continue;
      
      for (let j = i + 1; j < currentState.characters.length; j++) {
        if (currentState.characters[j].isDead) continue;
        
        const char1 = currentState.characters[i];
        const char2 = currentState.characters[j];
        
        const dx = char1.position.x - char2.position.x;
        const dy = char1.position.y - char2.position.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < (CHARACTER.RADIUS * 2 + 5)) {
          // Prevent duplicate sounds - track per pair
          const pairKey = `${i}_${j}`;
          const lastPairBounce = this.lastCharacterBounceFrame[pairKey] || -100;
          const globalLastBounce = this.lastCharacterBounceGlobal || -100;
          
          // Require both pair-specific and global cooldown
          if (frame - lastPairBounce > 15 && frame - globalLastBounce > 5) {
            const velocity1 = Math.sqrt(char1.velocity.x ** 2 + char1.velocity.y ** 2);
            const velocity2 = Math.sqrt(char2.velocity.x ** 2 + char2.velocity.y ** 2);
            const avgVelocity = (velocity1 + velocity2) / 2;
            
            this.audioManager.addCharacterBounce(timestamp, avgVelocity);
            this.lastCharacterBounceFrame[pairKey] = frame;
            this.lastCharacterBounceGlobal = frame;
          }
        }
      }
    }
  }

  async renderFrame(battleState, frameNumber, isFreeze = false) {
    const { ctx, canvas } = this;

    // Apply screen shake effect during freeze frames
    const shakeX = isFreeze ? (Math.random() - 0.5) * 10 : 0;
    const shakeY = isFreeze ? (Math.random() - 0.5) * 10 : 0;

    // Clear canvas with gradient background (darker during freeze)
    const gradient = ctx.createLinearGradient(0, 0, VIDEO.WIDTH, VIDEO.HEIGHT);
    if (isFreeze) {
      gradient.addColorStop(0, '#0A1015');
      gradient.addColorStop(0.5, '#152025');
      gradient.addColorStop(1, '#1C2530');
    } else {
      gradient.addColorStop(0, '#0F2027');
      gradient.addColorStop(0.5, '#203A43');
      gradient.addColorStop(1, '#2C5364');
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIDEO.WIDTH, VIDEO.HEIGHT);

    // Calculate scale to fit arena in vertical video (with zoom for 1v1)
    const baseScale = Math.min(VIDEO.WIDTH / ARENA.WIDTH, VIDEO.HEIGHT * 0.6 / ARENA.HEIGHT);
    const scale = baseScale * this.zoomLevel;
    const offsetX = (VIDEO.WIDTH - ARENA.WIDTH * scale) / 2 + shakeX;
    const offsetY = (VIDEO.HEIGHT - ARENA.HEIGHT * scale) / 2 + shakeY;

    // Save context state
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Draw arena boundary
    this.drawArena(ctx);

    // Draw characters
    for (const character of battleState.characters) {
      if (!character.isDead) {
        await this.drawCharacter(ctx, character, isFreeze);
      }
    }

    // Draw damage indicators
    this.drawDamageIndicators(ctx, frameNumber, scale);

    // Restore context
    ctx.restore();

    // Draw UI overlay
    this.drawUI(ctx, battleState);

    // Add freeze frame effect overlay
    if (isFreeze) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(0, 0, VIDEO.WIDTH, VIDEO.HEIGHT);
    }

    // Save frame
    await this.saveFrame(frameNumber);
  }

  drawArena(ctx) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.3;

    // Simple circular arena for now
    ctx.beginPath();
    ctx.arc(ARENA.WIDTH / 2, ARENA.HEIGHT / 2, ARENA.MIN_SIZE / 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  async drawCharacter(ctx, character, isFreeze = false) {
    const { position, color, health, maxHealth, swordAngle, isInvincible, lightsaberColor, jediImage } = character;

    // Draw Jedi head image (or fallback to circle)
    try {
      // For now, draw a circle with the character color since we don't have actual Jedi PNGs
      // In production, you'd load actual Jedi head images
      // const jediImg = await loadImage(`./assets/jedi/${jediImage}.png`);

      // Add glow effect during freeze or invincibility
      if (isFreeze || isInvincible) {
        ctx.shadowColor = isInvincible ? '#FFD700' : lightsaberColor;
        ctx.shadowBlur = isInvincible ? 30 : 20;
      }

      // Draw character as circle (placeholder for Jedi head)
      const gradient = ctx.createRadialGradient(
        position.x - CHARACTER.RADIUS / 3,
        position.y - CHARACTER.RADIUS / 3,
        0,
        position.x,
        position.y,
        CHARACTER.RADIUS
      );
      gradient.addColorStop(0, this.lightenColor(color, 30));
      gradient.addColorStop(1, color);

      ctx.fillStyle = gradient;
      ctx.strokeStyle = isInvincible ? '#FFD700' : '#FFFFFF';
      ctx.lineWidth = isInvincible ? 4 : 2;
      ctx.beginPath();
      ctx.arc(position.x, position.y, CHARACTER.RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Draw invincibility shield indicator
      if (isInvincible) {
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(position.x, position.y, CHARACTER.RADIUS + 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Reset shadow
      ctx.shadowBlur = 0;
    } catch (error) {
      // Fallback to circle if image loading fails
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(position.x, position.y, CHARACTER.RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw health bar
    const healthPercent = health / maxHealth;
    const healthBarWidth = CHARACTER.RADIUS * 2.5;
    const healthBarHeight = 6;
    const healthBarY = position.y - CHARACTER.RADIUS - 20;

    // Health bar background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.fillRect(position.x - healthBarWidth / 2, healthBarY, healthBarWidth, healthBarHeight);
    ctx.strokeRect(position.x - healthBarWidth / 2, healthBarY, healthBarWidth, healthBarHeight);

    // Health bar fill
    const healthGradient = ctx.createLinearGradient(
      position.x - healthBarWidth / 2, healthBarY,
      position.x + healthBarWidth / 2, healthBarY
    );
    if (healthPercent > 0.5) {
      healthGradient.addColorStop(0, '#2E7D32');
      healthGradient.addColorStop(1, '#4CAF50');
    } else if (healthPercent > 0.25) {
      healthGradient.addColorStop(0, '#F57C00');
      healthGradient.addColorStop(1, '#FFC107');
    } else {
      healthGradient.addColorStop(0, '#C62828');
      healthGradient.addColorStop(1, '#F44336');
    }
    ctx.fillStyle = healthGradient;
    ctx.fillRect(position.x - healthBarWidth / 2 + 1, healthBarY + 1, (healthBarWidth - 2) * healthPercent, healthBarHeight - 2);

    // Draw LIGHTSABER with glow effect
    ctx.save();
    ctx.translate(position.x, position.y);
    ctx.rotate(swordAngle);

    // Outer glow (largest)
    ctx.shadowColor = lightsaberColor;
    ctx.shadowBlur = 25;
    ctx.strokeStyle = lightsaberColor;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(WEAPONS.SWORD.ORBIT_RADIUS - 10, 0);
    ctx.lineTo(WEAPONS.SWORD.ORBIT_RADIUS + WEAPONS.SWORD.LENGTH, 0);
    ctx.stroke();

    // Middle glow
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 8;
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.moveTo(WEAPONS.SWORD.ORBIT_RADIUS - 10, 0);
    ctx.lineTo(WEAPONS.SWORD.ORBIT_RADIUS + WEAPONS.SWORD.LENGTH, 0);
    ctx.stroke();

    // Inner core (bright)
    ctx.globalAlpha = 1.0;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF'; // White core
    ctx.beginPath();
    ctx.moveTo(WEAPONS.SWORD.ORBIT_RADIUS - 10, 0);
    ctx.lineTo(WEAPONS.SWORD.ORBIT_RADIUS + WEAPONS.SWORD.LENGTH, 0);
    ctx.stroke();

    // Reset shadow
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1.0;

    // Draw lightsaber hilt
    ctx.fillStyle = '#666666';
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1;
    ctx.fillRect(WEAPONS.SWORD.ORBIT_RADIUS - 20, -3, 15, 6);
    ctx.strokeRect(WEAPONS.SWORD.ORBIT_RADIUS - 20, -3, 15, 6);

    ctx.restore();
  }

  drawDamageIndicators(ctx, frameNumber, scale) {
    this.damageIndicators.forEach(indicator => {
      if (frameNumber >= indicator.startFrame && frameNumber <= indicator.endFrame) {
        const progress = (frameNumber - indicator.startFrame) / (indicator.endFrame - indicator.startFrame);
        const opacity = 1 - progress;
        const yOffset = -progress * 50; // Float upward

        ctx.save();
        ctx.font = `bold ${36 / scale}px Arial`;
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(255, 255, 0, ${opacity})`;
        ctx.strokeStyle = `rgba(0, 0, 0, ${opacity})`;
        ctx.lineWidth = 3 / scale;

        const text = `-${indicator.damage}`;
        ctx.strokeText(text, indicator.position.x, indicator.position.y + yOffset);
        ctx.fillText(text, indicator.position.x, indicator.position.y + yOffset);
        ctx.restore();
      }
    });
  }

  lightenColor(color, percent) {
    // Convert hex to RGB and lighten
    const num = parseInt(color.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = (num >> 16) + amt;
    const G = (num >> 8 & 0x00FF) + amt;
    const B = (num & 0x0000FF) + amt;
    return '#' + (0x1000000 + (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
      (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
      (B < 255 ? B < 1 ? 0 : B : 255))
      .toString(16).slice(1);
  }

  drawUI(ctx, battleState) {
    // Draw title with shadow
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 48px Arial';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;
    ctx.fillText('JEDI BATTLE', VIDEO.WIDTH / 2, 100);
    ctx.shadowBlur = 0;

    // Draw scores
    const aliveCharacters = battleState.characters.filter(c => !c.isDead);
    let yOffset = 200;

    ctx.font = 'bold 32px Arial';
    battleState.characters.forEach((character, index) => {
      ctx.fillStyle = character.color;
      const healthText = `Player ${index + 1}: ${Math.round(character.health)}HP`;
      ctx.fillText(healthText, VIDEO.WIDTH / 2, yOffset);
      yOffset += 50;
    });

    // Draw battle time
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '24px Arial';
    const timeSeconds = (battleState.duration / 1000).toFixed(1);
    ctx.fillText(`Time: ${timeSeconds}s`, VIDEO.WIDTH / 2, VIDEO.HEIGHT - 100);
  }

  async renderEndScreen(battleState, frameNumber) {
    const { ctx } = this;

    // Darken background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, VIDEO.WIDTH, VIDEO.HEIGHT);

    // Winner text
    ctx.fillStyle = '#FFD700';
    ctx.font = 'bold 72px Arial';
    ctx.textAlign = 'center';

    const winner = battleState.characters.find(c => c.id + 1 === battleState.winner);
    ctx.fillText(' WINNNERR!', VIDEO.WIDTH / 2, VIDEO.HEIGHT / 2 - 100);
    if (winner) {
      ctx.fillStyle = winner.color;
      ctx.font = 'bold 48px Arial';
      ctx.fillText(`Player ${winner.id + 1}`, VIDEO.WIDTH / 2, VIDEO.HEIGHT / 2);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '32px Arial';
    }

    await this.saveFrame(frameNumber);
  }

  async saveFrame(frameNumber) {
    const paddedNumber = frameNumber.toString().padStart(5, '0');
    const framePath = path.join(this.framesDir, `frame_${paddedNumber}.png`);

    const buffer = this.canvas.toBuffer('image/png');
    await require('fs').promises.writeFile(framePath, buffer);
  }

  async encodeVideo(audioConfig = null) {
    const outputPath = path.join(this.videosDir, `${this.battleData.config.id}.mp4`);

    console.log('🎥 Encoding video with FFmpeg...');

    let ffmpegCommand;
    
    if (audioConfig && audioConfig.audioInputs) {
      // Build FFmpeg command with audio
      const videoInput = `-framerate ${VIDEO.FPS} -i "${this.framesDir}/frame_%05d.png"`;
      
      // Complex filter for audio mixing
      const filterComplex = audioConfig.filterComplex ? 
        `-filter_complex "${audioConfig.filterComplex}"` : '';
      
      // Audio mapping
      const audioMap = audioConfig.audioMap || '';
      
      ffmpegCommand = `ffmpeg ${videoInput} ${audioConfig.audioInputs} \
                ${filterComplex} \
                -map 0:v ${audioMap} \
                -c:v libx264 -preset ${VIDEO.PRESET} -crf ${VIDEO.CRF} \
                -pix_fmt yuv420p -vf "scale=${VIDEO.WIDTH}:${VIDEO.HEIGHT}" \
                -c:a aac -b:a 192k \
                -shortest -y "${outputPath}"`;
    } else {
      // No audio - original command
      ffmpegCommand = `ffmpeg -framerate ${VIDEO.FPS} -i "${this.framesDir}/frame_%05d.png" \
                -c:v libx264 -preset ${VIDEO.PRESET} -crf ${VIDEO.CRF} \
                -pix_fmt yuv420p -vf "scale=${VIDEO.WIDTH}:${VIDEO.HEIGHT}" \
                -y "${outputPath}"`;
    }

    try {
      await execAsync(ffmpegCommand);
      return outputPath;
    } catch (error) {
      console.error('FFmpeg error:', error);
      console.error('Command was:', ffmpegCommand);
      throw error;
    }
  }

  async cleanup() {
    // Remove frame files
    const fs = require('fs').promises;
    try {
      await fs.rm(this.framesDir, { recursive: true, force: true });
    } catch (error) {
      console.warn('Could not clean up frames:', error.message);
    }
  }
}

module.exports = VideoRenderer;
