/**
 * Manages 2D obstacle sprites (barriers, electric gates, tunnel blocks, moving hazards)
 * plus boost pads and pickups. Uses distance-balanced obstacle patterns and
 * lane-locked positioning so obstacles track smoothly through winding tunnel curves.
 */
(function (TG) {
  const { COLORS, OBSTACLES, TUNNEL } = TG.CONFIG;

  class ObstacleManager {
    constructor(tunnel, height) {
      this.tunnel = tunnel;
      this.height = height;
      this.entities = [];
      this.difficulty = TG.CONFIG.DIFFICULTIES.overdrive;
      this.scrollSincePattern = 0;
      this.requiredPatternGap = 240;
      this.lastPatternIndex = -1;
      this.waveCount = 0;
      this.passedCount = 0;
    }

    reset(difficulty) {
      this.difficulty = difficulty;
      this.entities.length = 0;
      this.scrollSincePattern = 0;
      this.requiredPatternGap = difficulty.isIntroLevel
        ? 110
        : difficulty.levelTheme === "level4" || difficulty.levelTheme === "level5"
          ? 280
          : difficulty.levelTheme === "level2" || difficulty.levelTheme === "level3"
            ? 260
            : 220;
      this.lastPatternIndex = -1;
      this.waveCount = 0;
      this.passedCount = 0;
    }

    update(dt, scrollSpeed, elapsedSeconds, remainingMeters = Infinity) {
      const dy = scrollSpeed * dt;
      this.scrollSincePattern += dy;

      // Keep the final sector exit runway clear (slightly wider margin for Levels 4 & 5)
      const clearRunwayMeters =
        this.difficulty.levelTheme === "level5"
          ? 75
          : this.difficulty.levelTheme === "level4"
            ? 65
            : 55;
      if (this.scrollSincePattern >= this.requiredPatternGap && remainingMeters > clearRunwayMeters) {
        this.scrollSincePattern = 0;
        const extraDepth = this._spawnNextPattern(remainingMeters);
        this.requiredPatternGap =
          this._computePatternGap(elapsedSeconds, scrollSpeed) + extraDepth;
      }

      for (let i = this.entities.length - 1; i >= 0; i--) {
        const e = this.entities[i];
        e.y += dy;
        e.age += dt;

        this._updateEntityPosition(e);

        const halfH = (e.height || (e.radius || 16) * 2) * 0.5;
        if (e.y - halfH > this.height + OBSTACLES.removalMarginPx) {
          this.entities.splice(i, 1);
          this.passedCount += 1;
        }
      }
    }

    _computePatternGap(elapsedSeconds, scrollSpeed = 420) {
      const difficultyScale = this.difficulty.spawnInterval / 0.88;
      const rampReduction = Math.min(95, elapsedSeconds * 1.35);
      const baseGap = OBSTACLES.basePatternGapPx * difficultyScale - rampReduction;
      const reactionFloor =
        this.difficulty.levelTheme === "level3"
          ? Math.max(265, scrollSpeed * 0.45)
          : this.difficulty.levelTheme === "level4"
            ? Math.max(305, scrollSpeed * 0.56)
            : OBSTACLES.minPatternGapPx;
      const minGap = this.difficulty.isIntroLevel
        ? 265
        : this.difficulty.levelTheme === "level5"
          ? Math.max(320, scrollSpeed * 0.60)
          : this.difficulty.levelTheme === "level2"
            ? 235
            : reactionFloor;
      const clamped = Math.max(minGap, baseGap);
      return clamped * (0.9 + Math.random() * 0.22);
    }

    _pushTrail(e) {
      if (!e.trail) e.trail = [];
      e.trail.unshift({ x: e.x, y: e.y });
      if (e.trail.length > 4) e.trail.pop();
    }

    _updateEntityPosition(e) {
      const bounds = this.tunnel.getBoundsAtY(e.y);

      if (e.kind === "movingHazard") {
        this._pushTrail(e);
        const margin = e.radius + 14;
        const span = Math.max(12, bounds.halfWidth - margin);
        e.x = bounds.centerX + Math.sin(e.age * e.freq + e.phase) * span;
        return;
      }

      if (e.kind === "movingBarrier") {
        this._pushTrail(e);
        const halfW = e.width * 0.5;
        const span = Math.max(10, bounds.halfWidth - halfW - 14);
        e.railLeft = bounds.centerX - span - halfW;
        e.railRight = bounds.centerX + span + halfW;
        e.x = bounds.centerX + Math.sin(e.age * e.freq + e.phase) * span;
        e.slideDir = Math.cos(e.age * e.freq + e.phase) >= 0 ? 1 : -1;
        return;
      }

      if (e.kind === "pulseMine") {
        e.pulse = Math.sin(e.age * 5.2) * 3;
      }

      if (e.kind === "electricGate") {
        // Keep gate anchored inside one side of the corridor, guaranteeing an open lane
        const maxGateWidth = bounds.halfWidth * 1.12;
        e.width = Math.min(e.baseWidth, maxGateWidth);
        const halfW = e.width * 0.5;
        const pad = 10;
        e.x =
          e.anchorSide < 0
            ? bounds.left + pad + halfW
            : bounds.right - pad - halfW;
        return;
      }

      if (typeof e.laneIndex === "number") {
        const lanes = this.tunnel.getLaneCentersAtY(e.y, TUNNEL.laneCount);
        e.x = lanes[e.laneIndex] ?? bounds.centerX;
      } else if (typeof e.offsetRatio === "number") {
        const halfW = (e.width || (e.radius || 14) * 2) * 0.5;
        const safeSpan = Math.max(8, bounds.halfWidth - halfW - 12);
        e.x = bounds.centerX + e.offsetRatio * safeSpan;
      }

      if (e.kind === "orb" || e.kind === "superOrb" || e.kind === "prismOrb" || e.kind === "shield") {
        e.pulse = Math.sin(e.age * 6) * 2.5;
      }
    }

    _spawnNextPattern(remainingMeters = Infinity) {
      const baseY = -44;
      const currentWave = this.waveCount;
      this.waveCount += 1;

      if (this.difficulty.isIntroLevel) {
        return this._spawnIntroPattern(baseY, currentWave);
      }

      if (this.difficulty.levelTheme === "level2") {
        return this._spawnLevel2Pattern(baseY, currentWave);
      }

      if (this.difficulty.levelTheme === "level3") {
        return this._spawnLevel3Pattern(baseY, currentWave);
      }

      if (this.difficulty.levelTheme === "level4") {
        return this._spawnLevel4Pattern(baseY, currentWave, remainingMeters);
      }

      if (this.difficulty.levelTheme === "level5") {
        return this._spawnLevel5Pattern(baseY, currentWave, remainingMeters);
      }

      const patternCount = 6;
      let idx = Math.floor(Math.random() * patternCount);
      if (idx === this.lastPatternIndex) {
        idx = (idx + 1 + Math.floor(Math.random() * (patternCount - 1))) % patternCount;
      }
      this.lastPatternIndex = idx;

      switch (idx) {
        case 0:
          return this._patternSingleBlockWithReward(baseY);
        case 1:
          return this._patternSlalomBarriers(baseY);
        case 2:
          return this._patternElectricGateCorridor(baseY);
        case 3:
          return this._patternDoubleBlocksGate(baseY);
        case 4:
          return this._patternMovingSweep(baseY);
        case 5:
        default:
          return this._patternChicaneMix(baseY);
      }
    }

    _spawnIntroPattern(y, wave) {
      // Curated Level 1 onboarding progression:
      // 0: Safe energy collectible trail -> 1: Single center block -> 2: Wide-gap barrier
      // -> 3: Boost pad + gentle dodge -> 4+: Easy basic obstacle & energy rotation
      if (wave === 0) {
        this._addPickup(y, 1, false);
        this._addPickup(y - 115, 0, false);
        this._addPickup(y - 230, 2, false);
        return 240;
      }
      if (wave === 1) {
        this._addTunnelBlock(y, 1);
        this._addPickup(y, 0, false);
        this._addPickup(y, 2, false);
        return 40;
      }
      if (wave === 2) {
        this._addBarrier(y, -0.55);
        this._addPickup(y - 15, 2, false);
        return 30;
      }
      if (wave === 3) {
        this._addBoostPad(y, 1);
        this._addTunnelBlock(y - 180, 0);
        this._addPickup(y - 180, 2, false);
        return 190;
      }

      const introPool = [
        () => this._patternIntroArcOrbs(y),
        () => this._patternSingleBlockWithReward(y),
        () => this._patternIntroGentleGate(y),
        () => this._patternSlalomBarriers(y),
        () => this._patternIntroSlowPatrol(y),
        () => this._patternDoubleBlocksGate(y),
      ];
      return introPool[(wave - 4) % introPool.length]();
    }

    _spawnLevel2Pattern(y, wave) {
      // Challenging Level 2 patterns introducing moving barriers, pulse mines,
      // super-energy clusters, and blackout gauntlets
      if (wave === 0) {
        return this._patternZigZagEnergyRibbon(y);
      }

      const pool = [
        () => this._patternMovingBarrierSlalom(y),
        () => this._patternCrossfireMines(y),
        () => this._patternElectricGateAndMoving(y),
        () => this._patternZigZagEnergyRibbon(y),
        () => this._patternBlackoutGauntlet(y),
      ];
      let idx = Math.floor(Math.random() * pool.length);
      if (idx === this.lastPatternIndex) {
        idx = (idx + 1) % pool.length;
      }
      this.lastPatternIndex = idx;
      return pool[idx]();
    }

    _patternMovingBarrierSlalom(y) {
      const stagger = 185;
      this._addMovingBarrier(y, 1.5, 0);
      this._addMovingBarrier(y - stagger, 1.5, Math.PI);
      this._addPickup(y - stagger * 0.5, 1, false);
      return stagger + 25;
    }

    _patternCrossfireMines(y) {
      this._addPulseMine(y, -0.68);
      this._addPulseMine(y, 0.68);
      this._addSuperOrb(y - 10, 1);
      this._addBoostPad(y - 140, Math.random() < 0.5 ? 0 : 2);
      return 150;
    }

    _patternZigZagEnergyRibbon(y) {
      const leftBlock = Math.random() < 0.5;
      this._addTunnelBlock(y - 75, leftBlock ? 0 : 2);
      this._addTunnelBlock(y - 210, leftBlock ? 2 : 0);

      this._addPickup(y, 1, false);
      this._addPickup(y - 75, leftBlock ? 2 : 0, false);
      this._addPickup(y - 145, 1, false);
      this._addSuperOrb(y - 210, leftBlock ? 0 : 2);
      return 225;
    }

    _patternElectricGateAndMoving(y) {
      const anchorSide = Math.random() < 0.5 ? -1 : 1;
      const openLane = anchorSide < 0 ? 2 : 0;
      const stagger = 185;

      this._addElectricGate(y, anchorSide);
      this._addPickup(y - 10, openLane, Math.random() < 0.25);
      this._addMovingBarrier(y - stagger, 1.65, Math.random() * Math.PI);
      return stagger + 30;
    }

    _patternBlackoutGauntlet(y) {
      const openLane = Math.floor(Math.random() * TUNNEL.laneCount);
      for (let lane = 0; lane < TUNNEL.laneCount; lane++) {
        if (lane !== openLane) {
          this._addTunnelBlock(y, lane);
        }
      }
      this._addSuperOrb(y - 20, openLane);
      this._addMovingHazard(y - 165);
      return 185;
    }

    _spawnLevel3Pattern(y, wave) {
      if (wave === 0) {
        return this._patternSpireSlalom(y);
      }

      const pool = [
        () => this._patternSpireSlalom(y),
        () => this._patternMineAndBarrierCombo(y),
        () => this._patternDualGateWeave(y),
        () => this._patternPlasmaCorridor(y),
        () => this._patternMovingCrossweave(y),
      ];
      let idx = Math.floor(Math.random() * pool.length);
      if (idx === this.lastPatternIndex) {
        idx = (idx + 1) % pool.length;
      }
      this.lastPatternIndex = idx;
      return pool[idx]();
    }

    _patternSpireSlalom(y) {
      const stagger = 205;
      const leftFirst = Math.random() < 0.5;
      this._addGlowingSpire(y, leftFirst ? 0 : 2);
      this._addPickup(y - 10, 1, false);
      this._addGlowingSpire(y - stagger, leftFirst ? 2 : 0);
      this._addPickup(y - stagger, leftFirst ? 0 : 2, false);
      return stagger + 35;
    }

    _patternMineAndBarrierCombo(y) {
      const stagger = 225;
      this._addPulseMine(y, -0.68);
      this._addPulseMine(y, 0.68);
      this._addSuperOrb(y - 15, 1);
      this._addMovingBarrier(y - stagger, 1.4, Math.random() * Math.PI);
      return stagger + 40;
    }

    _patternDualGateWeave(y) {
      const anchorSide = Math.random() < 0.5 ? -1 : 1;
      const openLane = anchorSide < 0 ? 2 : 0;
      const spireLane = anchorSide < 0 ? 0 : 2;
      const stagger = 225;

      this._addElectricGate(y, anchorSide);
      this._addBoostPad(y - 18, openLane);
      this._addGlowingSpire(y - stagger, spireLane);
      this._addPickup(y - stagger, 1, Math.random() < 0.25);
      return stagger + 45;
    }

    _patternPlasmaCorridor(y) {
      const openLane = 1;
      this._addGlowingSpire(y, 0);
      this._addGlowingSpire(y, 2);
      this._addSuperOrb(y - 15, openLane);
      this._addPickup(y - 155, Math.random() < 0.5 ? 0 : 2, Math.random() < 0.3);
      return 175;
    }

    _patternMovingCrossweave(y) {
      const stagger = 225;
      this._addMovingHazard(y);
      this._addPickup(y - 110, Math.floor(Math.random() * TUNNEL.laneCount), false);
      this._addMovingBarrier(y - stagger, 1.4, Math.random() * Math.PI);
      return stagger + 40;
    }

    _spawnLevel4Pattern(y, wave, remainingMeters = Infinity) {
      if (wave === 0) {
        return this._patternForgePincer(y);
      }
      // Keep the closing approach to Level 4's Solar Gate clean and predictable
      if (remainingMeters < 230) {
        return this._patternMoltenDoubleBlock(y);
      }

      const pool = [
        () => this._patternForgePincer(y),
        () => this._patternThermalSlalom(y),
        () => this._patternReactorGauntlet(y),
        () => this._patternTwinSpireWeave(y),
        () => this._patternSolarCrossfire(y),
        () => this._patternMoltenDoubleBlock(y),
      ];
      let idx = Math.floor(Math.random() * pool.length);
      if (idx === this.lastPatternIndex) {
        idx = (idx + 1) % pool.length;
      }
      this.lastPatternIndex = idx;
      return pool[idx]();
    }

    _patternForgePincer(y) {
      const openLane = Math.random() < 0.5 ? 0 : 2;
      const stagger = 260;
      this._addTunnelBlock(y, 1);
      this._addPrismOrb(y - 10, openLane);
      this._addMovingBarrier(y - stagger, 1.05, 0);
      this._addPickup(y - stagger + 115, 1, false);
      return stagger + 60;
    }

    _patternThermalSlalom(y) {
      const anchorLeft = Math.random() < 0.5;
      const stagger = 255;
      this._addBarrier(y, anchorLeft ? -0.58 : 0.58);
      this._addPickup(y - 14, anchorLeft ? 2 : 0, Math.random() < 0.25);
      this._addElectricGate(y - stagger, anchorLeft ? 1 : -1);
      this._addBoostPad(y - stagger - 15, anchorLeft ? 0 : 2);
      return stagger + 65;
    }

    _patternReactorGauntlet(y) {
      const rewardLeft = Math.random() < 0.5;
      this._addGlowingSpire(y, 1);
      this._addSuperOrb(y - 10, rewardLeft ? 0 : 2);
      this._addPickup(y - 10, rewardLeft ? 2 : 0, false);
      this._addMovingHazard(y - 245, 1.05, 0);
      this._addPickup(y - 345, 1, Math.random() < 0.25);
      return 365;
    }

    _patternTwinSpireWeave(y) {
      const leftSide = Math.random() < 0.5;
      const stagger = 250;
      this._addGlowingSpire(y, leftSide ? 0 : 2);
      this._addPickup(y - 8, 1, false);
      this._addPulseMine(y - stagger, leftSide ? 0.6 : -0.6);
      this._addPrismOrb(y - stagger - 12, 1);
      return stagger + 70;
    }

    _patternSolarCrossfire(y) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const openLane = side < 0 ? 2 : 0;
      const stagger = 255;
      this._addBarrier(y, side * 0.58);
      this._addBoostPad(y - 10, openLane);
      this._addMovingBarrier(y - stagger, 1.0, 0);
      this._addPickup(y - stagger * 0.5, 1, Math.random() < 0.28);
      return stagger + 65;
    }

    _patternMoltenDoubleBlock(y) {
      const firstRight = Math.random() < 0.5;
      const stagger = 245;
      this._addTunnelBlock(y, firstRight ? 2 : 0);
      this._addPickup(y, firstRight ? 0 : 2, false);
      this._addTunnelBlock(y - stagger, firstRight ? 0 : 2);
      this._addPrismOrb(y - stagger, firstRight ? 2 : 0);
      return stagger + 70;
    }

    _spawnLevel5Pattern(y, wave, remainingMeters = Infinity) {
      if (wave === 0) {
        return this._patternSanctuaryBoostLane(y);
      }
      // Smooth, achievable final stretch approaching the Final Sanctuary Gate
      if (remainingMeters < 260) {
        return wave % 2 === 0
          ? this._patternSanctuaryBoostLane(y)
          : this._patternAuroraRibbon(y);
      }

      const pool = [
        () => this._patternAuroraRibbon(y),
        () => this._patternSanctuaryBoostLane(y),
        () => this._patternGentleHorizonSlalom(y),
        () => this._patternTwinOrbsAndMine(y),
        () => this._patternSanctuaryChorus(y),
      ];
      let idx = Math.floor(Math.random() * pool.length);
      if (idx === this.lastPatternIndex) {
        idx = (idx + 1) % pool.length;
      }
      this.lastPatternIndex = idx;
      return pool[idx]();
    }

    _patternAuroraRibbon(y) {
      const leftBlock = Math.random() < 0.5;
      this._addTunnelBlock(y - 60, leftBlock ? 0 : 2);
      this._addPickup(y, 1, false);
      this._addPickup(y - 60, leftBlock ? 2 : 0, false);
      this._addPrismOrb(y - 165, 1);
      this._addTunnelBlock(y - 280, leftBlock ? 2 : 0);
      this._addPickup(y - 280, leftBlock ? 0 : 2, false);
      return 305;
    }

    _patternSanctuaryBoostLane(y) {
      const anchorSide = Math.random() < 0.5 ? -1 : 1;
      const openLane = anchorSide < 0 ? 2 : 0;
      const bounds = this.tunnel.getBoundsAtY(y);
      const gentleWidth = Math.max(84, bounds.halfWidth * 0.86);

      this._addBarrier(y, anchorSide * 0.6, gentleWidth);
      this._addBoostPad(y - 12, openLane);
      this._addPickup(y - 125, openLane, false);
      this._addSuperOrb(y - 240, 1);
      return 260;
    }

    _patternGentleHorizonSlalom(y) {
      const stagger = 260;
      const leftFirst = Math.random() < 0.5;
      this._addGlowingSpire(y, leftFirst ? 0 : 2);
      this._addPickup(y - 10, 1, false);
      this._addGlowingSpire(y - stagger, leftFirst ? 2 : 0);
      this._addBoostPad(y - stagger - 15, leftFirst ? 0 : 2);
      return stagger + 65;
    }

    _patternTwinOrbsAndMine(y) {
      const stagger = 255;
      this._addPulseMine(y, 0);
      this._addPickup(y - 8, 0, false);
      this._addPickup(y - 8, 2, Math.random() < 0.3);
      this._addMovingBarrier(y - stagger, 0.95, 0);
      this._addPrismOrb(y - stagger - 115, 1);
      return stagger + 135;
    }

    _patternSanctuaryChorus(y) {
      this._addMovingHazard(y, 0.95, 0);
      this._addBoostPad(y - 135, 1);
      this._addPickup(y - 235, 0, false);
      this._addPickup(y - 235, 2, false);
      this._addPrismOrb(y - 235, 1);
      return 265;
    }

    _patternIntroArcOrbs(y) {
      const goRight = Math.random() < 0.5;
      const blockLane = goRight ? 0 : 2;
      this._addTunnelBlock(y - 90, blockLane);
      this._addPickup(y, 1, false);
      this._addPickup(y - 90, goRight ? 2 : 0, false);
      this._addPickup(y - 180, 1, false);
      return 185;
    }

    _patternIntroGentleGate(y) {
      const anchorSide = Math.random() < 0.5 ? -1 : 1;
      const openLane = anchorSide < 0 ? 2 : 0;
      const bounds = this.tunnel.getBoundsAtY(y);
      const gentleWidth = Math.max(82, bounds.halfWidth * 0.82);

      const entity = {
        kind: "electricGate",
        x: bounds.centerX,
        y,
        baseWidth: gentleWidth,
        width: gentleWidth,
        height: 24,
        anchorSide,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);

      this._addBoostPad(y - 16, openLane);
      return 40;
    }

    _patternIntroSlowPatrol(y) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const entity = {
        kind: "movingHazard",
        x: bounds.centerX,
        y,
        radius: 15,
        freq: 1.35,
        phase: Math.random() * Math.PI * 2,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
      this._addPickup(y - 125, 1, Math.random() < 0.3);
      return 135;
    }

    _patternSingleBlockWithReward(y) {
      const blockLane = Math.floor(Math.random() * TUNNEL.laneCount);
      const rewardLane = (blockLane + 1 + Math.floor(Math.random() * 2)) % TUNNEL.laneCount;

      this._addTunnelBlock(y, blockLane);
      if (Math.random() < 0.7) {
        this._addPickup(y - 10, rewardLane, Math.random() < 0.2);
      }
      return 0;
    }

    _patternSlalomBarriers(y) {
      const startLeft = Math.random() < 0.5;
      const stagger = 155;

      this._addBarrier(y, startLeft ? -0.55 : 0.55);
      this._addBarrier(y - stagger, startLeft ? 0.55 : -0.55);

      if (Math.random() < 0.55) {
        this._addPickup(y - stagger * 0.5, 1, false);
      }
      return stagger;
    }

    _patternElectricGateCorridor(y) {
      const anchorSide = Math.random() < 0.5 ? -1 : 1;
      const openLane = anchorSide < 0 ? 2 : 0;

      this._addElectricGate(y, anchorSide);
      if (Math.random() < 0.65) {
        this._addBoostPad(y - 24, openLane);
      } else {
        this._addPickup(y, openLane, Math.random() < 0.28);
      }
      return 30;
    }

    _patternDoubleBlocksGate(y) {
      const openLane = Math.floor(Math.random() * TUNNEL.laneCount);
      for (let lane = 0; lane < TUNNEL.laneCount; lane++) {
        if (lane !== openLane) {
          this._addTunnelBlock(y, lane);
        }
      }
      if (Math.random() < 0.45) {
        this._addPickup(y - 75, openLane, Math.random() < 0.25);
      }
      return 25;
    }

    _patternMovingSweep(y) {
      this._addMovingHazard(y);
      if (Math.random() < 0.6) {
        const lane = Math.floor(Math.random() * TUNNEL.laneCount);
        this._addBoostPad(y - 145, lane);
        return 145;
      }
      return 20;
    }

    _patternChicaneMix(y) {
      const blockLane = Math.random() < 0.5 ? 0 : 2;
      const stagger = 165;
      this._addTunnelBlock(y, blockLane);

      if (Math.random() < 0.5) {
        this._addElectricGate(y - stagger, blockLane === 0 ? 1 : -1);
      } else {
        this._addMovingHazard(y - stagger);
      }
      return stagger;
    }

    _addBarrier(y, offsetRatio, widthOverride = null) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const width =
        typeof widthOverride === "number"
          ? Math.min(bounds.halfWidth * 0.72, widthOverride)
          : Math.min(bounds.halfWidth * 0.72, 74 + Math.random() * 26);
      const entity = {
        kind: "barrier",
        x: bounds.centerX,
        y,
        width,
        height: 20,
        offsetRatio,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addElectricGate(y, anchorSide) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const baseWidth = Math.max(96, bounds.halfWidth * 1.05);
      const entity = {
        kind: "electricGate",
        x: bounds.centerX,
        y,
        baseWidth,
        width: baseWidth,
        height: 26,
        anchorSide,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addTunnelBlock(y, laneIndex) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const size = Math.min(48, Math.max(36, (bounds.halfWidth * 2) / 5.4));
      const entity = {
        kind: "tunnelBlock",
        x: bounds.centerX,
        y,
        width: size,
        height: size,
        laneIndex,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addMovingHazard(y, freqOverride = null, phaseOverride = null) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const entity = {
        kind: "movingHazard",
        x: bounds.centerX,
        y,
        radius: 16,
        freq: typeof freqOverride === "number" ? freqOverride : 2.1 + Math.random() * 1.3,
        phase: typeof phaseOverride === "number" ? phaseOverride : Math.random() * Math.PI * 2,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addMovingBarrier(y, freq = 1.9, phase = 0) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const width = Math.min(bounds.halfWidth * 0.68, 76);
      const entity = {
        kind: "movingBarrier",
        x: bounds.centerX,
        y,
        width,
        height: 22,
        freq,
        phase,
        slideDir: 1,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addPulseMine(y, offsetRatio) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const entity = {
        kind: "pulseMine",
        x: bounds.centerX,
        y,
        radius: 16,
        offsetRatio,
        pulse: 0,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addGlowingSpire(y, laneIndex) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const entity = {
        kind: "glowingSpire",
        x: bounds.centerX,
        y,
        width: 30,
        height: 58,
        laneIndex,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addSuperOrb(y, laneIndex) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const entity = {
        kind: "superOrb",
        x: bounds.centerX,
        y,
        radius: 14,
        laneIndex,
        pulse: 0,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addPrismOrb(y, laneIndex) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const entity = {
        kind: "prismOrb",
        x: bounds.centerX,
        y,
        radius: 15,
        laneIndex,
        pulse: 0,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addBoostPad(y, laneIndex) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const entity = {
        kind: "boostPad",
        x: bounds.centerX,
        y,
        width: 46,
        height: 64,
        laneIndex,
        triggered: false,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _addPickup(y, laneIndex, isShield) {
      const bounds = this.tunnel.getBoundsAtY(y);
      const entity = {
        kind: isShield ? "shield" : "orb",
        x: bounds.centerX,
        y,
        radius: 12,
        laneIndex,
        pulse: 0,
        age: 0,
      };
      this._updateEntityPosition(entity);
      this.entities.push(entity);
    }

    _getEntityHitShape(e) {
      if (e.kind === "barrier" || e.kind === "movingBarrier") {
        return {
          type: "poly",
          poly: TG.Collision.rectToPolygon(e.x, e.y, e.width - 6, e.height - 4),
        };
      }
      if (e.kind === "electricGate") {
        return {
          type: "poly",
          poly: TG.Collision.rectToPolygon(e.x, e.y, e.width - 8, e.height - 6),
        };
      }
      if (e.kind === "tunnelBlock") {
        return {
          type: "poly",
          poly: TG.Collision.octagonToPolygon(e.x, e.y, e.width - 6, e.height - 6, 7),
        };
      }
      if (e.kind === "glowingSpire") {
        return {
          type: "poly",
          poly: [
            { x: e.x, y: e.y - e.height * 0.42 },
            { x: e.x + e.width * 0.38, y: e.y },
            { x: e.x, y: e.y + e.height * 0.42 },
            { x: e.x - e.width * 0.38, y: e.y },
          ],
        };
      }
      if (e.kind === "movingHazard" || e.kind === "pulseMine") {
        return { type: "circle", radius: e.radius - 3 };
      }
      if (e.kind === "boostPad") {
        return {
          type: "poly",
          poly: TG.Collision.rectToPolygon(e.x, e.y, e.width, e.height),
        };
      }
      return { type: "circle", radius: e.radius + 5 };
    }

    checkCollisions(player) {
      const results = {
        hitHazard: false,
        hazardKind: null,
        collectedOrb: false,
        collectedSuperOrb: false,
        collectedPrismOrb: false,
        collectedShield: false,
        hitBoostPad: false,
        nearMisses: 0,
        impactX: player.x,
        impactY: player.y,
      };

      const playerPoly = player.getHitboxPolygon();
      const playerInvuln = player.isInvulnerable();

      for (let i = this.entities.length - 1; i >= 0; i--) {
        const e = this.entities[i];
        if (e.hitRegistered) continue;

        // Vertical broad-phase cull before building polygons or running SAT tests
        const halfH = (e.height || (e.radius || 16) * 2) * 0.5;
        if (e.y + halfH < player.y - 38 || e.y - halfH > player.y + 72) {
          continue;
        }

        const isHazard =
          e.kind === "barrier" ||
          e.kind === "movingBarrier" ||
          e.kind === "electricGate" ||
          e.kind === "tunnelBlock" ||
          e.kind === "glowingSpire" ||
          e.kind === "movingHazard" ||
          e.kind === "pulseMine";

        // Prevent repeated hazard hits during a single impact or invulnerability window
        if (isHazard && (playerInvuln || results.hitHazard)) {
          continue;
        }

        const shape = this._getEntityHitShape(e);
        const hit =
          shape.type === "poly"
            ? TG.Collision.polyIntersectsPoly(playerPoly, shape.poly)
            : TG.Collision.polyIntersectsCircle(playerPoly, e.x, e.y, shape.radius);

        if (!hit) {
          // Award close-call near-miss bonus when grazing past a hazard cleanly
          if (
            isHazard &&
            !e.nearMissAwarded &&
            e.y > player.y + 18 &&
            Math.abs(e.x - player.x) < (e.width ? e.width * 0.5 + 38 : (e.radius || 16) + 38)
          ) {
            e.nearMissAwarded = true;
            results.nearMisses += 1;
          }
          continue;
        }

        e.hitRegistered = true;

        if (isHazard) {
          results.hitHazard = true;
          results.hazardKind = e.kind;
          results.impactX = hit.x;
          results.impactY = hit.y;
          this.entities.splice(i, 1);
        } else if (e.kind === "boostPad") {
          e.triggered = true;
          results.hitBoostPad = true;
        } else if (
          e.kind === "orb" ||
          e.kind === "superOrb" ||
          e.kind === "prismOrb" ||
          e.kind === "shield"
        ) {
          if (e.kind === "shield") results.collectedShield = true;
          else if (e.kind === "prismOrb") results.collectedPrismOrb = true;
          else if (e.kind === "superOrb") results.collectedSuperOrb = true;
          else results.collectedOrb = true;
          results.impactX = e.x;
          results.impactY = e.y;
          this.entities.splice(i, 1);
        }
      }

      return results;
    }

    render(ctx, lighting = null, player = null) {
      for (const e of this.entities) {
        if (e.y < -90 || e.y > this.height + 90) continue;
        const visibility = lighting ? lighting.getEntityVisibility(e, player) : 1;
        if (e.kind === "boostPad") this._drawBoostPad(ctx, e, visibility);
        else if (e.kind === "barrier") this._drawBarrier(ctx, e, visibility);
        else if (e.kind === "movingBarrier") this._drawMovingBarrier(ctx, e, visibility);
        else if (e.kind === "electricGate") this._drawElectricGate(ctx, e, visibility);
        else if (e.kind === "pulseMine") this._drawPulseMine(ctx, e, visibility);
        else if (e.kind === "glowingSpire") this._drawGlowingSpire(ctx, e, visibility);
        else if (e.kind === "tunnelBlock") this._drawTunnelBlock(ctx, e, visibility);
        else if (e.kind === "movingHazard") this._drawMovingHazard(ctx, e, visibility);
        else if (
          e.kind === "orb" ||
          e.kind === "superOrb" ||
          e.kind === "prismOrb" ||
          e.kind === "shield"
        ) {
          this._drawPickup(ctx, e, visibility);
        }
      }
    }

    renderEmissiveHints(ctx, lighting = null, player = null) {
      // Keeps each obstacle & collectible type clearly distinguishable through darkness zones
      ctx.save();
      for (const e of this.entities) {
        if (e.y < -90 || e.y > this.height + 90) continue;
        const visibility = lighting ? lighting.getEntityVisibility(e, player) : 1;
        ctx.globalAlpha = 0.5 + visibility * 0.45;

        if (e.kind === "barrier") {
          ctx.fillStyle = "#ff7894";
          ctx.fillRect(e.x - e.width * 0.32, e.y - 1.5, e.width * 0.64, 3);
        } else if (e.kind === "movingBarrier") {
          ctx.fillStyle = "#ffb800";
          ctx.fillRect(e.x - e.width * 0.36, e.y - 1.8, e.width * 0.72, 3.6);
          ctx.fillStyle = "#ff3b5c";
          ctx.fillRect(e.x - e.width * 0.45, e.y - 4, 5, 8);
          ctx.fillRect(e.x + e.width * 0.45 - 5, e.y - 4, 5, 8);
        } else if (e.kind === "electricGate") {
          const postOffset = e.width * 0.5 - 6;
          ctx.fillStyle = "#e879f9";
          ctx.fillRect(e.x - postOffset - 3, e.y - 6, 6, 12);
          ctx.fillRect(e.x + postOffset - 3, e.y - 6, 6, 12);
          ctx.strokeStyle = "#f5d0fe";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(e.x - postOffset, e.y);
          ctx.lineTo(e.x + postOffset, e.y);
          ctx.stroke();
        } else if (e.kind === "pulseMine") {
          ctx.strokeStyle = COLORS.wallMagenta;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = COLORS.amber;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.kind === "glowingSpire") {
          const theme = this.difficulty?.levelTheme;
          ctx.strokeStyle =
            theme === "level4"
              ? COLORS.wallSolarGold
              : theme === "level5"
                ? COLORS.wallAuroraIce
                : COLORS.wallEmerald;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y - 12);
          ctx.lineTo(e.x + 6, e.y);
          ctx.lineTo(e.x, e.y + 12);
          ctx.lineTo(e.x - 6, e.y);
          ctx.closePath();
          ctx.stroke();
        } else if (e.kind === "tunnelBlock") {
          const half = e.width * 0.24;
          ctx.strokeStyle = "#ff9248";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(e.x - half, e.y - half);
          ctx.lineTo(e.x + half, e.y + half);
          ctx.moveTo(e.x + half, e.y - half);
          ctx.lineTo(e.x - half, e.y + half);
          ctx.stroke();
        } else if (e.kind === "movingHazard") {
          ctx.fillStyle = COLORS.amber;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.kind === "boostPad") {
          ctx.strokeStyle = COLORS.wallCyan;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(e.x - 10, e.y + 4);
          ctx.lineTo(e.x, e.y - 5);
          ctx.lineTo(e.x + 10, e.y + 4);
          ctx.stroke();
        } else if (
          e.kind === "orb" ||
          e.kind === "superOrb" ||
          e.kind === "prismOrb" ||
          e.kind === "shield"
        ) {
          ctx.fillStyle =
            e.kind === "shield"
              ? COLORS.wallMagenta
              : e.kind === "prismOrb"
                ? "#f472b6"
                : e.kind === "superOrb"
                  ? COLORS.amber
                  : "#ffffff";
          ctx.beginPath();
          ctx.arc(
            e.x,
            e.y,
            e.kind === "prismOrb" ? 4.8 : e.kind === "superOrb" ? 4.2 : 3.2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _drawBarrier(ctx, e, visibility = 1) {
      ctx.save();
      const x = e.x - e.width * 0.5;
      const y = e.y - e.height * 0.5;

      ctx.globalAlpha = visibility;
      ctx.shadowColor = COLORS.danger;
      ctx.shadowBlur = 15 * visibility;
      ctx.fillStyle = "rgba(255, 59, 92, 0.26)";
      ctx.strokeStyle = COLORS.danger;
      ctx.lineWidth = 2.2;

      ctx.beginPath();
      ctx.roundRect(x, y, e.width, e.height, 6);
      ctx.fill();
      ctx.stroke();

      // Armored end-caps
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff3b5c";
      ctx.fillRect(x + 2, y + 3, 6, e.height - 6);
      ctx.fillRect(x + e.width - 8, y + 3, 6, e.height - 6);

      // Pulsing laser core strip
      const pulse = 0.7 + 0.3 * Math.sin(e.age * 10);
      ctx.fillStyle = `rgba(255, 175, 195, ${pulse})`;
      ctx.fillRect(x + 11, e.y - 2, e.width - 22, 4);
      ctx.restore();
    }

    _drawMovingBarrier(ctx, e, visibility = 1) {
      ctx.save();
      const x = e.x - e.width * 0.5;
      const y = e.y - e.height * 0.5;

      // Subtle lateral patrol guide rail so player can read the barrier's sweep range
      if (typeof e.railLeft === "number" && typeof e.railRight === "number") {
        ctx.save();
        ctx.globalAlpha = visibility * 0.28;
        ctx.strokeStyle = "#ff7847";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(e.railLeft, e.y);
        ctx.lineTo(e.railRight, e.y);
        ctx.stroke();
        ctx.restore();
      }

      // Motion ghost trail for moving barrier
      if (e.trail && e.trail.length > 0) {
        for (let t = 0; t < e.trail.length; t++) {
          const pt = e.trail[t];
          ctx.save();
          ctx.globalAlpha = visibility * (0.18 - t * 0.04);
          ctx.strokeStyle = "#ff7847";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(pt.x - e.width * 0.5, pt.y - e.height * 0.5, e.width, e.height);
          ctx.restore();
        }
      }

      ctx.globalAlpha = visibility;
      ctx.shadowColor = "#ff6b35";
      ctx.shadowBlur = 16 * visibility;
      ctx.fillStyle = "rgba(255, 90, 54, 0.28)";
      ctx.strokeStyle = "#ff7847";
      ctx.lineWidth = 2.3;

      ctx.beginPath();
      ctx.roundRect(x, y, e.width, e.height, 6);
      ctx.fill();
      ctx.stroke();

      // Side thruster pods indicating lateral motion
      ctx.shadowBlur = 0;
      const podPulse = 0.65 + 0.35 * Math.sin(e.age * 8);
      ctx.fillStyle = `rgba(255, 184, 0, ${podPulse.toFixed(2)})`;
      ctx.fillRect(x - 4, y + 4, 8, e.height - 8);
      ctx.fillRect(x + e.width - 4, y + 4, 8, e.height - 8);

      // Directional motion chevron on the beam
      const dir = e.slideDir || 1;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(e.x - 6 * dir, e.y - 5);
      ctx.lineTo(e.x + 5 * dir, e.y);
      ctx.lineTo(e.x - 6 * dir, e.y + 5);
      ctx.stroke();
      ctx.restore();
    }

    _drawPulseMine(ctx, e, visibility = 1) {
      ctx.save();
      ctx.globalAlpha = visibility;
      ctx.translate(e.x, e.y);

      const pulseR = e.radius + 4 + (e.pulse || 0);
      ctx.strokeStyle = "rgba(255, 42, 133, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      // Expanding beacon ripple for fair visibility in dark sectors
      const waveFrac = (e.age * 1.25) % 1;
      ctx.strokeStyle = `rgba(255, 184, 0, ${((1 - waveFrac) * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 3 + waveFrac * 14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(e.age * 2.4);
      ctx.shadowColor = COLORS.wallMagenta;
      ctx.shadowBlur = 16 * visibility;
      ctx.fillStyle = "rgba(255, 42, 133, 0.25)";
      ctx.strokeStyle = COLORS.wallMagenta;
      ctx.lineWidth = 2.2;

      const spikes = 6;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const angle = (i * Math.PI) / spikes;
        const rad = i % 2 === 0 ? e.radius + 2 : e.radius * 0.58;
        const px = Math.cos(angle) * rad;
        const py = Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = COLORS.amber;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawGlowingSpire(ctx, e, visibility = 1) {
      ctx.save();
      ctx.globalAlpha = visibility;
      ctx.translate(e.x, e.y);

      const hw = e.width * 0.5;
      const hh = e.height * 0.5;
      const pulse = 0.75 + 0.25 * Math.sin(e.age * 7.5);
      const theme = this.difficulty?.levelTheme;
      const spireColor =
        theme === "level4"
          ? COLORS.wallSolarGold
          : theme === "level5"
            ? COLORS.wallAuroraIce
            : COLORS.wallEmerald;
      const spireFill =
        theme === "level4"
          ? "rgba(255, 158, 0, 0.24)"
          : theme === "level5"
            ? "rgba(56, 189, 248, 0.24)"
            : "rgba(0, 255, 170, 0.22)";
      const spireAura =
        theme === "level4"
          ? `rgba(255, 77, 109, ${(0.48 * pulse).toFixed(2)})`
          : theme === "level5"
            ? `rgba(244, 114, 182, ${(0.48 * pulse).toFixed(2)})`
            : `rgba(0, 255, 170, ${(0.45 * pulse).toFixed(2)})`;

      // Radiating spire aura ring
      ctx.strokeStyle = spireAura;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, hw + 5, hh + 3, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Tall diamond crystal spire silhouette
      ctx.shadowColor = spireColor;
      ctx.shadowBlur = 20 * visibility;
      ctx.fillStyle = spireFill;
      ctx.strokeStyle = spireColor;
      ctx.lineWidth = 2.4;

      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner pulsing danger core
      ctx.shadowBlur = 0;
      const coreScale = 0.88 + 0.14 * Math.sin(e.age * 9);
      ctx.fillStyle = "#ff3b5c";
      ctx.beginPath();
      ctx.moveTo(0, -hh * 0.48 * coreScale);
      ctx.lineTo(hw * 0.42 * coreScale, 0);
      ctx.lineTo(0, hh * 0.48 * coreScale);
      ctx.lineTo(-hw * 0.42 * coreScale, 0);
      ctx.closePath();
      ctx.fill();

      // Orbiting plasma sparks around the spire
      for (let m = 0; m < 2; m++) {
        const a = e.age * 3.8 + m * Math.PI;
        const mx = Math.cos(a) * (hw + 4);
        const my = Math.sin(a) * (hh * 0.55);
        ctx.fillStyle = m === 0 ? COLORS.wallEmerald : "#ffffff";
        ctx.beginPath();
        ctx.arc(mx, my, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawElectricGate(ctx, e, visibility = 1) {
      ctx.save();
      const x = e.x - e.width * 0.5;
      const y = e.y - e.height * 0.5;
      const postW = 12;

      ctx.globalAlpha = visibility;
      ctx.shadowColor = "#d946ef";
      ctx.shadowBlur = 18 * visibility;

      // Subtle translucent plasma field
      ctx.fillStyle = "rgba(217, 70, 239, 0.16)";
      ctx.fillRect(x + postW * 0.5, y + 4, e.width - postW, e.height - 8);

      // Dual armored electric pylons
      ctx.fillStyle = "#2b1240";
      ctx.strokeStyle = "#e879f9";
      ctx.lineWidth = 2;
      for (const px of [x, x + e.width - postW]) {
        ctx.beginPath();
        ctx.roundRect(px, y, postW, e.height, 4);
        ctx.fill();
        ctx.stroke();
      }

      // Animated crackling twin lightning arcs between pylons
      const arcStartX = x + postW;
      const arcEndX = x + e.width - postW;
      const segments = 6;
      for (let arc = 0; arc < 2; arc++) {
        ctx.strokeStyle = arc === 0 ? "#ffffff" : "#e879f9";
        ctx.lineWidth = arc === 0 ? 1.6 : 2.6;
        ctx.beginPath();
        ctx.moveTo(arcStartX, e.y);
        for (let s = 1; s < segments; s++) {
          const sx = arcStartX + ((arcEndX - arcStartX) * s) / segments;
          const jitter =
            Math.sin(e.age * 36 + s * 2.4 + arc * 1.9) * (arc === 0 ? 5 : 7);
          ctx.lineTo(sx, e.y + jitter);
        }
        ctx.lineTo(arcEndX, e.y);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawTunnelBlock(ctx, e, visibility = 1) {
      ctx.save();
      const x = e.x - e.width * 0.5;
      const y = e.y - e.height * 0.5;
      const bevel = 7;

      ctx.globalAlpha = visibility;
      ctx.shadowColor = "#ff6b35";
      ctx.shadowBlur = 16 * visibility;
      ctx.fillStyle = "#2a1215";
      ctx.strokeStyle = "#ff6b35";
      ctx.lineWidth = 2.4;

      // Chamfered octagon monolith silhouette
      ctx.beginPath();
      ctx.moveTo(x + bevel, y);
      ctx.lineTo(x + e.width - bevel, y);
      ctx.lineTo(x + e.width, y + bevel);
      ctx.lineTo(x + e.width, y + e.height - bevel);
      ctx.lineTo(x + e.width - bevel, y + e.height);
      ctx.lineTo(x + bevel, y + e.height);
      ctx.lineTo(x, y + e.height - bevel);
      ctx.lineTo(x, y + bevel);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner armored plate & pulsing hazard X-core
      ctx.shadowBlur = 0;
      const pad = 8;
      const corePulse = 0.65 + 0.35 * Math.sin(e.age * 6.5);
      ctx.strokeStyle = `rgba(255, 165, 90, ${corePulse.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + pad, y + pad, e.width - pad * 2, e.height - pad * 2);

      ctx.beginPath();
      ctx.moveTo(x + pad + 3, y + pad + 3);
      ctx.lineTo(x + e.width - pad - 3, y + e.height - pad - 3);
      ctx.moveTo(x + e.width - pad - 3, y + pad + 3);
      ctx.lineTo(x + pad + 3, y + e.height - pad - 3);
      ctx.stroke();

      ctx.restore();
    }

    _drawMovingHazard(ctx, e, visibility = 1) {
      ctx.save();

      // Ghost motion trail showing patrol direction
      if (e.trail && e.trail.length > 0) {
        for (let t = 0; t < e.trail.length; t++) {
          const pt = e.trail[t];
          ctx.save();
          ctx.globalAlpha = visibility * (0.22 - t * 0.045);
          ctx.fillStyle = COLORS.amber;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, e.radius * (0.78 - t * 0.1), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.globalAlpha = visibility;
      ctx.translate(e.x, e.y);

      // Outer rotating threat ring
      ctx.save();
      ctx.rotate(-e.age * 4.2);
      ctx.strokeStyle = "rgba(255, 184, 0, 0.65)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Spinning saw-diamond body
      ctx.rotate(e.age * 4.8);
      ctx.shadowColor = COLORS.amber;
      ctx.shadowBlur = 16 * visibility;
      ctx.fillStyle = "rgba(255, 184, 0, 0.25)";
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 2.4;

      const r = e.radius;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.45, -r * 0.45);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.45, r * 0.45);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.45, r * 0.45);
      ctx.lineTo(-r, 0);
      ctx.lineTo(-r * 0.45, -r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawBoostPad(ctx, e, visibility = 1) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.shadowColor = COLORS.wallCyan;
      ctx.shadowBlur = 12 * visibility;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let row = -1; row <= 1; row++) {
        const cy = row * 16;
        const wave = 0.55 + 0.45 * Math.sin(e.age * 10 + row * 1.3);
        ctx.globalAlpha = (e.triggered ? 0.35 : wave) * visibility;
        ctx.strokeStyle = row === 0 ? "#ffffff" : COLORS.wallCyan;
        ctx.beginPath();
        ctx.moveTo(-14, cy + 7);
        ctx.lineTo(0, cy - 6);
        ctx.lineTo(14, cy + 7);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawPickup(ctx, e, visibility = 1) {
      ctx.save();
      const isShield = e.kind === "shield";
      const isSuper = e.kind === "superOrb";
      const isPrism = e.kind === "prismOrb";
      const prismHue = isPrism ? Math.floor((e.age * 160) % 360) : 0;
      const color = isShield
        ? COLORS.wallMagenta
        : isPrism
          ? `hsl(${prismHue}, 95%, 72%)`
          : isSuper
            ? COLORS.amber
            : COLORS.wallCyan;
      const r = e.radius + (e.pulse || 0) * 0.45;

      ctx.globalAlpha = visibility;
      ctx.translate(e.x, e.y);

      // Orbiting outer energy ring
      ctx.save();
      ctx.rotate(e.age * (isPrism ? 5.6 : isSuper ? 4.8 : 3.2));
      ctx.strokeStyle = color;
      ctx.lineWidth = isPrism ? 2.1 : isSuper ? 1.8 : 1.4;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Core orb halo
      ctx.shadowColor = color;
      ctx.shadowBlur = (isPrism ? 24 : isSuper ? 22 : 18) * visibility;
      ctx.fillStyle = isShield
        ? "rgba(255, 42, 133, 0.28)"
        : isPrism
          ? `hsla(${prismHue}, 95%, 64%, 0.34)`
          : isSuper
            ? "rgba(255, 184, 0, 0.30)"
            : "rgba(0, 240, 255, 0.28)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating inner diamond glint
      ctx.rotate(-e.age * 4.5);
      ctx.fillStyle = "#ffffff";
      const glintR = isPrism ? 7.5 : isSuper ? 6.5 : 5;
      ctx.beginPath();
      ctx.moveTo(0, -glintR);
      ctx.lineTo(glintR, 0);
      ctx.lineTo(0, glintR);
      ctx.lineTo(-glintR, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  TG.ObstacleManager = ObstacleManager;
})(window.TunnelGame);
