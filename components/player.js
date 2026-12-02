/**
 * Player entity controller: manages positioning, physical dimensions, smooth
 * lane-to-lane steering, strict boundary clamping, boost/shield state, and sprite rendering.
 */
(function (TG) {
  const { COLORS, PLAYER, TUNNEL } = TG.CONFIG;

  // Convex hull matching the 42x48 delta interceptor sprite silhouette
  const LOCAL_HITBOX_POLY = [
    { x: 0, y: -22 },
    { x: 18, y: 12 },
    { x: 8, y: 16 },
    { x: -8, y: 16 },
    { x: -18, y: 12 },
  ];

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
      this.targetLane = Math.floor(TUNNEL.laneCount / 2);
      this._laneSnapActive = false;
      this.maxShields = difficulty.maxShields;
      this.shields = difficulty.maxShields;
      this.invulnTimer = 0;
      this.damageFlashTimer = 0;
      this.padBoostTimer = 0;
      this.alive = true;
    }

    setPosition(x, y) {
      const halfW = Math.max(this.radius, this.width * 0.5);
      const halfH = this.height * 0.5;
      this.x = Math.max(halfW, Math.min(this.canvasWidth - halfW, x));
      this.y = Math.max(halfH, Math.min(this.canvasHeight - halfH, y));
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

    getHitboxPolygon() {
      const bankCompressX = 1 - Math.abs(this.bankAngle) * 0.22;
      return TG.Collision.transformPolygon(
        LOCAL_HITBOX_POLY,
        this.x,
        this.y,
        this.bankAngle,
        bankCompressX,
        1
      );
    }

    isInvulnerable() {
      return this.invulnTimer > 0 || !this.alive;
    }

    applyImpactKnockback(direction) {
      if (!direction) return;
      this._laneSnapActive = false;
      this.vx = direction * 250;
    }

    update(dt, input, tunnel, particles, forwardSpeed) {
      if (!this.alive) return { hitWall: false, boosting: false };

      this.animTime += dt;
      this.braking = input.isBraking;

      this._updateTimers(dt);
      this._updateMovement(dt, input, tunnel);
      const boosting = this._updateBoost(dt, input);
      this._emitThrusterParticles(particles, forwardSpeed, boosting);
      const hitWall = this._constrainToTunnel(tunnel);

      return { hitWall, boosting };
    }

    _updateTimers(dt) {
      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      }
      if (this.damageFlashTimer > 0) {
        this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
      }
      if (this.padBoostTimer > 0) {
        this.padBoostTimer = Math.max(0, this.padBoostTimer - dt);
      }
    }

    _updateMovement(dt, input, tunnel) {
      const axis = input.steerAxis;
      const laneStep = input.consumeLaneStep();

      if (axis !== 0) {
        // Manual continuous steering cancels any active lane snap
        this._laneSnapActive = false;
        const reversing = this.vx !== 0 && Math.sign(axis) !== Math.sign(this.vx);
        const accel = PLAYER.steerAccel * (reversing ? PLAYER.counterSteerMultiplier : 1);
        this.vx += axis * accel * dt;
      } else if (laneStep !== 0) {
        const currentLane = tunnel.getNearestLaneIndex(this.x, this.y);
        this.targetLane = Math.max(
          0,
          Math.min(TUNNEL.laneCount - 1, currentLane + laneStep)
        );
        this._laneSnapActive = true;
      }

      if (this._laneSnapActive && axis === 0) {
        const lanes = tunnel.getLaneCentersAtY(this.y);
        const targetX = lanes[this.targetLane] ?? this.x;
        const deltaX = targetX - this.x;

        if (Math.abs(deltaX) <= 2) {
          this.x = targetX;
          this.vx *= Math.exp(-PLAYER.steerFriction * dt);
          this._laneSnapActive = false;
        } else {
          const desiredVx = Math.max(
            -PLAYER.maxSteerSpeed,
            Math.min(PLAYER.maxSteerSpeed, deltaX * PLAYER.laneSnapStiffness)
          );
          this.vx += (desiredVx - this.vx) * Math.min(1, dt * 18);
          this.x += this.vx * dt;
        }
      } else {
        if (axis === 0) {
          // Frame-rate independent smooth damping when keys are released
          this.vx *= Math.exp(-PLAYER.steerFriction * dt);
          if (Math.abs(this.vx) < 2) this.vx = 0;
        }
        this.vx = Math.max(-PLAYER.maxSteerSpeed, Math.min(PLAYER.maxSteerSpeed, this.vx));
        this.x += this.vx * dt;
      }

      const targetAngle = (this.vx / PLAYER.maxSteerSpeed) * PLAYER.maxBankAngle;
      this.bankAngle += (targetAngle - this.bankAngle) * Math.min(1, dt * 15);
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
      const halfCraft = Math.max(this.radius, this.width * 0.5) + TUNNEL.wallPadding;
      const halfH = this.height * 0.5;

      // Keep vertical position strictly inside playable canvas
      this.y = Math.max(halfH, Math.min(this.canvasHeight - halfH, this.y));

      const minX = Math.max(halfCraft, bounds.left + halfCraft);
      const maxX = Math.min(this.canvasWidth - halfCraft, bounds.right - halfCraft);

      if (minX >= maxX) {
        this.x = (minX + maxX) * 0.5;
        this.vx = 0;
        return false;
      }

      if (this.x <= minX) {
        const hitLeft = this.x < minX - 0.5 || this.vx < -20;
        this.x = minX;
        if (this.vx < 0) this.vx = 0;
        this._laneSnapActive = false;
        return hitLeft;
      }

      if (this.x >= maxX) {
        const hitRight = this.x > maxX + 0.5 || this.vx > 20;
        this.x = maxX;
        if (this.vx > 0) this.vx = 0;
        this._laneSnapActive = false;
        return hitRight;
      }

      return false;
    }

    takeDamage() {
      if (this.invulnTimer > 0 || !this.alive) return false;
      this.shields -= 1;
      this.invulnTimer = PLAYER.invulnDuration;
      this.damageFlashTimer = 0.25;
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
        damageFlashTimer: this.damageFlashTimer,
        shields: this.shields,
        radius: this.radius,
      });
    }
  }

  TG.Player = Player;
})(window.TunnelGame);
