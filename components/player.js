/**
 * Player entity controller: manages positioning, physical dimensions, steering,
 * boost energy, shield/invulnerability state, and delegates 2D sprite rendering.
 */
(function (TG) {
  const { COLORS, PLAYER } = TG.CONFIG;

  class Player {
    constructor(canvasWidth, canvasHeight) {
      this.canvasWidth = canvasWidth;
      this.canvasHeight = canvasHeight;

      // Dimensions & collision footprint
      this.width = PLAYER.width;
      this.height = PLAYER.height;
      this.radius = PLAYER.radius;

      // Sprite renderer
      this.sprite = new TG.PlayerSprite(this.width, this.height);

      this.reset(TG.CONFIG.DIFFICULTIES.overdrive);
    }

    reset(difficulty) {
      this.setPosition(this.canvasWidth * 0.5, this.canvasHeight * PLAYER.yRatio);
      this.vx = 0;
      this.bankAngle = 0;
      this.animTime = 0;
      this.boost = 100;
      this.braking = false;
      this.maxShields = difficulty.maxShields;
      this.shields = difficulty.maxShields;
      this.invulnTimer = 0;
      this.padBoostTimer = 0;
      this.alive = true;
    }

    setPosition(x, y) {
      this.x = x;
      this.y = y;
    }

    getBounds() {
      return {
        left: this.x - this.width * 0.5,
        right: this.x + this.width * 0.5,
        top: this.y - this.height * 0.5,
        bottom: this.y + this.height * 0.5,
        width: this.width,
        height: this.height,
        radius: this.radius,
      };
    }

    update(dt, input, tunnel, particles, forwardSpeed) {
      if (!this.alive) return { hitWall: false, boosting: false };

      this.animTime += dt;
      this.braking = input.isBraking;

      this._updateTimers(dt);
      this._updateMovement(dt, input);
      const boosting = this._updateBoost(dt, input);
      this._emitThrusterParticles(particles, forwardSpeed, boosting);
      const hitWall = this._constrainToTunnel(tunnel);

      return { hitWall, boosting };
    }

    _updateTimers(dt) {
      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }
      if (this.padBoostTimer > 0) {
        this.padBoostTimer = Math.max(0, this.padBoostTimer - dt);
      }
    }

    _updateMovement(dt, input) {
      const axis = input.steerAxis;
      if (axis !== 0) {
        this.vx += axis * PLAYER.steerAccel * dt;
      } else {
        this.vx -= this.vx * Math.min(1, PLAYER.steerFriction * dt);
      }

      this.vx = Math.max(-PLAYER.maxSteerSpeed, Math.min(PLAYER.maxSteerSpeed, this.vx));
      this.x += this.vx * dt;

      const targetAngle = (this.vx / PLAYER.maxSteerSpeed) * PLAYER.maxBankAngle;
      this.bankAngle += (targetAngle - this.bankAngle) * Math.min(1, dt * 14);
    }

    _updateBoost(dt, input) {
      const wantsBoost = input.isBoosting && this.boost > 1;
      const boosting = wantsBoost || this.padBoostTimer > 0;

      if (wantsBoost && this.padBoostTimer <= 0) {
        this.boost = Math.max(0, this.boost - PLAYER.boostDrainRate * dt);
      } else {
        this.boost = Math.min(100, this.boost + PLAYER.boostRegenRate * dt);
      }

      return boosting;
    }

    _emitThrusterParticles(particles, forwardSpeed, boosting) {
      const exhaustColor = boosting ? COLORS.wallMagenta : COLORS.wallCyan;
      const exhaustY = this.y + this.height * 0.36;
      const offsetX = this.width * 0.18;

      particles.emitExhaust(this.x - offsetX, exhaustY, exhaustColor, forwardSpeed, boosting);
      particles.emitExhaust(this.x + offsetX, exhaustY, exhaustColor, forwardSpeed, boosting);
    }

    _constrainToTunnel(tunnel) {
      const bounds = tunnel.getBoundsAtY(this.y);
      const minX = bounds.left + this.radius;
      const maxX = bounds.right - this.radius;

      if (this.x < minX) {
        this.x = minX;
        this.vx = Math.abs(this.vx) * 0.45 + 90;
        return true;
      }

      if (this.x > maxX) {
        this.x = maxX;
        this.vx = -Math.abs(this.vx) * 0.45 - 90;
        return true;
      }

      return false;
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

      this.sprite.render(ctx, {
        x: this.x,
        y: this.y,
        bankAngle: this.bankAngle,
        animTime: this.animTime,
        boosting,
        braking: this.braking,
        invulnTimer: this.invulnTimer,
        shields: this.shields,
        radius: this.radius,
      });
    }
  }

  TG.Player = Player;
})(window.TunnelGame);
