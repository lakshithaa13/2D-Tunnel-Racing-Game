/**
 * Core Game controller: manages HTML5 Canvas dimensions, animation timing,
 * continuous update/render loop, and state transitions (menu, playing, paused, game over, victory).
 */
(function (TG) {
  const {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    MAX_DPR,
    COLORS,
    DIFFICULTIES,
    PLAYER,
    PROGRESSION,
    STATES,
    TIMING,
  } = TG.CONFIG;

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.logicalWidth = CANVAS_WIDTH;
      this.logicalHeight = CANVAS_HEIGHT;
      this.dpr = 1;

      this.configureCanvas();

      this.audio = new TG.AudioManager();
      this.input = new TG.InputManager();
      this.hud = new TG.HUDManager();
      this.particles = new TG.ParticleSystem(CANVAS_WIDTH, CANVAS_HEIGHT);
      this.tunnel = new TG.Tunnel(CANVAS_WIDTH, CANVAS_HEIGHT);
      this.obstacles = new TG.ObstacleManager(this.tunnel, CANVAS_HEIGHT);
      this.player = new TG.Player(CANVAS_WIDTH, CANVAS_HEIGHT);
      this.lighting = new TG.LightingSystem(CANVAS_WIDTH, CANVAS_HEIGHT);

      this.state = STATES.MENU;
      this.difficultyKey = "level1";
      this.difficulty = DIFFICULTIES[this.difficultyKey];
      this.tunnel.reset(this.difficulty);
      this.lighting.reset(this.difficulty);
      this.particles.setTheme(this.difficulty.levelTheme);
      this.hud.setDifficultyActive(this.difficultyKey);

      this.score = 0;
      this.levelStartScore = 0;
      this.campaignRun = false;
      this.level = 1;
      this.energyCollected = 0;
      this.nearMissCount = 0;
      this.boostPadsUsed = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.comboMultiplier = 1;
      this.distance = 0;
      this.elapsed = 0;
      this.animationTime = 0;
      this.lastLightingZone = "STANDARD";
      this.finalSequenceTimer = 0;
      this.fireworkTimer = 0;
      this._pendingVictoryPayload = null;
      this.currentSpeed = this.difficulty.baseSpeed;
      this.topSpeedKmh = 0;
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.impactVignetteTimer = 0;
      this.shockwaves = [];
      this.floatingPopups = [];
      this.boosting = false;
      this.timedChallenge = {
        active: false,
        stage: 0,
        timer: 0,
        collected: 0,
        goal: 2,
      };
      this.transitionTimer = 0;
      this.transitionDuration = 0.95;
      this.transitionTargetKey = "overdrive";

      this._lastTime = 0;
      this._rafId = null;
      this._running = false;

      this._bindUI();
      this._loop = this._loop.bind(this);
      this._onVisibilityChange = this._onVisibilityChange.bind(this);
      this._onResize = this._onResize.bind(this);

      document.addEventListener("visibilitychange", this._onVisibilityChange);
      window.addEventListener("resize", this._onResize);
    }

    configureCanvas() {
      this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      this.canvas.width = Math.round(this.logicalWidth * this.dpr);
      this.canvas.height = Math.round(this.logicalHeight * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    _onResize() {
      const nextDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      if (nextDpr !== this.dpr) {
        this.configureCanvas();
      }
    }

    _onVisibilityChange() {
      if (document.hidden && this.state === STATES.PLAYING) {
        this.togglePause();
      } else if (!document.hidden) {
        this._lastTime = performance.now();
      }
    }

    _bindUI() {
      this.input.setCallbacks({
        onPauseToggle: () => this.togglePause(),
        onMuteToggle: () => this.toggleMute(),
        onStartOrRetry: () => {
          if (this.state === STATES.MENU) {
            this.startGame(false);
          } else if (this.state === STATES.GAME_OVER) {
            this.startGame(this.campaignRun);
          } else if (this.state === STATES.VICTORY) {
            const nextKey = this.difficulty.nextKey || this.difficulty.bonusKey;
            if (nextKey) {
              this.transitionToNextLevel(nextKey);
            } else {
              this.startGame(false);
            }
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

      document.getElementById("startButton")?.addEventListener("click", () => this.startGame(false));
      document.getElementById("retryButton")?.addEventListener("click", () => this.startGame(this.campaignRun));
      document.getElementById("victoryNextButton")?.addEventListener("click", () => {
        const nextKey = this.difficulty.nextKey || this.difficulty.bonusKey;
        if (nextKey) {
          this.transitionToNextLevel(nextKey);
        }
      });
      document
        .getElementById("victoryPlayAgainButton")
        ?.addEventListener("click", () => this.startGame(this.campaignRun));
      document
        .getElementById("restartFromPauseButton")
        ?.addEventListener("click", () => this.startGame(this.campaignRun));
      document.getElementById("resumeButton")?.addEventListener("click", () => this.resumeGame());
      document.getElementById("pauseButton")?.addEventListener("click", () => this.togglePause());
      document.getElementById("muteButton")?.addEventListener("click", () => this.toggleMute());
      document.getElementById("resetProgressButton")?.addEventListener("click", () => {
        this.audio.playClick();
        this.hud.resetProgress();
        this.setDifficulty("level1");
      });

      const toMenu = () => this.showMenu();
      document.getElementById("quitToTitleButton")?.addEventListener("click", toMenu);
      document.getElementById("menuButton")?.addEventListener("click", toMenu);
      document.getElementById("victoryMenuButton")?.addEventListener("click", toMenu);

      for (const btn of this.hud.els.diffButtons) {
        btn.addEventListener("click", () => {
          const key = btn.dataset.difficulty;
          if (!this.hud.isLevelUnlocked(key)) {
            this.audio.playLocked();
            this.hud.notifyLockedLevel(key);
            return;
          }
          this.audio.playClick();
          this.setDifficulty(key);
        });
      }
    }

    setState(nextState) {
      this.state = nextState;
      this.hud.setState(nextState);
    }

    setDifficulty(key) {
      if (!DIFFICULTIES[key]) return;
      const safeKey = this.hud.isLevelUnlocked(key) ? key : "level1";
      this.difficultyKey = safeKey;
      this.difficulty = DIFFICULTIES[safeKey];
      this.hud.setDifficultyActive(safeKey);
      if (this.state === STATES.MENU) {
        this.tunnel.reset(this.difficulty);
        this.lighting.reset(this.difficulty);
        this.particles.setTheme(this.difficulty.levelTheme);
      }
    }

    toggleMute() {
      const muted = this.audio.toggleMute();
      this.hud.setMuted(muted);
    }

    transitionToNextLevel(nextKey) {
      if (!DIFFICULTIES[nextKey] || this.state === STATES.TRANSITION) return;
      this.input.clearAll();
      this.hud.unlockLevel(nextKey);
      this.levelStartScore = this.score;
      this.campaignRun = true;
      this.audio.playTransition();
      this.transitionTargetKey = nextKey;
      this.transitionTimer = this.transitionDuration;
      this.obstacles.reset(DIFFICULTIES[nextKey]);
      this.particles.clear();
      this.shockwaves.length = 0;
      this.floatingPopups.length = 0;
      this.timedChallenge.active = false;
      this.hud.updateTransition(0, DIFFICULTIES[nextKey].label);
      this.setState(STATES.TRANSITION);
    }

    showMenu() {
      this.audio.playClick();
      this.input.clearAll();
      this.campaignRun = false;
      this.levelStartScore = 0;
      this.shakeTimer = 0;
      this.impactVignetteTimer = 0;
      this.shockwaves.length = 0;
      this.floatingPopups.length = 0;
      this.timedChallenge.active = false;
      this.particles.clear();
      this.particles.setTheme(this.difficulty.levelTheme);
      this.tunnel.reset(this.difficulty);
      this.obstacles.reset(this.difficulty);
      this.lighting.reset(this.difficulty);
      this.lastLightingZone = this.lighting.getActiveZone();
      this.finalSequenceTimer = 0;
      this.fireworkTimer = 0;
      this._pendingVictoryPayload = null;
      this.hud.setDifficultyActive(this.difficultyKey);
      this.setState(STATES.MENU);
    }

    showTitle() {
      this.showMenu();
    }

    startGame(preserveScore = false) {
      if (!this.hud.isLevelUnlocked(this.difficultyKey)) {
        this.audio.playLocked();
        this.hud.notifyLockedLevel(this.difficultyKey);
        return;
      }
      this.audio.playStart();
      this.input.clearAll();
      this._lastTime = performance.now();
      if (preserveScore) {
        this.score = this.levelStartScore;
      } else {
        this.score = 0;
        this.levelStartScore = 0;
        this.campaignRun = this.difficultyKey === "level1";
      }
      this.level = this.difficulty.startingLevel || 1;
      this.energyCollected = 0;
      this.nearMissCount = 0;
      this.boostPadsUsed = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.comboMultiplier = 1;
      this.distance = 0;
      this.elapsed = 0;
      this.currentSpeed = this.difficulty.baseSpeed;
      this.topSpeedKmh = 0;
      this.shakeTimer = 0;
      this.impactVignetteTimer = 0;
      this.shockwaves.length = 0;
      this.floatingPopups.length = 0;
      this.timedChallenge.active = false;
      this.timedChallenge.stage = 0;
      this.timedChallenge.timer = 0;
      this.timedChallenge.collected = 0;

      this.particles.clear();
      this.particles.setTheme(this.difficulty.levelTheme);
      this.tunnel.reset(this.difficulty);
      this.obstacles.reset(this.difficulty);
      this.lighting.reset(this.difficulty);
      this.lastLightingZone = this.lighting.getActiveZone();
      this.finalSequenceTimer = 0;
      this.fireworkTimer = 0;
      this._pendingVictoryPayload = null;
      this.player.reset(this.difficulty);
      this.player.setPosition(
        this.tunnel.getBoundsAtY(this.player.y).centerX,
        this.player.y
      );

      this.setState(STATES.PLAYING);
      const introBanner =
        this.difficulty.levelTheme === "level5"
          ? "LEVEL 5 // AURORA SANCTUARY"
          : this.difficulty.levelTheme === "level4"
            ? "LEVEL 4 // SOLAR FORGE"
            : this.difficulty.levelTheme === "level3"
              ? "LEVEL 3 // CRYO-PLASMA CORE"
              : this.difficulty.levelTheme === "level2"
                ? "LEVEL 2 // BLACKOUT SECTOR"
                : this.difficulty.isIntroLevel
                  ? "LEVEL 1 // TRAINING CORRIDOR"
                  : `${this.difficulty.label} ENGAGED`;
      const bannerColor =
        this.difficulty.levelTheme === "level5"
          ? COLORS.wallAuroraIce
          : this.difficulty.levelTheme === "level4"
            ? COLORS.wallSolarGold
            : this.difficulty.levelTheme === "level3"
              ? COLORS.wallEmerald
              : this.difficulty.levelTheme === "level2"
                ? COLORS.amber
                : COLORS.wallCyan;
      this._spawnPopup(
        this.logicalWidth * 0.5,
        this.logicalHeight * 0.36,
        introBanner,
        bannerColor,
        1.45
      );
      this._syncHud();
    }

    togglePause() {
      if (this.state === STATES.PLAYING) {
        this.audio.playClick();
        this.input.clearAll();
        this.hud.updatePauseContext(
          this.difficulty.label,
          this.difficulty.subtitle,
          this.distance,
          this.difficulty.targetDistance
        );
        this.setState(STATES.PAUSED);
      } else if (this.state === STATES.PAUSED) {
        this.resumeGame();
      }
    }

    resumeGame() {
      if (this.state !== STATES.PAUSED) return;
      this.audio.playClick();
      this.input.clearAll();
      this._lastTime = performance.now();
      this.setState(STATES.PLAYING);
    }

    startLoop() {
      if (this._running) return;
      this._running = true;
      this.setState(STATES.MENU);
      this._lastTime = performance.now();
      this._rafId = requestAnimationFrame(this._loop);
    }

    stopLoop() {
      this._running = false;
      if (this._rafId !== null) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    _loop(timestamp) {
      if (!this._running) return;

      const rawDt = (timestamp - this._lastTime) / 1000;
      this._lastTime = timestamp;
      const dt = Math.min(
        TIMING.maxDeltaSeconds,
        Math.max(TIMING.minDeltaSeconds, rawDt)
      );

      this.update(dt);
      this.render();

      this._rafId = requestAnimationFrame(this._loop);
    }

    update(dt) {
      this.animationTime += dt;

      if (this.state === STATES.MENU) {
        // Live animated backdrop behind the main menu
        const menuSpeed = 280;
        const menuRatio = menuSpeed / this.difficulty.baseSpeed;
        this.currentSpeed = menuSpeed;
        this.tunnel.update(dt, menuSpeed, 0, menuRatio);
        this.particles.update(dt, menuSpeed);
        this.lighting.update(dt, menuSpeed, false);
        this.boosting = false;
        return;
      }

      if (this.state === STATES.TRANSITION) {
        this.transitionTimer = Math.max(0, this.transitionTimer - dt);
        const progress = 1 - this.transitionTimer / this.transitionDuration;
        const warpSpeed = 480 + progress * 720;
        const warpRatio = warpSpeed / this.difficulty.baseSpeed;
        this.currentSpeed = warpSpeed;
        this.boosting = true;
        this.player.animTime += dt;
        const centerX = this.tunnel.getBoundsAtY(this.player.y).centerX;
        this.player.x += (centerX - this.player.x) * Math.min(1, dt * 8);
        this.player.bankAngle *= Math.exp(-10 * dt);
        this.particles.emitExhaust(this.player.x - 8, this.player.y + 18, COLORS.wallMagenta, warpSpeed, true);
        this.particles.emitExhaust(this.player.x + 8, this.player.y + 18, COLORS.wallMagenta, warpSpeed, true);
        this.tunnel.update(dt, warpSpeed, this.distance, warpRatio);
        this.particles.update(dt, warpSpeed);
        this.lighting.update(dt, warpSpeed, true);
        if (progress > 0.5) {
          const nextDiff = DIFFICULTIES[this.transitionTargetKey];
          this.tunnel.difficulty = nextDiff;
          this.particles.setTheme(nextDiff.levelTheme);
          this.lighting.lightingMode = nextDiff.levelTheme || "level1";
          this.lighting.isMultiZoneSector = nextDiff.levelTheme === "level3";
          this.lighting.isBlackoutSector =
            nextDiff.levelTheme === "level2" || nextDiff.levelTheme === "hyper";
        }
        this.hud.updateTransition(progress, DIFFICULTIES[this.transitionTargetKey].label);

        if (this.transitionTimer <= 0) {
          this.boosting = false;
          this.setDifficulty(this.transitionTargetKey);
          this.startGame(true);
        }
        return;
      }

      if (this.state === STATES.FINALE) {
        const finaleSpeed = 320;
        const finaleRatio = finaleSpeed / this.difficulty.baseSpeed;
        this.currentSpeed = finaleSpeed;
        this.boosting = true;
        this.player.animTime += dt;
        const centerX = this.tunnel.getBoundsAtY(this.player.y).centerX;
        this.player.x += (centerX - this.player.x) * Math.min(1, dt * 6);
        this.player.bankAngle *= Math.exp(-8 * dt);
        this.particles.emitExhaust(this.player.x - 8, this.player.y + 18, COLORS.wallAuroraIce, finaleSpeed, true);
        this.particles.emitExhaust(this.player.x + 8, this.player.y + 18, COLORS.wallAuroraRose, finaleSpeed, true);

        for (let i = this.floatingPopups.length - 1; i >= 0; i--) {
          const pop = this.floatingPopups[i];
          pop.y -= 34 * dt;
          pop.life -= dt;
          if (pop.life <= 0) this.floatingPopups.splice(i, 1);
        }
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
          const sw = this.shockwaves[i];
          sw.life -= dt;
          if (sw.life <= 0) this.shockwaves.splice(i, 1);
        }

        this.fireworkTimer -= dt;
        if (this.fireworkTimer <= 0) {
          this.fireworkTimer = 0.28;
          const fx = this.logicalWidth * (0.2 + Math.random() * 0.6);
          const fy = this.logicalHeight * (0.16 + Math.random() * 0.36);
          this.particles.emitFirework(fx, fy);
          this.lighting.triggerIllumination("prismOrb", fx, fy);
        }

        this.tunnel.update(dt, finaleSpeed, this.distance, finaleRatio);
        this.particles.update(dt, finaleSpeed);
        this.lighting.update(dt, finaleSpeed, true);

        this.finalSequenceTimer -= dt;
        if (this.finalSequenceTimer <= 0 && this._pendingVictoryPayload) {
          this.state = STATES.VICTORY;
          this.hud.showVictory(this._pendingVictoryPayload);
        }
        return;
      }

      if (this.state === STATES.VICTORY) {
        // Gentle celebratory drift after clearing the sector
        const victorySpeed = 180;
        const victoryRatio = victorySpeed / this.difficulty.baseSpeed;
        this.currentSpeed = victorySpeed;
        if (this.difficulty.isFinalLevel) {
          this.fireworkTimer -= dt;
          if (this.fireworkTimer <= 0) {
            this.fireworkTimer = 0.65;
            const fx = this.logicalWidth * (0.18 + Math.random() * 0.64);
            const fy = this.logicalHeight * (0.16 + Math.random() * 0.35);
            this.particles.emitFirework(fx, fy);
          }
        }
        this.tunnel.update(dt, victorySpeed, this.distance, victoryRatio);
        this.particles.update(dt, victorySpeed);
        this.lighting.update(dt, victorySpeed, false);
        return;
      }

      if (this.state !== STATES.PLAYING) return;

      this.elapsed += dt;
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      }
      if (this.impactVignetteTimer > 0) {
        this.impactVignetteTimer = Math.max(0, this.impactVignetteTimer - dt);
      }
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.life -= dt;
        if (sw.life <= 0) {
          this.shockwaves.splice(i, 1);
        }
      }
      for (let i = this.floatingPopups.length - 1; i >= 0; i--) {
        const pop = this.floatingPopups[i];
        pop.y -= 42 * dt;
        pop.life -= dt;
        if (pop.life <= 0) {
          this.floatingPopups.splice(i, 1);
        }
      }
      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - dt);
        if (this.comboTimer === 0) {
          this.comboCount = 0;
          this.comboMultiplier = 1;
        }
      }

      this._updateTimedChallenges(dt);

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
      // Smooth acceleration ramps up gradually to prevent sudden speed jolts
      const speedBlendRate = targetSpeed > this.currentSpeed ? 4.2 : 7.5;
      this.currentSpeed += (targetSpeed - this.currentSpeed) * Math.min(1, dt * speedBlendRate);

      const metersDelta = (this.currentSpeed * dt) / 14;
      this.distance += metersDelta;
      this.score +=
        metersDelta * 12 * this.difficulty.scoreMultiplier * (this.boosting ? 1.5 : 1);

      const speedKmh = this.currentSpeed * 0.72;
      if (speedKmh > this.topSpeedKmh) {
        this.topSpeedKmh = speedKmh;
      }

      const speedRatio = this.currentSpeed / this.difficulty.baseSpeed;
      const remainingMeters = Math.max(0, this.difficulty.targetDistance - this.distance);
      this.tunnel.update(dt, this.currentSpeed, this.distance, speedRatio);
      this.obstacles.update(dt, this.currentSpeed, this.elapsed, remainingMeters);
      this.particles.update(dt, this.currentSpeed);
      this.lighting.update(dt, this.currentSpeed, this.boosting);

      const activeZone = this.lighting.getActiveZone();
      if (activeZone !== this.lastLightingZone) {
        this.lastLightingZone = activeZone;
        if (this.elapsed > 0.6) {
          this.audio.playZoneShift(activeZone);
          if (activeZone === "ECLIPSE" || activeZone === "EMBER GLOW") {
            const zColor = activeZone === "ECLIPSE" ? COLORS.wallSolarRed : COLORS.wallSolarGold;
            this._spawnPopup(this.logicalWidth * 0.5, this.logicalHeight * 0.28, `ZONE // ${activeZone}`, zColor, 1.0);
          }
        }
      }

      if (playerResult.hitWall) {
        // Wall boundary scrape: emit sparks & slight speed drag without leaving playable corridor
        this.currentSpeed = Math.max(
          this.difficulty.baseSpeed * 0.85,
          this.currentSpeed - 120 * dt
        );
        this.particles.emitBurst(this.player.x, this.player.y, COLORS.wallCyan, 3, 45, 130, 2.2);
      }

      if (this.state !== STATES.PLAYING) return;

      const col = this.obstacles.checkCollisions(this.player);
      if (col.hitBoostPad) {
        const boostPoints = Math.round(PROGRESSION.boostPadPoints * this.difficulty.scoreMultiplier);
        this.boostPadsUsed += 1;
        this.player.padBoostTimer = 0.9;
        this.player.boost = Math.min(100, this.player.boost + 24);
        this.score += boostPoints;
        this.audio.playBoostPad();
        this.hud.flashReward("score");
        this._spawnPopup(this.player.x, this.player.y - 26, `+${boostPoints} BOOST`, COLORS.wallCyan);
        this.lighting.triggerIllumination("boostPad", this.player.x, this.player.y);
        this.particles.emitBurst(this.player.x, this.player.y, COLORS.wallCyan, 16, 80, 260, 3);
      }
      if (col.collectedOrb) {
        this.energyCollected += 1;
        this.comboCount += 1;
        this.comboTimer = PROGRESSION.comboDuration;
        this.comboMultiplier = Math.min(
          PROGRESSION.maxComboMultiplier,
          1 + Math.floor((this.comboCount - 1) / 2)
        );
        const orbPoints = Math.round(
          PROGRESSION.energyBasePoints * this.difficulty.scoreMultiplier * this.comboMultiplier
        );
        this.player.boost = Math.min(100, this.player.boost + 28);
        this.score += orbPoints;
        this.audio.playPickup(false, this.comboMultiplier);
        this.hud.flashReward("score");
        this.shockwaves.push({
          x: col.impactX,
          y: col.impactY,
          color: COLORS.wallCyan,
          life: 0.3,
          maxLife: 0.3,
          maxRadius: 56,
        });
        const label =
          this.comboMultiplier > 1
            ? `+${orbPoints} ENERGY x${this.comboMultiplier}`
            : `+${orbPoints} ENERGY`;
        this._spawnPopup(col.impactX, col.impactY - 12, label, COLORS.amber);
        this.lighting.triggerIllumination("orb", col.impactX, col.impactY);
        this.particles.emitBurst(col.impactX, col.impactY, COLORS.wallCyan, 14, 70, 210, 3);
        this._advanceTimedChallenge(1);
      }
      if (col.collectedSuperOrb) {
        this.energyCollected += 2;
        this.comboCount += 2;
        this.comboTimer = PROGRESSION.comboDuration;
        this.comboMultiplier = Math.min(
          PROGRESSION.maxComboMultiplier,
          1 + Math.floor((this.comboCount - 1) / 2)
        );
        const superPoints = Math.round(
          PROGRESSION.superEnergyPoints * this.difficulty.scoreMultiplier * this.comboMultiplier
        );
        this.player.boost = Math.min(100, this.player.boost + 42);
        this.score += superPoints;
        this.audio.playPickup(false, this.comboMultiplier + 1);
        this.hud.flashReward("score");
        this.shockwaves.push({
          x: col.impactX,
          y: col.impactY,
          color: COLORS.amber,
          life: 0.36,
          maxLife: 0.36,
          maxRadius: 78,
        });
        this.shockwaves.push({
          x: col.impactX,
          y: col.impactY,
          color: "#ffffff",
          life: 0.22,
          maxLife: 0.22,
          maxRadius: 44,
        });
        this._spawnPopup(
          col.impactX,
          col.impactY - 14,
          `+${superPoints} SUPER CORE x${this.comboMultiplier}`,
          COLORS.amber
        );
        this.lighting.triggerIllumination("superOrb", col.impactX, col.impactY);
        this.particles.emitBurst(col.impactX, col.impactY, COLORS.amber, 22, 85, 250, 3.4);
        this._advanceTimedChallenge(2);
      }
      if (col.collectedPrismOrb) {
        this.energyCollected += 2;
        this.comboCount += 2;
        this.comboTimer = PROGRESSION.comboDuration;
        this.comboMultiplier = Math.min(
          PROGRESSION.maxComboMultiplier,
          1 + Math.floor((this.comboCount - 1) / 2)
        );
        const prismPoints = Math.round(
          PROGRESSION.prismEnergyPoints * this.difficulty.scoreMultiplier * this.comboMultiplier
        );
        this.player.boost = Math.min(100, this.player.boost + 35);
        const restored = this.player.addShield();
        this.score += prismPoints;
        this.audio.playPrismPickup(this.comboMultiplier);
        this.hud.flashReward("score");
        this.shockwaves.push({
          x: col.impactX,
          y: col.impactY,
          color: COLORS.wallAuroraIce,
          life: 0.38,
          maxLife: 0.38,
          maxRadius: 84,
        });
        this.shockwaves.push({
          x: col.impactX,
          y: col.impactY,
          color: COLORS.wallAuroraRose,
          life: 0.25,
          maxLife: 0.25,
          maxRadius: 50,
        });
        this._spawnPopup(
          col.impactX,
          col.impactY - 14,
          restored ? `+${prismPoints} PRISM +SHIELD` : `+${prismPoints} PRISM x${this.comboMultiplier}`,
          COLORS.wallAuroraRose
        );
        this.lighting.triggerIllumination("prismOrb", col.impactX, col.impactY);
        this.particles.emitBurst(col.impactX, col.impactY, COLORS.wallAuroraRose, 24, 90, 260, 3.5);
        this._advanceTimedChallenge(2);
      }
      if (col.nearMisses > 0) {
        this.nearMissCount += col.nearMisses;
        const missPoints = Math.round(
          PROGRESSION.nearMissPoints * col.nearMisses * this.difficulty.scoreMultiplier
        );
        this.score += missPoints;
        this.audio.playNearMiss();
        this.particles.emitBurst(this.player.x, this.player.y, "#e879f9", 7, 50, 140, 2.2);
        this._spawnPopup(this.player.x, this.player.y - 32, `+${missPoints} CLOSE CALL`, "#e879f9", 0.75);
      }
      if (col.collectedShield) {
        const shieldPoints = Math.round(
          PROGRESSION.shieldBasePoints * this.difficulty.scoreMultiplier
        );
        const restored = this.player.addShield();
        this.score += shieldPoints;
        this.audio.playPickup(true);
        this.hud.flashReward("score");
        this.shockwaves.push({
          x: col.impactX,
          y: col.impactY,
          color: COLORS.wallMagenta,
          life: 0.34,
          maxLife: 0.34,
          maxRadius: 68,
        });
        this._spawnPopup(
          col.impactX,
          col.impactY - 12,
          restored ? `+${shieldPoints} HEALTH` : `+${shieldPoints} OVERCHARGE`,
          COLORS.wallMagenta
        );
        this.lighting.triggerIllumination("shield", col.impactX, col.impactY);
        this.particles.emitBurst(col.impactX, col.impactY, COLORS.wallMagenta, 18, 80, 240, 3.2);
      }
      if (col.hitHazard) {
        this.comboCount = 0;
        this.comboTimer = 0;
        this.comboMultiplier = 1;
        const hazardColors = {
          barrier: COLORS.danger,
          movingBarrier: "#ff7847",
          electricGate: "#e879f9",
          pulseMine: COLORS.wallMagenta,
          glowingSpire: COLORS.wallEmerald,
          tunnelBlock: "#ff6b35",
          movingHazard: COLORS.amber,
        };
        const sparkColor = hazardColors[col.hazardKind] || COLORS.danger;
        this._handleDamage(col.impactX, col.impactY, sparkColor);
      }

      if (this.state !== STATES.PLAYING) return;

      if (this.difficulty.levelTheme === "hyper") {
        const nextLevel =
          (this.difficulty.startingLevel || 3) +
          Math.floor(this.distance / PROGRESSION.levelDistanceStep);
        if (nextLevel > this.level && this.distance < this.difficulty.targetDistance) {
          this.level = nextLevel;
          const lvlBonus = Math.round(PROGRESSION.levelClearBonus * this.difficulty.scoreMultiplier);
          this.score += lvlBonus;
          this.audio.playLevelUp();
          this.hud.flashReward("level");
          this._spawnPopup(
            this.logicalWidth * 0.5,
            this.logicalHeight * 0.34,
            `LEVEL ${this.level} // +${lvlBonus}`,
            COLORS.wallCyan,
            1.35
          );
        }
      }

      if (this.distance >= this.difficulty.targetDistance) {
        this._handleVictory();
        return;
      }

      this._syncHud();
    }

    _handleVictory() {
      this.distance = this.difficulty.targetDistance;

      const energyMet = this.energyCollected >= this.difficulty.objectiveEnergy;
      const cleanRun = this.player.shields === this.player.maxShields;
      const parMet =
        Boolean(this.difficulty.parTimeSeconds) &&
        this.elapsed <= this.difficulty.parTimeSeconds;
      const nearMissMet =
        Boolean(this.difficulty.objectiveNearMisses) &&
        this.nearMissCount >= this.difficulty.objectiveNearMisses;
      const padsMet =
        Boolean(this.difficulty.objectivePads) &&
        this.boostPadsUsed >= this.difficulty.objectivePads;
      const energyBonus = energyMet
        ? Math.round(PROGRESSION.objectiveEnergyBonus * this.difficulty.scoreMultiplier)
        : 0;
      const cleanBonus = cleanRun
        ? Math.round(PROGRESSION.cleanRunBonus * this.difficulty.scoreMultiplier)
        : 0;
      const speedRunBonus = parMet
        ? Math.round(PROGRESSION.speedRunBonus * this.difficulty.scoreMultiplier)
        : 0;
      const precisionBonus = nearMissMet
        ? Math.round(PROGRESSION.precisionBonus * this.difficulty.scoreMultiplier)
        : 0;
      const boostMasterBonus = padsMet
        ? Math.round(PROGRESSION.boostMasterBonus * this.difficulty.scoreMultiplier)
        : 0;

      this.score +=
        500 * this.difficulty.scoreMultiplier +
        this.player.shields * 150 +
        energyBonus +
        cleanBonus +
        speedRunBonus +
        precisionBonus +
        boostMasterBonus;

      this._syncHud();

      let objectiveSummary = `ENERGY: ${this.energyCollected}/${this.difficulty.objectiveEnergy} ${energyMet ? "✓" : ""} • ${cleanRun ? "CLEAN RUN ✓" : "HULL INTACT ✓"}`;
      if (this.difficulty.objectiveNearMisses) {
        objectiveSummary += ` • CLOSE CALLS ${Math.min(this.nearMissCount, this.difficulty.objectiveNearMisses)}/${this.difficulty.objectiveNearMisses} ${nearMissMet ? "✓" : ""}`;
      }
      if (this.difficulty.objectivePads) {
        objectiveSummary += ` • PADS ${Math.min(this.boostPadsUsed, this.difficulty.objectivePads)}/${this.difficulty.objectivePads} ${padsMet ? "✓" : ""}`;
      }
      if (this.difficulty.parTimeSeconds) {
        objectiveSummary += ` • PAR ${this.difficulty.parTimeSeconds}s ${parMet ? "✓" : ""}`;
      }

      const secondaryMet =
        (!this.difficulty.objectiveNearMisses || nearMissMet) &&
        (!this.difficulty.objectivePads || padsMet) &&
        (!this.difficulty.parTimeSeconds || parMet);
      const rankLabel =
        energyMet && secondaryMet && cleanRun
          ? "RANK S"
          : energyMet && (secondaryMet || this.player.shields >= 2)
            ? "RANK A"
            : "RANK B";

      const isFinalVictory = Boolean(this.difficulty.isFinalLevel);
      const nextKey = this.difficulty.nextKey;
      const unlockTarget = nextKey || this.difficulty.bonusKey;
      const unlockedNew = unlockTarget ? this.hud.unlockLevel(unlockTarget) : false;
      this.hud.recordLevelClear(this.difficultyKey, this.score, rankLabel);
      this.hud.refreshLevelSelector(this.difficultyKey);
      this.input.clearAll();

      const nextLabel = nextKey && DIFFICULTIES[nextKey]
        ? DIFFICULTIES[nextKey].label
        : this.difficulty.bonusKey && DIFFICULTIES[this.difficulty.bonusKey]
          ? `BONUS: ${DIFFICULTIES[this.difficulty.bonusKey].label} MODE`
          : null;
      if (unlockedNew && unlockTarget && DIFFICULTIES[unlockTarget]) {
        objectiveSummary += ` • ${DIFFICULTIES[unlockTarget].label} UNLOCKED ✓`;
      }
      const levelTitle = isFinalVictory
        ? "FINAL VICTORY"
        : this.difficulty.label === "LEVEL 1" ||
            this.difficulty.label === "LEVEL 2" ||
            this.difficulty.label === "LEVEL 3" ||
            this.difficulty.label === "LEVEL 4" ||
            this.difficulty.label === "LEVEL 5"
          ? `${this.difficulty.label} CLEARED`
          : "SECTOR CLEARED";
      const tagText = isFinalVictory
        ? "AURORA SANCTUARY CONQUERED"
        : this.difficulty.levelTheme === "level4"
          ? "SOLAR FORGE EXIT REACHED"
          : "CORRIDOR EXIT REACHED";

      const isNewRecord = this.hud.saveBestScore(this.score);
      const victoryPayload = {
        score: this.score,
        elapsed: this.elapsed,
        topSpeedKmh: this.topSpeedKmh,
        isNewRecord,
        levelTitle,
        tagText,
        nextLabel,
        objectiveSummary,
        rankLabel,
        isFinalVictory,
      };

      if (isFinalVictory) {
        this.audio.playFinalVictory();
        this.obstacles.entities.length = 0;
        this.particles.emitFirework(this.player.x, this.player.y - 60);
        this.particles.emitFirework(this.logicalWidth * 0.3, this.logicalHeight * 0.28);
        this.particles.emitFirework(this.logicalWidth * 0.7, this.logicalHeight * 0.28);
        this.shockwaves.push({
          x: this.player.x,
          y: this.player.y,
          color: COLORS.wallAuroraIce,
          life: 0.7,
          maxLife: 0.7,
          maxRadius: 240,
        });
        this._spawnPopup(
          this.logicalWidth * 0.5,
          this.logicalHeight * 0.34,
          "SANCTUARY CLEARED // FINAL VICTORY!",
          COLORS.wallAuroraIce,
          2.0
        );
        this._spawnPopup(
          this.logicalWidth * 0.5,
          this.logicalHeight * 0.44,
          "ALL 5 LEVELS CONQUERED!",
          COLORS.wallAuroraRose,
          2.0
        );
        this._pendingVictoryPayload = victoryPayload;
        this.finalSequenceTimer = 2.1;
        this.fireworkTimer = 0.25;
        this.setState(STATES.FINALE);
      } else {
        this.audio.playVictory();
        this.particles.emitBurst(this.player.x, this.player.y, COLORS.wallCyan, 28, 100, 320, 3.6);
        this.particles.emitBurst(this.player.x, this.player.y, COLORS.amber, 22, 80, 260, 3.2);
        this.state = STATES.VICTORY;
        this.hud.showVictory(victoryPayload);
      }
    }

    _handleDamage(x, y, sparkColor) {
      const damaged = this.player.takeDamage();
      if (!damaged) return;

      // Physical collision response: knockback & brief momentum dip
      const pushDir = this.player.x >= x ? 1 : -1;
      this.player.applyImpactKnockback(pushDir);
      this.currentSpeed = Math.max(
        this.difficulty.baseSpeed * 0.72,
        this.currentSpeed * 0.78
      );

      // Visual feedback: screen shake, vignette flash, expanding shockwave, HUD pulse, sparks
      this.shakeTimer = 0.25;
      this.shakeIntensity = 9;
      this.impactVignetteTimer = 0.28;
      this.shockwaves.push({
        x,
        y,
        color: sparkColor,
        life: 0.34,
        maxLife: 0.34,
        maxRadius: 92,
      });
      this.shockwaves.push({
        x,
        y,
        color: "#ffffff",
        life: 0.2,
        maxLife: 0.2,
        maxRadius: 48,
      });
      this._spawnPopup(
        this.player.x,
        this.player.y - 34,
        this.player.alive ? "SHIELD -1" : "HULL BREACH",
        COLORS.danger,
        0.85
      );
      this.hud.flashDamage();
      this.lighting.triggerIllumination("impact", x, y);
      this.particles.emitBurst(x, y, sparkColor, 26, 95, 320, 3.5);

      if (!this.player.alive) {
        this.audio.playGameOver();
        this.input.clearAll();
        this.state = STATES.GAME_OVER;
        const isNewRecord = this.hud.saveBestScore(this.score);
        this.hud.showGameOver({
          score: this.score,
          distance: this.distance,
          topSpeedKmh: this.topSpeedKmh,
          isNewRecord,
          levelContext: `${this.difficulty.label} // ${(this.difficulty.subtitle || "").toUpperCase()} — ${Math.floor(this.distance)}/${this.difficulty.targetDistance} m`,
        });
      } else {
        this.audio.playHit();
      }
    }

    _spawnPopup(x, y, text, color, duration = 0.95) {
      this.floatingPopups.push({
        x,
        y,
        text,
        color,
        life: duration,
        maxLife: duration,
      });
    }

    _updateTimedChallenges(dt) {
      if (this.difficulty.levelTheme !== "level3") return;

      const tc = this.timedChallenge;
      if (!tc.active) {
        if (tc.stage === 0 && this.distance >= 260) {
          tc.active = true;
          tc.stage = 1;
          tc.timer = 10.5;
          tc.collected = 0;
          tc.goal = 2;
          this.audio.playLevelUp();
          this._spawnPopup(
            this.logicalWidth * 0.5,
            this.logicalHeight * 0.32,
            "TIMED SURGE: COLLECT 2 ENERGY IN 10s!",
            COLORS.wallEmerald,
            1.4
          );
        } else if (tc.stage === 1 && this.distance >= 740) {
          tc.active = true;
          tc.stage = 2;
          tc.timer = 10.5;
          tc.collected = 0;
          tc.goal = 3;
          this.audio.playLevelUp();
          this._spawnPopup(
            this.logicalWidth * 0.5,
            this.logicalHeight * 0.32,
            "TIMED SURGE: COLLECT 3 ENERGY IN 10s!",
            COLORS.wallEmerald,
            1.4
          );
        }
        return;
      }

      tc.timer = Math.max(0, tc.timer - dt);
      if (tc.timer === 0) {
        tc.active = false;
        this._spawnPopup(
          this.logicalWidth * 0.5,
          this.logicalHeight * 0.34,
          "SURGE EXPIRED",
          COLORS.textMuted || "#8ca0c4",
          0.9
        );
      }
    }

    _advanceTimedChallenge(amount) {
      const tc = this.timedChallenge;
      if (!tc.active) return;
      tc.collected += amount;
      if (tc.collected >= tc.goal) {
        tc.active = false;
        const bonus = Math.round(PROGRESSION.timedChallengeBonus * this.difficulty.scoreMultiplier);
        this.score += bonus;
        this.audio.playVictory();
        this.hud.flashReward("level");
        this.lighting.triggerIllumination("superOrb", this.player.x, this.player.y);
        this._spawnPopup(
          this.logicalWidth * 0.5,
          this.logicalHeight * 0.32,
          `TIMED SURGE CLEARED! +${bonus}`,
          COLORS.wallEmerald,
          1.35
        );
      }
    }

    _getContextualTip() {
      if (this.timedChallenge.active) {
        const tc = this.timedChallenge;
        return `⏱ TIMED SURGE: COLLECT ⚡ ${tc.collected}/${tc.goal} (${tc.timer.toFixed(1)}s LEFT)`;
      }
      if (this.lighting.isInBlackoutZone()) {
        return "⚠ LIMITED VISIBILITY ZONE — FOLLOW HEADLIGHT & GLOWING HAZARDS";
      }
      if (this.difficulty.levelTheme === "level4") {
        const zone = this.lighting.getActiveZone();
        if (zone === "EMBER GLOW") {
          return "🔥 EMBER GLOW — THREAD THE FORGE PINCERS & COLLECT PRISM ORBS";
        }
        if (this.distance < 150) {
          return "LEVEL 4: SOLAR FORGE — GRAZE HAZARDS CLOSELY FOR PRECISION BONUS";
        }
        if (this.distance >= 1320) {
          return "APPROACHING LEVEL 4 EXIT GATE — HOLD LINE";
        }
        return "";
      }
      if (this.difficulty.levelTheme === "level5") {
        if (this.distance < 150) {
          return "LEVEL 5: AURORA SANCTUARY — RIDE BOOST PADS & GATHER PRISM ORBS";
        }
        if (this.distance >= 1460) {
          return "APPROACHING AURORA EXIT GATE — ENJOY THE GLIDE";
        }
        if (this.lighting.getActiveZone() === "AURORA FLOW") {
          return "✨ AURORA FLOW — SMOOTH CORRIDOR RESONANCE ENGAGED";
        }
        return "";
      }
      if (this.difficulty.levelTheme === "level3") {
        const zone = this.lighting.getActiveZone();
        if (zone === "PLASMA OVERLOAD") {
          return "⚡ PLASMA OVERLOAD ZONE — BOOST THROUGH CRYO-PLASMA SPIRES";
        }
        if (this.distance < 130) {
          return "LEVEL 3: CRYO-PLASMA CORE — CLEAR WITHIN 42s FOR SPEED-RUN BONUS";
        }
        if (this.distance >= 1140) {
          return "APPROACHING LEVEL 3 EXIT GATE — FULL THRUST";
        }
        return "";
      }
      if (this.difficulty.isIntroLevel) {
        if (this.distance < 85) {
          return "STEER [A/D] OR [←/→] — COLLECT ENERGY ORBS TO ILLUMINATE THE TUNNEL";
        }
        if (this.distance < 210) {
          return "HEADLIGHT REVEALS UPCOMING BLOCKS — SWITCH LANES TO AVOID COLLISION";
        }
        if (this.distance < 360) {
          return "HOLD [SPACE] TO BOOST • RIDE CYAN PADS FOR A SPEED & LIGHT SURGE";
        }
        return "APPROACHING EXIT GATE — MAINTAIN COURSE TO COMPLETE LEVEL 1";
      }
      if (this.difficulty.levelTheme === "level2") {
        if (this.distance < 130) {
          return "LEVEL 2: BLACKOUT SECTOR — WATCH FOR MOVING BARRIERS & PULSE MINES";
        }
        if (this.distance < 320) {
          return "COLLECT GOLD SUPER-CORES FOR 2X ENERGY & WIDE ILLUMINATION";
        }
        if (this.distance >= 810) {
          return "APPROACHING LEVEL 2 EXIT GATE — HOLD STEADY";
        }
        return "";
      }
      if (this.distance < 120) {
        return "HYPER CORRIDOR — DODGE HAZARDS & CHAIN ENERGY COMBOS";
      }
      return "";
    }

    _syncHud() {
      this.hud.updateTelemetry({
        score: this.score,
        level: this.level,
        distance: this.distance,
        targetDistance: this.difficulty.targetDistance,
        speedKmh: this.currentSpeed * 0.72,
        boost: this.player.boost,
        shields: this.player.shields,
        maxShields: this.player.maxShields,
        energyCollected: this.energyCollected,
        comboMultiplier: this.comboMultiplier,
      });
      this.hud.updateObjective({
        distance: this.distance,
        targetDistance: this.difficulty.targetDistance,
        energyCollected: this.energyCollected,
        objectiveEnergy: this.difficulty.objectiveEnergy,
        parTimeSeconds: this.difficulty.parTimeSeconds,
        elapsed: this.elapsed,
        nearMisses: this.nearMissCount,
        objectiveNearMisses: this.difficulty.objectiveNearMisses,
        boostPadsUsed: this.boostPadsUsed,
        objectivePads: this.difficulty.objectivePads,
        tipText: this._getContextualTip(),
      });
    }

    render() {
      const ctx = this.ctx;
      ctx.save();

      // Clear full logical viewport
      ctx.fillStyle = COLORS.voidBg;
      ctx.fillRect(0, 0, this.logicalWidth, this.logicalHeight);

      // Speed-synchronized 2D camera zoom & impact shake transformations
      const speedRatio =
        this.state === STATES.PLAYING || this.state === STATES.TRANSITION || this.state === STATES.FINALE
          ? this.currentSpeed / this.difficulty.baseSpeed
          : this.state === STATES.MENU
            ? 0.8
            : 1;
      const fovZoom = 1 + Math.max(0, speedRatio - 1) * 0.025;
      const anchorX = this.logicalWidth * 0.5;
      const anchorY = this.logicalHeight * 0.78;

      ctx.translate(anchorX, anchorY);
      ctx.scale(fovZoom, fovZoom);
      ctx.translate(-anchorX, -anchorY);

      if (this.shakeTimer > 0) {
        const mag = this.shakeIntensity * (this.shakeTimer / 0.25);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      this.particles.renderBackgroundStreaks(ctx, speedRatio);
      this.tunnel.render(ctx, this.boosting, speedRatio);

      if (this.state !== STATES.MENU) {
        const remainingMeters = this.difficulty.targetDistance - this.distance;
        if (remainingMeters <= 60) {
          this.tunnel.renderFinishGate(ctx, remainingMeters, this.player.y);
        }
        this.obstacles.render(ctx, this.lighting, this.player);
        this.player.render(ctx, this.boosting);
      }

      this.particles.render(ctx);

      this.lighting.render(ctx, {
        tunnel: this.tunnel,
        obstacles: this.obstacles,
        player: this.player,
        isMenu: this.state === STATES.MENU,
      });

      if (this.state !== STATES.MENU) {
        this.obstacles.renderEmissiveHints(ctx, this.lighting, this.player);
      }

      // Floating reward & level-up callouts (rendered above lighting for crisp readability)
      for (const pop of this.floatingPopups) {
        const alpha = Math.max(0, Math.min(1, pop.life / (pop.maxLife * 0.55)));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = "800 14px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(3, 6, 15, 0.92)";
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.shadowColor = pop.color;
        ctx.shadowBlur = 10;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      // Impact shockwaves & red screen vignette feedback
      for (const sw of this.shockwaves) {
        const progress = 1 - sw.life / sw.maxLife;
        const radius = 12 + sw.maxRadius * progress;
        ctx.save();
        ctx.globalAlpha = (1 - progress) * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3.2 * (1 - progress * 0.6);
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (this.impactVignetteTimer > 0) {
        const alpha = (this.impactVignetteTimer / 0.28) * 0.26;
        const vig = ctx.createRadialGradient(
          this.logicalWidth * 0.5,
          this.logicalHeight * 0.5,
          this.logicalHeight * 0.25,
          this.logicalWidth * 0.5,
          this.logicalHeight * 0.5,
          this.logicalWidth * 0.65
        );
        vig.addColorStop(0, "rgba(255, 59, 92, 0)");
        vig.addColorStop(1, `rgba(255, 59, 92, ${alpha.toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, this.logicalWidth, this.logicalHeight);
      }

      ctx.restore();
    }
  }

  TG.Game = Game;
})(window.TunnelGame);
