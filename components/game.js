/**
 * Core Game controller: manages state transitions, animation loop, scoring, and collision orchestration.
 */
(function (TG) {
  const { CANVAS_WIDTH, CANVAS_HEIGHT, COLORS, DIFFICULTIES, PLAYER, STATES } = TG.CONFIG;

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");

      this.audio = new TG.AudioManager();
      this.input = new TG.InputManager();
      this.hud = new TG.HUDManager();
      this.particles = new TG.ParticleSystem(CANVAS_WIDTH, CANVAS_HEIGHT);
      this.tunnel = new TG.Tunnel(CANVAS_WIDTH, CANVAS_HEIGHT);
      this.obstacles = new TG.ObstacleManager(this.tunnel, CANVAS_HEIGHT);
      this.player = new TG.Player(CANVAS_WIDTH, CANVAS_HEIGHT);

      this.state = STATES.TITLE;
      this.difficultyKey = "overdrive";
      this.difficulty = DIFFICULTIES[this.difficultyKey];

      this.score = 0;
      this.distance = 0;
      this.elapsed = 0;
      this.currentSpeed = this.difficulty.baseSpeed;
      this.topSpeedKmh = 0;
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.boosting = false;

      this._lastTime = 0;
      this._rafId = null;

      this._bindUI();
      this._loop = this._loop.bind(this);
    }

    _bindUI() {
      this.input.setCallbacks({
        onPauseToggle: () => this.togglePause(),
        onMuteToggle: () => this.toggleMute(),
        onStartOrRetry: () => {
          if (this.state === STATES.TITLE || this.state === STATES.GAME_OVER) {
            this.startGame();
          } else if (this.state === STATES.PAUSED) {
            this.resumeGame();
          }
        },
      });

      this.input.bindTouchButtons({
        leftEl: document.getElementById("touchLeft"),
        rightEl: document.getElementById("touchRight"),
        boostEl: document.getElementById("touchBoost"),
      });

      document.getElementById("startButton")?.addEventListener("click", () => this.startGame());
      document.getElementById("retryButton")?.addEventListener("click", () => this.startGame());
      document.getElementById("restartFromPauseButton")?.addEventListener("click", () => this.startGame());
      document.getElementById("resumeButton")?.addEventListener("click", () => this.resumeGame());
      document.getElementById("pauseButton")?.addEventListener("click", () => this.togglePause());
      document.getElementById("muteButton")?.addEventListener("click", () => this.toggleMute());

      const toTitle = () => this.showTitle();
      document.getElementById("quitToTitleButton")?.addEventListener("click", toTitle);
      document.getElementById("menuButton")?.addEventListener("click", toTitle);

      for (const btn of this.hud.els.diffButtons) {
        btn.addEventListener("click", () => {
          this.audio.playClick();
          this.setDifficulty(btn.dataset.difficulty);
        });
      }
    }

    setDifficulty(key) {
      if (!DIFFICULTIES[key]) return;
      this.difficultyKey = key;
      this.difficulty = DIFFICULTIES[key];
      this.hud.setDifficultyActive(key);
      if (this.state === STATES.TITLE) {
        this.tunnel.reset(this.difficulty);
      }
    }

    toggleMute() {
      const muted = this.audio.toggleMute();
      this.hud.setMuted(muted);
    }

    showTitle() {
      this.audio.playClick();
      this.state = STATES.TITLE;
      this.particles.clear();
      this.tunnel.reset(this.difficulty);
      this.obstacles.reset(this.difficulty);
      this.hud.setState(STATES.TITLE);
    }

    startGame() {
      this.audio.playStart();
      this.state = STATES.PLAYING;
      this.score = 0;
      this.distance = 0;
      this.elapsed = 0;
      this.currentSpeed = this.difficulty.baseSpeed;
      this.topSpeedKmh = 0;
      this.shakeTimer = 0;

      this.particles.clear();
      this.tunnel.reset(this.difficulty);
      this.obstacles.reset(this.difficulty);
      this.player.reset(this.difficulty);
      this.player.x = this.tunnel.getBoundsAtY(this.player.y).centerX;

      this.hud.setState(STATES.PLAYING);
      this._syncHud();
    }

    togglePause() {
      if (this.state === STATES.PLAYING) {
        this.audio.playClick();
        this.state = STATES.PAUSED;
        this.hud.setState(STATES.PAUSED);
      } else if (this.state === STATES.PAUSED) {
        this.resumeGame();
      }
    }

    resumeGame() {
      if (this.state !== STATES.PAUSED) return;
      this.audio.playClick();
      this.state = STATES.PLAYING;
      this.hud.setState(STATES.PLAYING);
    }

    startLoop() {
      this.hud.setState(STATES.TITLE);
      this._lastTime = performance.now();
      this._rafId = requestAnimationFrame(this._loop);
    }

    _loop(timestamp) {
      const rawDt = (timestamp - this._lastTime) / 1000;
      this._lastTime = timestamp;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this._update(dt);
      this._render();

      this._rafId = requestAnimationFrame(this._loop);
    }

    _update(dt) {
      if (this.state === STATES.TITLE) {
        // Live animated backdrop behind the title screen
        this.tunnel.update(dt, 280, 0);
        this.particles.update(dt, 280);
        this.boosting = false;
        return;
      }

      if (this.state !== STATES.PLAYING) return;

      this.elapsed += dt;
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      }

      // Compute progressive forward velocity
      const baseCruise = Math.min(
        this.difficulty.maxSpeed,
        this.difficulty.baseSpeed + this.elapsed * this.difficulty.speedRamp
      );

      let speedFactor = 1;
      if (this.input.isBraking) {
        speedFactor = PLAYER.brakeSpeedMultiplier;
      }

      const playerResult = this.player.update(
        dt,
        this.input,
        this.tunnel,
        this.particles,
        this.currentSpeed
      );
      this.boosting = playerResult.boosting;

      if (this.boosting) {
        speedFactor = PLAYER.boostSpeedMultiplier;
      }

      const targetSpeed = baseCruise * speedFactor;
      this.currentSpeed += (targetSpeed - this.currentSpeed) * Math.min(1, dt * 8);

      const metersDelta = (this.currentSpeed * dt) / 14;
      this.distance += metersDelta;
      this.score +=
        metersDelta * 12 * this.difficulty.scoreMultiplier * (this.boosting ? 1.5 : 1);

      const speedKmh = this.currentSpeed * 0.72;
      if (speedKmh > this.topSpeedKmh) {
        this.topSpeedKmh = speedKmh;
      }

      this.tunnel.update(dt, this.currentSpeed, this.distance);
      this.obstacles.update(dt, this.currentSpeed, this.elapsed);
      this.particles.update(dt, this.currentSpeed);

      if (playerResult.hitWall) {
        this._handleDamage(this.player.x, this.player.y, COLORS.wallCyan);
      }

      const col = this.obstacles.checkCollisions(this.player);
      if (col.hitBoostPad) {
        this.player.padBoostTimer = 0.9;
        this.player.boost = Math.min(100, this.player.boost + 24);
        this.score += 120 * this.difficulty.scoreMultiplier;
        this.audio.playBoostPad();
        this.particles.emitBurst(this.player.x, this.player.y, COLORS.wallCyan, 16, 80, 260, 3);
      }
      if (col.collectedOrb) {
        this.player.boost = Math.min(100, this.player.boost + 28);
        this.score += 150 * this.difficulty.scoreMultiplier;
        this.audio.playPickup(false);
        this.particles.emitBurst(col.impactX, col.impactY, COLORS.wallCyan, 14, 70, 210, 3);
      }
      if (col.collectedShield) {
        this.player.addShield();
        this.score += 200 * this.difficulty.scoreMultiplier;
        this.audio.playPickup(true);
        this.particles.emitBurst(col.impactX, col.impactY, COLORS.wallMagenta, 18, 80, 240, 3.2);
      }
      if (col.hitHazard) {
        this._handleDamage(col.impactX, col.impactY, COLORS.danger);
      }

      this._syncHud();
    }

    _handleDamage(x, y, sparkColor) {
      const damaged = this.player.takeDamage();
      if (!damaged) return;

      this.shakeTimer = 0.25;
      this.shakeIntensity = 8;
      this.particles.emitBurst(x, y, sparkColor, 24, 90, 300, 3.4);

      if (!this.player.alive) {
        this.audio.playGameOver();
        this.state = STATES.GAME_OVER;
        const isNewRecord = this.hud.saveBestScore(this.score);
        this.hud.showGameOver({
          score: this.score,
          distance: this.distance,
          topSpeedKmh: this.topSpeedKmh,
          isNewRecord,
        });
      } else {
        this.audio.playHit();
      }
    }

    _syncHud() {
      this.hud.updateTelemetry({
        score: this.score,
        distance: this.distance,
        speedKmh: this.currentSpeed * 0.72,
        boost: this.player.boost,
        shields: this.player.shields,
        maxShields: this.player.maxShields,
      });
    }

    _render() {
      const ctx = this.ctx;
      ctx.save();

      // Clear background
      ctx.fillStyle = COLORS.voidBg;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Camera shake offset during impacts
      if (this.shakeTimer > 0) {
        const mag = this.shakeIntensity * (this.shakeTimer / 0.25);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      this.particles.renderBackgroundStreaks(ctx, this.boosting ? 1.9 : 1);
      this.tunnel.render(ctx, this.boosting);

      if (this.state !== STATES.TITLE) {
        this.obstacles.render(ctx);
        this.player.render(ctx, this.boosting);
      }

      this.particles.render(ctx);
      ctx.restore();
    }
  }

  TG.Game = Game;
})(window.TunnelGame);
