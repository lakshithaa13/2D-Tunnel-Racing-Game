/**
 * 2D dynamic lighting system using an offscreen Canvas lightmap.
 * Combines smooth vertical darkness falloff, scrolling dark visibility zones,
 * player headlight cone, entity light sources, temporary illumination pulses,
 * and gradual obstacle reveal while preserving gameplay fairness.
 */
(function (TG) {
  const { COLORS, LIGHTING } = TG.CONFIG;

  class LightingSystem {
    constructor(width, height) {
      this.width = width;
      this.height = height;

      // Offscreen 2D lightmap buffer
      this.lightCanvas = document.createElement("canvas");
      this.lightCanvas.width = width;
      this.lightCanvas.height = height;
      this.lightCtx = this.lightCanvas.getContext("2d");

      // Pre-rendered radial light falloff stamp to avoid per-frame gradient allocations
      this._lightStamp = this._createLightStamp(128);

      this.flashes = [];
      this.shadowZones = [];
      this.isBlackoutSector = false;
      this.isMultiZoneSector = false;
      this.lightingMode = "standard";
      this.activeZone = "STANDARD";
      this.plasmaOverload = 0;
      this.solarEmber = 0;
      this.auroraPhase = 0;
      this.blackoutClock = 0;
      this.blackoutIntensity = 0;
      this.lightingClock = 0;
      this.reset();
    }

    reset(difficulty = null) {
      this.flashes.length = 0;
      this.headlightLength = LIGHTING.headlightRange;
      this.headlightSpread = LIGHTING.headlightSpread;
      this.boostBlend = 0;
      this.ambientLift = 0;
      this.blackoutClock = 0;
      this.blackoutIntensity = 0;
      this.plasmaOverload = 0;
      this.solarEmber = 0;
      this.auroraPhase = 0;
      this.lightingClock = 0;

      const theme = difficulty?.levelTheme || "level1";
      this.lightingMode = theme;
      this.isMultiZoneSector = theme === "level3";
      this.isBlackoutSector = theme === "level2" || theme === "hyper";
      this.activeZone =
        theme === "level3"
          ? "CRYO-BRIGHT"
          : theme === "level4"
            ? "EMBER GLOW"
            : theme === "level5"
              ? "AURORA FLOW"
              : "STANDARD";

      // Level 2, Level 4, and Hyper use stronger scrolling shadow bands; Level 5 stays gentler
      const bandStrength =
        theme === "level2" || theme === "hyper"
          ? 0.34
          : theme === "level4"
            ? 0.28
            : theme === "level5"
              ? 0.14
              : 0.18;
      this.shadowZones = [
        { y: -140, height: theme === "level5" ? 160 : 210, intensity: bandStrength },
        { y: 260, height: theme === "level5" ? 170 : 220, intensity: bandStrength * 0.85 },
      ];
    }

    isInBlackoutZone() {
      return (
        (this.isBlackoutSector && this.blackoutIntensity > 0.35) ||
        (this.isMultiZoneSector && this.activeZone === "SHADOW DRIFT") ||
        (this.lightingMode === "level4" && this.activeZone === "ECLIPSE")
      );
    }

    getActiveZone() {
      return this.activeZone;
    }

    triggerIllumination(type, x, y) {
      if (type === "orb") {
        this.ambientLift = Math.max(this.ambientLift, 0.52);
        this.flashes.push({
          kind: "pulse",
          x,
          y,
          radius: 45,
          maxRadius: 520,
          color: COLORS.wallCyan,
          alpha: 0.72,
          life: LIGHTING.flashDurationOrb,
          maxLife: LIGHTING.flashDurationOrb,
        });
      } else if (type === "boostPad") {
        this.ambientLift = Math.max(this.ambientLift, 0.65);
        this.flashes.push({
          kind: "pulse",
          x,
          y,
          radius: 50,
          maxRadius: 580,
          color: COLORS.amber,
          alpha: 0.78,
          life: LIGHTING.flashDurationBoost,
          maxLife: LIGHTING.flashDurationBoost,
        });
      } else if (type === "superOrb") {
        this.ambientLift = Math.max(this.ambientLift, 0.78);
        this.flashes.push({
          kind: "pulse",
          x,
          y,
          radius: 55,
          maxRadius: 620,
          color: COLORS.amber,
          alpha: 0.86,
          life: 2.1,
          maxLife: 2.1,
        });
      } else if (type === "prismOrb") {
        this.ambientLift = Math.max(this.ambientLift, 0.88);
        this.flashes.push({
          kind: "pulse",
          x,
          y,
          radius: 50,
          maxRadius: 680,
          color: COLORS.wallAuroraIce,
          alpha: 0.9,
          life: 2.0,
          maxLife: 2.0,
        });
        this.flashes.push({
          kind: "pulse",
          x,
          y,
          radius: 30,
          maxRadius: 420,
          color: COLORS.wallAuroraRose,
          alpha: 0.75,
          life: 1.4,
          maxLife: 1.4,
        });
      } else if (type === "shield") {
        this.ambientLift = Math.max(this.ambientLift, 0.45);
        this.flashes.push({
          kind: "pulse",
          x,
          y,
          radius: 40,
          maxRadius: 460,
          color: COLORS.wallMagenta,
          alpha: 0.75,
          life: 1.4,
          maxLife: 1.4,
        });
      } else if (type === "impact") {
        this.flashes.push({
          kind: "burst",
          x,
          y,
          radius: 170,
          maxRadius: 210,
          color: COLORS.danger,
          alpha: 0.9,
          life: LIGHTING.flashDurationImpact,
          maxLife: LIGHTING.flashDurationImpact,
        });
      }
    }

    update(dt, scrollSpeed, boosting) {
      this.lightingClock += dt;

      // Smooth light transitions for boost state and temporary ambient lift
      const targetBoost = boosting ? 1 : 0;
      this.boostBlend += (targetBoost - this.boostBlend) * Math.min(1, dt * 6);

      const targetLength =
        LIGHTING.headlightRange + this.boostBlend * LIGHTING.headlightBoostBonus;
      const targetSpread = LIGHTING.headlightSpread + this.boostBlend * 32;
      this.headlightLength += (targetLength - this.headlightLength) * Math.min(1, dt * 6);
      this.headlightSpread += (targetSpread - this.headlightSpread) * Math.min(1, dt * 6);

      if (this.ambientLift > 0) {
        this.ambientLift = Math.max(0, this.ambientLift - dt * 0.42);
      }

      // Periodic limited-visibility sections in Level 2 & Hyper; 3 distinct zones in Level 3
      if (this.lightingMode === "level4") {
        // Level 4: Solar Thermal Wave alternating between Ember Glow and balanced Eclipse
        this.blackoutClock = (this.blackoutClock + dt) % 10.5;
        const inEclipse = this.blackoutClock >= 5.5 && this.blackoutClock <= 8.7;
        this.activeZone = inEclipse ? "ECLIPSE" : "EMBER GLOW";
        const targetBlackout = inEclipse ? 0.70 : 0;
        const targetSolar = inEclipse ? 0 : 1;
        this.blackoutIntensity += (targetBlackout - this.blackoutIntensity) * Math.min(1, dt * 2.2);
        this.solarEmber += (targetSolar - this.solarEmber) * Math.min(1, dt * 2.2);
        this.plasmaOverload = 0;
      } else if (this.lightingMode === "level5") {
        // Level 5: Gentle scenic Aurora Borealis brightness waves (easy-medium readability)
        this.activeZone = "AURORA FLOW";
        this.auroraPhase += dt * 1.45;
        this.blackoutIntensity = 0;
        this.plasmaOverload = 0;
        this.solarEmber = 0;
      } else if (this.isMultiZoneSector) {
        this.blackoutClock = (this.blackoutClock + dt) % 13.5;
        let targetBlackout = 0;
        let targetOverload = 0;

        if (this.blackoutClock < 4.5) {
          this.activeZone = "CRYO-BRIGHT";
        } else if (this.blackoutClock < 9.0) {
          this.activeZone = "SHADOW DRIFT";
          targetBlackout = 0.88;
        } else {
          this.activeZone = "PLASMA OVERLOAD";
          targetOverload = 1;
        }

        this.blackoutIntensity += (targetBlackout - this.blackoutIntensity) * Math.min(1, dt * 2.4);
        this.plasmaOverload += (targetOverload - this.plasmaOverload) * Math.min(1, dt * 2.4);
      } else if (this.isBlackoutSector) {
        this.blackoutClock = (this.blackoutClock + dt) % 10.5;
        const inWindow = this.blackoutClock >= 4.2 && this.blackoutClock <= 7.8;
        const targetBlackout = inWindow ? 1 : 0;
        this.blackoutIntensity += (targetBlackout - this.blackoutIntensity) * Math.min(1, dt * 2.2);
        this.plasmaOverload = 0;
      } else {
        this.blackoutIntensity = 0;
        this.plasmaOverload = 0;
      }

      // Scroll dark visibility zones along the tunnel
      for (const zone of this.shadowZones) {
        zone.y += scrollSpeed * 0.85 * dt;
        if (zone.y - zone.height * 0.5 > this.height + 60) {
          zone.y = -zone.height * 0.5 - 120;
        }
      }

      // Update temporary illumination flashes
      for (let i = this.flashes.length - 1; i >= 0; i--) {
        const f = this.flashes[i];
        f.life -= dt;
        if (f.life <= 0) {
          this.flashes.splice(i, 1);
          continue;
        }
        const progress = 1 - f.life / f.maxLife;
        f.currentRadius = f.radius + (f.maxRadius - f.radius) * progress;
      }
    }

    getEntityVisibility(entity, player) {
      // 1. Gradual approach curve: softly visible at horizon, 100% well before player
      const fullY = this.height * LIGHTING.fullVisibilityYRatio;
      const approach = Math.max(0, Math.min(1, (entity.y + 24) / (fullY + 24)));
      const smoothApproach = approach * approach * (3 - 2 * approach);
      let vis =
        LIGHTING.minObstacleVisibility +
        (1 - LIGHTING.minObstacleVisibility) * smoothApproach;

      // 2. Headlight cone illumination ahead of player
      if (player && player.alive) {
        const dyAhead = player.y - entity.y;
        if (dyAhead >= -40 && dyAhead <= this.headlightLength) {
          const t = Math.max(0, dyAhead / this.headlightLength);
          const coneHalfW = 46 + t * this.headlightSpread;
          const dx = Math.abs(entity.x - player.x);
          if (dx <= coneHalfW) {
            const radialFactor = (1 - dx / coneHalfW) * (1 - t * 0.55);
            vis = Math.max(vis, 0.55 + radialFactor * 0.55);
          }
        }
      }

      // 3. Temporary illumination pulses & ambient corridor lift
      if (this.ambientLift > 0) {
        vis = Math.max(vis, Math.min(1, LIGHTING.minObstacleVisibility + this.ambientLift * 0.85));
      }
      for (const f of this.flashes) {
        const r = f.currentRadius || f.radius;
        const dx = entity.x - f.x;
        const dy = entity.y - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist < r) {
          const fade = f.life / f.maxLife;
          vis = Math.max(vis, 0.5 + 0.5 * fade * (1 - dist / r));
        }
      }

      return Math.max(LIGHTING.minObstacleVisibility, Math.min(1, vis));
    }

    render(ctx, { tunnel, obstacles, player, isMenu }) {
      const lctx = this.lightCtx;
      lctx.save();
      lctx.clearRect(0, 0, this.width, this.height);

      // 1. Base darkness gradient (darker horizon -> clear foreground, deepened in blackout sections)
      const lift = 1 - Math.min(0.7, this.ambientLift * 0.65 + this.plasmaOverload * 0.25);
      const blackoutBoost = this.blackoutIntensity * 0.20;
      const hDark = Math.min(LIGHTING.maxShadowDarkness, (LIGHTING.horizonDarkness + blackoutBoost * 0.4) * lift);
      const mDark = Math.min(LIGHTING.maxShadowDarkness, (LIGHTING.midDarkness + blackoutBoost) * lift);
      const nDark = Math.min(0.62, (LIGHTING.nearDarkness + blackoutBoost * 0.65) * lift);

      const baseGrad = lctx.createLinearGradient(0, 0, 0, this.height);
      baseGrad.addColorStop(0, `rgba(2, 4, 12, ${hDark.toFixed(3)})`);
      baseGrad.addColorStop(0.52, `rgba(3, 6, 16, ${mDark.toFixed(3)})`);
      baseGrad.addColorStop(1, `rgba(4, 8, 20, ${nDark.toFixed(3)})`);

      lctx.globalCompositeOperation = "source-over";
      lctx.fillStyle = baseGrad;
      lctx.fillRect(0, 0, this.width, this.height);

      // 2. Dark visibility zones (capped below maxShadowDarkness so tunnel stays readable)
      for (const zone of this.shadowZones) {
        const halfH = zone.height * 0.5;
        const top = zone.y - halfH;
        const bottom = zone.y + halfH;
        const zGrad = lctx.createLinearGradient(0, top, 0, bottom);
        const peak = Math.min(0.32, zone.intensity * lift);
        zGrad.addColorStop(0, "rgba(1, 3, 10, 0)");
        zGrad.addColorStop(0.5, `rgba(1, 3, 10, ${peak.toFixed(3)})`);
        zGrad.addColorStop(1, "rgba(1, 3, 10, 0)");
        lctx.fillStyle = zGrad;
        lctx.fillRect(0, top, this.width, zone.height);
      }

      // 3. Carve out dynamic light sources
      lctx.globalCompositeOperation = "destination-out";

      // Tunnel wall beacon lights along corridor edges (pulsing dynamically in Level 2/Hyper)
      if (tunnel && tunnel.slices) {
        for (const s of tunnel.slices) {
          if (s.index % 8 !== 0) continue;
          const depth = Math.max(0.25, Math.min(1, s.y / this.height));
          const wavePulse =
            this.isBlackoutSector || this.isMultiZoneSector
              ? 0.65 + 0.35 * Math.sin(this.lightingClock * 3.4 - s.index * 0.3)
              : 1;
          this._punchLight(lctx, s.centerX - s.halfWidth, s.y, 46, 0.48 * depth * wavePulse);
          this._punchLight(lctx, s.centerX + s.halfWidth, s.y, 46, 0.48 * depth * wavePulse);
        }
      }

      if (!isMenu && player && player.alive) {
        // Player craft halo + forward-sweeping headlight cone
        this._punchLight(lctx, player.x, player.y, LIGHTING.playerHaloRadius, 0.96);
        this._punchHeadlightCone(lctx, player);
      }

      // Entity self-illumination pools (scaled gently with approach visibility)
      if (!isMenu && obstacles) {
        for (const e of obstacles.entities) {
          const vis = this.getEntityVisibility(e, player);
          if (e.kind === "electricGate") {
            const arcFlicker = 0.8 + 0.2 * Math.sin(this.lightingClock * 18 + e.y * 0.05);
            const postOffset = e.width * 0.5 - 6;
            this._punchLight(lctx, e.x - postOffset, e.y, 64 * (0.7 + vis * 0.4), 0.8 * vis * arcFlicker);
            this._punchLight(lctx, e.x + postOffset, e.y, 64 * (0.7 + vis * 0.4), 0.8 * vis * arcFlicker);
            this._punchLight(lctx, e.x, e.y, 78 * (0.65 + vis * 0.4), 0.68 * vis * arcFlicker);
          } else {
            const radiusMap = {
              barrier: 76,
              movingBarrier: 82,
              pulseMine: 72,
              glowingSpire: 86,
              tunnelBlock: 72,
              movingHazard: 66,
              boostPad: 74,
              orb: 58,
              superOrb: 74,
              prismOrb: 82,
              shield: 62,
            };
            const radius = radiusMap[e.kind] || 58;
            this._punchLight(lctx, e.x, e.y, radius * (0.65 + vis * 0.45), 0.75 * vis);
          }
        }
      }

      // Temporary illumination flashes
      for (const f of this.flashes) {
        const fade = f.life / f.maxLife;
        const r = f.currentRadius || f.radius;
        this._punchLight(lctx, f.x, f.y, r, Math.min(1, f.alpha * fade));
      }

      lctx.restore();

      // 4. Apply darkness mask onto main game canvas
      ctx.save();
      ctx.drawImage(this.lightCanvas, 0, 0);

      // 5. Additive colored light bloom overlays (headlight tint, plasma overload & active flash rings)
      ctx.globalCompositeOperation = "lighter";

      if (this.plasmaOverload > 0.04) {
        const pulse = 0.04 + 0.03 * Math.sin(this.lightingClock * 5.5);
        const overGrad = ctx.createLinearGradient(0, 0, 0, this.height);
        overGrad.addColorStop(0, `rgba(0, 255, 170, ${(pulse * this.plasmaOverload).toFixed(3)})`);
        overGrad.addColorStop(1, `rgba(0, 212, 255, ${(pulse * 0.6 * this.plasmaOverload).toFixed(3)})`);
        ctx.fillStyle = overGrad;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      if (this.solarEmber > 0.04) {
        const sPulse = 0.038 + 0.024 * Math.sin(this.lightingClock * 4.2);
        const sGrad = ctx.createLinearGradient(0, 0, 0, this.height);
        sGrad.addColorStop(0, `rgba(255, 77, 109, ${(sPulse * this.solarEmber).toFixed(3)})`);
        sGrad.addColorStop(1, `rgba(255, 158, 0, ${(sPulse * 0.65 * this.solarEmber).toFixed(3)})`);
        ctx.fillStyle = sGrad;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      if (this.lightingMode === "level5") {
        // Drifting dual-band aurora glow across the tunnel
        const waveY = this.height * (0.38 + 0.16 * Math.sin(this.auroraPhase * 0.7));
        const aGrad = ctx.createLinearGradient(0, waveY - 140, 0, waveY + 140);
        aGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
        aGrad.addColorStop(0.5, "rgba(110, 231, 183, 0.065)");
        aGrad.addColorStop(0.75, "rgba(244, 114, 182, 0.045)");
        aGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = aGrad;
        ctx.fillRect(0, waveY - 140, this.width, 280);
      }

      if (!isMenu && player && player.alive) {
        this._drawHeadlightTint(ctx, player);
      }

      if (!isMenu && obstacles) {
        this._drawEntityLightTints(ctx, obstacles, player);
      }

      for (const f of this.flashes) {
        const fade = f.life / f.maxLife;
        const r = f.currentRadius || f.radius;
        ctx.save();
        ctx.globalAlpha = fade * (f.kind === "pulse" ? 0.34 : 0.45);
        ctx.strokeStyle = f.color;
        ctx.lineWidth = f.kind === "pulse" ? 3 : 2;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(f.x, f.y, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    _createLightStamp(size) {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const gctx = c.getContext("2d");
      const half = size * 0.5;
      const grad = gctx.createRadialGradient(half, half, 1, half, half, half);
      grad.addColorStop(0, "rgba(0, 0, 0, 1)");
      grad.addColorStop(0.55, "rgba(0, 0, 0, 0.45)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, size, size);
      return c;
    }

    _punchLight(lctx, x, y, radius, strength) {
      if (y + radius < 0 || y - radius > this.height || radius <= 0 || strength <= 0.01) {
        return;
      }
      lctx.globalAlpha = Math.max(0, Math.min(1, strength));
      lctx.drawImage(this._lightStamp, x - radius, y - radius, radius * 2, radius * 2);
      lctx.globalAlpha = 1;
    }

    _punchHeadlightCone(lctx, player) {
      const topY = player.y - this.headlightLength;
      const coneGrad = lctx.createLinearGradient(0, player.y, 0, topY);
      coneGrad.addColorStop(0, "rgba(0, 0, 0, 0.94)");
      coneGrad.addColorStop(0.65, "rgba(0, 0, 0, 0.62)");
      coneGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      lctx.fillStyle = coneGrad;
      lctx.beginPath();
      lctx.moveTo(player.x - 22, player.y - 10);
      lctx.lineTo(player.x - this.headlightSpread, topY);
      lctx.lineTo(player.x + this.headlightSpread, topY);
      lctx.lineTo(player.x + 22, player.y - 10);
      lctx.closePath();
      lctx.fill();
    }

    _drawHeadlightTint(ctx, player) {
      const topY = player.y - this.headlightLength * 0.9;
      const tintGrad = ctx.createLinearGradient(0, player.y, 0, topY);
      const intensityBoost = this.blackoutIntensity * 0.045;
      const cyan = `rgba(0, 240, 255, ${(0.08 + this.boostBlend * 0.04 + intensityBoost).toFixed(3)})`;
      const mid =
        this.boostBlend > 0.25
          ? `rgba(255, 42, 133, ${(0.04 * this.boostBlend).toFixed(3)})`
          : this.lightingMode === "level4"
            ? "rgba(255, 158, 0, 0.045)"
            : this.lightingMode === "level5"
              ? "rgba(244, 114, 182, 0.04)"
              : this.isMultiZoneSector
                ? "rgba(0, 255, 170, 0.045)"
                : this.isBlackoutSector
                  ? "rgba(255, 184, 0, 0.038)"
                  : "rgba(0, 240, 255, 0.025)";

      tintGrad.addColorStop(0, cyan);
      tintGrad.addColorStop(0.55, mid);
      tintGrad.addColorStop(1, "rgba(0, 240, 255, 0)");

      ctx.fillStyle = tintGrad;
      ctx.beginPath();
      ctx.moveTo(player.x - 18, player.y - 14);
      ctx.lineTo(player.x - this.headlightSpread * 0.86, topY);
      ctx.lineTo(player.x + this.headlightSpread * 0.86, topY);
      ctx.lineTo(player.x + 18, player.y - 14);
      ctx.closePath();
      ctx.fill();
    }

    _drawEntityLightTints(ctx, obstacles, player) {
      const tintMap = {
        barrier: "255, 59, 92",
        movingBarrier: "255, 110, 64",
        electricGate: "217, 70, 239",
        pulseMine: "255, 42, 133",
        glowingSpire: "0, 255, 170",
        tunnelBlock: "255, 107, 53",
        movingHazard: "255, 184, 0",
        boostPad: "0, 240, 255",
        orb: "0, 240, 255",
        superOrb: "255, 184, 0",
        prismOrb: "56, 189, 248",
        shield: "255, 42, 133",
      };

      for (const e of obstacles.entities) {
        if (e.y < -60 || e.y > this.height + 60) continue;
        const rgb = tintMap[e.kind];
        if (!rgb) continue;
        const vis = this.getEntityVisibility(e, player);
        const r = e.kind === "electricGate" ? Math.max(54, e.width * 0.55) : 46;
        const alpha = 0.08 + vis * 0.14;

        const grad = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, r);
        grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  TG.LightingSystem = LightingSystem;
})(window.TunnelGame);
