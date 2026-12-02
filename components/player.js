/**
 * Player interceptor craft: physics, steering, boost energy, shield/invulnerability, and 2D rendering.
 */
(function (TG) {
  const { COLORS, PLAYER } = TG.CONFIG;

  class Player {
    constructor(canvasWidth, canvasHeight) {
      this.canvasWidth = canvasWidth;
      this.canvasHeight = canvasHeight;
      this.radius = PLAYER.radius;
      this.reset(TG.CONFIG.DIFFICULTIES.overdrive);
    }

    reset(difficulty) {
      this.x = this.canvasWidth * 0.5;
      this.y = this.canvasHeight * PLAYER.yRatio;
      this.vx = 0;
      this.bankAngle = 0;
      this.boost = 100;
      this.maxShields = difficulty.maxShields;
      this.shields = difficulty.maxShields;
      this.invulnTimer = 0;
      this.padBoostTimer = 0;
      this.alive = true;
    }

    update(dt, input, tunnel, particles, forwardSpeed) {
      if (!this.alive) return { hitWall: false, boosting: false };

      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }
      if (this.padBoostTimer > 0) {
        this.padBoostTimer = Math.max(0, this.padBoostTimer - dt);
      }

      // Horizontal acceleration & smooth damping
      const axis = input.steerAxis;
      if (axis !== 0) {
        this.vx += axis * PLAYER.steerAccel * dt;
      } else {
        this.vx -= this.vx * Math.min(1, PLAYER.steerFriction * dt);
      }
      this.vx = Math.max(-PLAYER.maxSteerSpeed, Math.min(PLAYER.maxSteerSpeed, this.vx));
      this.x += this.vx * dt;

      // Smooth ship banking angle
      const targetAngle = (this.vx / PLAYER.maxSteerSpeed) * PLAYER.maxBankAngle;
      this.bankAngle += (targetAngle - this.bankAngle) * Math.min(1, dt * 14);

      // Boost resource handling
      const wantsBoost = input.isBoosting && this.boost > 1;
      const boosting = wantsBoost || this.padBoostTimer > 0;
      if (wantsBoost && this.padBoostTimer <= 0) {
        this.boost = Math.max(0, this.boost - PLAYER.boostDrainRate * dt);
      } else {
        this.boost = Math.min(100, this.boost + PLAYER.boostRegenRate * dt);
      }

      // Emit thruster exhaust particles
      const exhaustColor = boosting ? COLORS.wallMagenta : COLORS.wallCyan;
      particles.emitExhaust(this.x - 7, this.y + 18, exhaustColor, forwardSpeed, boosting);
      particles.emitExhaust(this.x + 7, this.y + 18, exhaustColor, forwardSpeed, boosting);

      // Check tunnel wall collision and push ship back inside corridor
      let hitWall = false;
      const bounds = tunnel.getBoundsAtY(this.y);
      const minX = bounds.left + this.radius;
      const maxX = bounds.right - this.radius;

      if (this.x < minX) {
        this.x = minX;
        this.vx = Math.abs(this.vx) * 0.45 + 90;
        hitWall = true;
      } else if (this.x > maxX) {
        this.x = maxX;
        this.vx = -Math.abs(this.vx) * 0.45 - 90;
        hitWall = true;
      }

      return { hitWall, boosting };
    }

    takeDamage() {
      if (this.invulnTimer > 0 || !this.alive) return false;
      this.shields -= 1;
      this.invulnTimer = PLAYER.invulnDuration;
      if (this.shields <= 0) {
        this.shields = 0;
        this.alive = false;
      }
      return true;
    }

    addShield() {
      if (this.shields < this.maxShields) {
        this.shields += 1;
        return true;
      }
      return false;
    }

    render(ctx, boosting) {
      if (!this.alive) return;

      // Flicker during post-hit invulnerability
      if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
        return;
      }

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.bankAngle);

      // Thruster flame cone
      const flameLen = boosting ? 28 + Math.random() * 10 : 14 + Math.random() * 5;
      ctx.fillStyle = boosting ? COLORS.wallMagenta : COLORS.wallCyan;
      ctx.shadowColor = boosting ? COLORS.wallMagenta : COLORS.wallCyan;
      ctx.shadowBlur = 16;

      ctx.beginPath();
      ctx.moveTo(-9, 14);
      ctx.lineTo(0, 14 + flameLen);
      ctx.lineTo(9, 14);
      ctx.closePath();
      ctx.fill();

      // Main interceptor hull
      ctx.shadowColor = COLORS.wallCyan;
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#0c2240";
      ctx.strokeStyle = COLORS.wallCyan;
      ctx.lineWidth = 2.2;

      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(18, 15);
      ctx.lineTo(6, 10);
      ctx.lineTo(0, 16);
      ctx.lineTo(-6, 10);
      ctx.lineTo(-18, 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner magenta wing accent
      ctx.shadowBlur = 0;
      ctx.strokeStyle = COLORS.wallMagenta;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, 8);
      ctx.lineTo(0, 5);
      ctx.lineTo(-10, 8);
      ctx.closePath();
      ctx.stroke();

      // Glowing cockpit core
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(4, 2);
      ctx.lineTo(0, 6);
      ctx.lineTo(-4, 2);
      ctx.closePath();
      ctx.fill();

      // Invulnerability shield ring
      if (this.invulnTimer > 0) {
        ctx.strokeStyle = "rgba(255, 42, 133, 0.75)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 9, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  TG.Player = Player;
})(window.TunnelGame);
