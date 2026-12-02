/**
 * Procedural 2D scrolling tunnel generator and renderer.
 * Maintains evenly spaced horizontal slices from top to bottom of the viewport
 * and uses 2D Canvas transformations and shapes for speed-synchronized forward motion.
 */
(function (TG) {
  const { COLORS, TUNNEL } = TG.CONFIG;

  class Tunnel {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.segHeight = TUNNEL.segmentHeight;
      this.slices = [];
      this.generatedLength = 0;
      this.scrollDistance = 0;
      this.farParallaxOffset = 0;
      this.midParallaxOffset = 0;
      this.speedRatio = 1;
      this.difficulty = TG.CONFIG.DIFFICULTIES.overdrive;
      this.targetDrift = 0;
      this.currentDrift = 0;
      this.driftTimer = 0;
      this.lastMilestone = 0;

      this.bgShapes = this._createBackgroundDetails(16);
      this.reset(this.difficulty);
    }

    _createBackgroundDetails(count) {
      const shapes = [];
      for (let i = 0; i < count; i++) {
        const layer = i % 2 === 0 ? "far" : "mid";
        shapes.push({
          side: i % 4 < 2 ? -1 : 1,
          edgeOffset: 18 + (i * 23) % 78,
          y: (this.height / count) * i,
          size: layer === "far" ? 10 + (i % 3) * 4 : 15 + (i % 4) * 5,
          layer,
          speedFactor: layer === "far" ? 0.22 : 0.48,
          rotation: (i * 0.7) % (Math.PI * 2),
          rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.4 + (i % 3) * 0.25),
          kind: i % 3, // 0: diamond, 1: hex-frame, 2: chevron-pylon
        });
      }
      return shapes;
    }

    reset(difficulty) {
      this.difficulty = difficulty;
      this.slices = [];
      this.generatedLength = 0;
      this.scrollDistance = 0;
      this.farParallaxOffset = 0;
      this.midParallaxOffset = 0;
      this.speedRatio = 1;
      this.targetDrift = 0;
      this.currentDrift = 0;
      this.driftTimer = 1.5;
      this.lastMilestone = 0;

      const topBuffer = -this.segHeight * 5;
      const bottomLimit = this.height + this.segHeight * 5;

      // Build bottom-to-top so slice[0] is always the topmost slice
      for (let y = bottomLimit; y >= topBuffer; y -= this.segHeight) {
        this.slices.unshift(this._createSlice(y, 0));
      }
    }

    _createSlice(y, distanceMeters) {
      const t = this.generatedLength * 0.0022;
      this.generatedLength += this.segHeight;

      // Smoothly narrow tunnel as distance grows, clamped to minimum navigable half-width
      const rawHalfWidth =
        this.difficulty.startHalfWidth - distanceMeters * TUNNEL.narrowRatePerMeter;
      const pulse = Math.sin(t * 0.9) * 10;
      const halfWidth = Math.max(
        this.difficulty.minHalfWidth,
        Math.min(this.difficulty.startHalfWidth + 14, rawHalfWidth + pulse)
      );

      // Gentle introductory curves for Level 1, ramping smoothly on higher modes
      const baseCurveScale = this.difficulty.curveScale ?? 1;
      const introEase = this.difficulty.isIntroLevel
        ? baseCurveScale
        : Math.min(1, 0.55 + distanceMeters / 350) * baseCurveScale;

      const waveA = Math.sin(t * 0.72) * 115 * introEase;
      const waveB = Math.sin(t * 1.48 + 1.1) * 52 * introEase;
      const waveC = Math.cos(t * 0.35) * 45 * introEase;

      const maxOffset = this.width * 0.5 - halfWidth - TUNNEL.edgeMargin;
      const rawCenter =
        this.width * 0.5 + waveA + waveB + waveC + this.currentDrift * introEase;
      const centerX = Math.max(
        this.width * 0.5 - maxOffset,
        Math.min(this.width * 0.5 + maxOffset, rawCenter)
      );

      let milestoneLabel = null;
      const currentMilestone = Math.floor((distanceMeters + 52) / 100) * 100;
      if (
        currentMilestone >= 100 &&
        currentMilestone > this.lastMilestone &&
        currentMilestone < this.difficulty.targetDistance
      ) {
        this.lastMilestone = currentMilestone;
        milestoneLabel = `${currentMilestone}M`;
      }

      return {
        y,
        centerX,
        halfWidth,
        milestoneLabel,
        index: Math.floor(this.generatedLength / this.segHeight),
      };
    }

    update(dt, scrollSpeed, distanceMeters, speedRatio = 1) {
      this.speedRatio = speedRatio;

      // Smoothly shift long-term corridor drift
      this.driftTimer -= dt;
      if (this.driftTimer <= 0) {
        this.driftTimer = 1.8 + Math.random() * 2.2;
        this.targetDrift = (Math.random() - 0.5) * 140;
      }
      this.currentDrift += (this.targetDrift - this.currentDrift) * Math.min(1, dt * 1.4);

      const dy = scrollSpeed * dt;
      this.scrollDistance += dy;
      this.farParallaxOffset = (this.farParallaxOffset + dy * 0.22) % 96;
      this.midParallaxOffset = (this.midParallaxOffset + dy * 0.48) % 64;

      // Update moving background details synchronized with game speed
      for (const shape of this.bgShapes) {
        shape.y += dy * shape.speedFactor;
        shape.rotation += shape.rotSpeed * dt * (0.7 + speedRatio * 0.45);
        if (shape.y > this.height + 40) {
          shape.y = -40;
          shape.edgeOffset = 18 + Math.random() * 75;
        }
      }

      for (const slice of this.slices) {
        slice.y += dy;
      }

      // Remove slices past bottom buffer
      const bottomLimit = this.height + this.segHeight * 5;
      while (this.slices.length > 0 && this.slices[this.slices.length - 1].y > bottomLimit) {
        this.slices.pop();
      }

      // Prepend new slices at the top
      const topLimit = -this.segHeight * 5;
      while (this.slices.length > 0 && this.slices[0].y > topLimit) {
        const nextY = this.slices[0].y - this.segHeight;
        this.slices.unshift(this._createSlice(nextY, distanceMeters));
      }
    }

    getBoundsAtY(y) {
      if (this.slices.length === 0) {
        return { left: 100, right: this.width - 100, centerX: this.width / 2, halfWidth: 200 };
      }

      if (y <= this.slices[0].y) {
        const s = this.slices[0];
        return {
          left: s.centerX - s.halfWidth,
          right: s.centerX + s.halfWidth,
          centerX: s.centerX,
          halfWidth: s.halfWidth,
        };
      }

      const last = this.slices[this.slices.length - 1];
      if (y >= last.y) {
        return {
          left: last.centerX - last.halfWidth,
          right: last.centerX + last.halfWidth,
          centerX: last.centerX,
          halfWidth: last.halfWidth,
        };
      }

      for (let i = 0; i < this.slices.length - 1; i++) {
        const a = this.slices[i];
        const b = this.slices[i + 1];
        if (y >= a.y && y <= b.y) {
          const span = b.y - a.y || 1;
          const ratio = (y - a.y) / span;
          const centerX = a.centerX + (b.centerX - a.centerX) * ratio;
          const halfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * ratio;
          return {
            left: centerX - halfWidth,
            right: centerX + halfWidth,
            centerX,
            halfWidth,
          };
        }
      }

      return { left: 100, right: this.width - 100, centerX: this.width / 2, halfWidth: 200 };
    }

    getLaneCentersAtY(y, laneCount = TUNNEL.laneCount) {
      const bounds = this.getBoundsAtY(y);
      const totalWidth = bounds.right - bounds.left;
      const laneWidth = totalWidth / laneCount;
      const lanes = [];

      for (let i = 0; i < laneCount; i++) {
        lanes.push(bounds.left + laneWidth * (i + 0.5));
      }
      return lanes;
    }

    getNearestLaneIndex(x, y, laneCount = TUNNEL.laneCount) {
      const lanes = this.getLaneCentersAtY(y, laneCount);
      let bestIndex = 0;
      let bestDist = Infinity;

      for (let i = 0; i < lanes.length; i++) {
        const dist = Math.abs(x - lanes[i]);
        if (dist < bestDist) {
          bestDist = dist;
          bestIndex = i;
        }
      }
      return bestIndex;
    }

    _getThemePalette() {
      const theme = this.difficulty?.levelTheme || "level1";
      if (theme === "level5") {
        return {
          leftWall: COLORS.wallAuroraIce,
          rightWall: COLORS.wallAuroraRose,
          floorTop: "#040819",
          floorMid: "#081230",
          floorBottom: "#101d48",
          bevelOuter: "#030614",
          bevelInner: "#121f45",
          ribColor: "rgba(56, 189, 248, 0.14)",
          shoulderColor: "rgba(244, 114, 182, 0.22)",
          laneRgb: "56, 189, 248",
          channelRgb: "192, 132, 252",
          chevronRgb: "110, 231, 183",
          gridRgb: "56, 189, 248",
        };
      }
      if (theme === "level4") {
        return {
          leftWall: COLORS.wallSolarRed,
          rightWall: COLORS.wallSolarGold,
          floorTop: "#100408",
          floorMid: "#1b080e",
          floorBottom: "#290c14",
          bevelOuter: "#0c0306",
          bevelInner: "#2d0e16",
          ribColor: "rgba(255, 158, 0, 0.14)",
          shoulderColor: "rgba(255, 77, 109, 0.24)",
          laneRgb: "255, 158, 0",
          channelRgb: "255, 77, 109",
          chevronRgb: "255, 158, 0",
          gridRgb: "255, 77, 109",
        };
      }
      if (theme === "level3") {
        return {
          leftWall: COLORS.wallEmerald,
          rightWall: COLORS.wallCyan,
          floorTop: "#020b0e",
          floorMid: "#04161a",
          floorBottom: "#08272b",
          bevelOuter: "#02090c",
          bevelInner: "#0a2a2e",
          ribColor: "rgba(0, 255, 170, 0.14)",
          shoulderColor: "rgba(0, 240, 255, 0.22)",
          laneRgb: "0, 255, 170",
          channelRgb: "0, 255, 170",
          chevronRgb: "0, 240, 255",
          gridRgb: "0, 255, 170",
        };
      }
      if (theme === "level2") {
        return {
          leftWall: COLORS.amber,
          rightWall: COLORS.wallViolet,
          floorTop: "#050412",
          floorMid: "#0c0822",
          floorBottom: "#160d34",
          bevelOuter: "#04030e",
          bevelInner: "#180f32",
          ribColor: "rgba(168, 85, 247, 0.14)",
          shoulderColor: "rgba(255, 184, 0, 0.22)",
          laneRgb: "168, 85, 247",
          channelRgb: "168, 85, 247",
          chevronRgb: "255, 184, 0",
          gridRgb: "168, 85, 247",
        };
      }
      if (theme === "hyper") {
        return {
          leftWall: COLORS.wallCyan,
          rightWall: COLORS.danger,
          floorTop: "#050614",
          floorMid: "#0d0920",
          floorBottom: "#1b0b26",
          bevelOuter: "#040510",
          bevelInner: "#1d0c24",
          ribColor: "rgba(255, 59, 92, 0.13)",
          shoulderColor: "rgba(0, 240, 255, 0.18)",
          laneRgb: "0, 240, 255",
          channelRgb: "255, 59, 92",
          chevronRgb: "0, 240, 255",
          gridRgb: "0, 240, 255",
        };
      }
      return {
        leftWall: COLORS.wallCyan,
        rightWall: COLORS.wallMagenta,
        floorTop: COLORS.tunnelFloorTop,
        floorMid: "#071024",
        floorBottom: COLORS.tunnelFloorBottom,
        bevelOuter: COLORS.tunnelWallOuter,
        bevelInner: COLORS.tunnelWallBevel,
        ribColor: COLORS.tunnelRib,
        shoulderColor: COLORS.tunnelShoulderLine,
        laneRgb: "0, 240, 255",
        channelRgb: "0, 240, 255",
        chevronRgb: "0, 240, 255",
        gridRgb: "0, 240, 255",
      };
    }

    render(ctx, boostActive, speedRatio = this.speedRatio) {
      if (this.slices.length < 2) return;

      const palette = this._getThemePalette();
      ctx.save();
      this._drawBackdropGrid(ctx, boostActive, speedRatio, palette);
      this._drawMovingBackgroundDetails(ctx, boostActive, speedRatio, palette);
      this._drawSideWallBevels(ctx, -1, palette.leftWall, boostActive, speedRatio, palette);
      this._drawSideWallBevels(ctx, 1, palette.rightWall, boostActive, speedRatio, palette);
      this._drawTunnelInterior(ctx, boostActive, speedRatio, palette);
      this._drawFloorMarkings(ctx, boostActive, speedRatio, palette);
      this._drawNeonBorders(ctx, boostActive, speedRatio, palette);
      this._drawHorizonFade(ctx);
      ctx.restore();
    }

    _drawBackdropGrid(ctx, boostActive, speedRatio, palette) {
      // Two-layer parallax cyber grid in the outer dark void
      ctx.save();
      const theme = this.difficulty?.levelTheme;

      // Ambient themed backdrop ribbons for Level 4 (thermal forge heat) & Level 5 (aurora curtains)
      if (theme === "level5") {
        const auroraOffset = Math.sin(this.scrollDistance * 0.0022) * 70;
        const auroraGrad = ctx.createLinearGradient(0, 60 + auroraOffset, this.width, 420 + auroraOffset);
        auroraGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
        auroraGrad.addColorStop(0.35, "rgba(56, 189, 248, 0.06)");
        auroraGrad.addColorStop(0.65, "rgba(110, 231, 183, 0.05)");
        auroraGrad.addColorStop(0.85, "rgba(244, 114, 182, 0.055)");
        auroraGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = auroraGrad;
        ctx.fillRect(0, 0, this.width, this.height);
      } else if (theme === "level4") {
        const emberShift = Math.sin(this.scrollDistance * 0.003) * 0.025;
        const forgeGrad = ctx.createRadialGradient(
          this.width * 0.5,
          this.height * 0.12,
          40,
          this.width * 0.5,
          this.height * 0.5,
          this.width * 0.72
        );
        forgeGrad.addColorStop(0, `rgba(255, 158, 0, ${(0.07 + emberShift).toFixed(3)})`);
        forgeGrad.addColorStop(0.5, `rgba(255, 77, 109, ${(0.045 + emberShift).toFixed(3)})`);
        forgeGrad.addColorStop(1, "rgba(16, 4, 8, 0)");
        ctx.fillStyle = forgeGrad;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      // Far layer (wider cells, slower scroll — batched single path stroke)
      ctx.strokeStyle = `rgba(${palette.gridRgb}, 0.028)`;
      ctx.lineWidth = 1;
      const farStep = 96;
      ctx.beginPath();
      for (let x = farStep; x < this.width; x += farStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
      }
      for (let y = this.farParallaxOffset - farStep; y < this.height; y += farStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
      }
      ctx.stroke();

      // Mid layer (brighter when moving faster — batched single path stroke)
      const midAlpha = Math.min(0.09, 0.032 + speedRatio * 0.018);
      ctx.strokeStyle = boostActive
        ? `rgba(255, 42, 133, ${midAlpha})`
        : `rgba(${palette.gridRgb}, ${midAlpha})`;
      const midStep = 64;
      ctx.beginPath();
      for (let x = midStep; x < this.width; x += midStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
      }
      for (let y = this.midParallaxOffset - midStep; y < this.height; y += midStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
      }
      ctx.stroke();

      ctx.restore();
    }

    _drawMovingBackgroundDetails(ctx, boostActive, speedRatio, palette) {
      // Rotating geometric nodes & speed-stretched pylons in the outer void
      ctx.save();
      const stretchY = 1 + Math.max(0, speedRatio - 1) * 0.25;

      for (const shape of this.bgShapes) {
        const bounds = this.getBoundsAtY(shape.y);
        const anchorX =
          shape.side < 0
            ? bounds.left - 44 - shape.edgeOffset
            : bounds.right + 44 + shape.edgeOffset;

        if (anchorX < -30 || anchorX > this.width + 30) continue;

        const isFar = shape.layer === "far";
        const color = shape.side < 0 ? palette.leftWall : palette.rightWall;

        ctx.save();
        ctx.translate(anchorX, shape.y);
        ctx.scale(1, stretchY);
        ctx.rotate(shape.rotation);
        ctx.globalAlpha = (isFar ? 0.14 : 0.24) * (boostActive ? 1.35 : 1);
        ctx.strokeStyle = color;
        ctx.lineWidth = isFar ? 1.1 : 1.6;

        const r = shape.size;
        if (shape.kind === 0) {
          // Rotating diamond frame
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.75, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.75, 0);
          ctx.closePath();
          ctx.stroke();
        } else if (shape.kind === 1) {
          // Hexagonal telemetry ring
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        } else {
          // Tech cross-node
          ctx.beginPath();
          ctx.moveTo(-r, 0);
          ctx.lineTo(r, 0);
          ctx.moveTo(0, -r);
          ctx.lineTo(0, r);
          ctx.stroke();
          ctx.strokeRect(-r * 0.45, -r * 0.45, r * 0.9, r * 0.9);
        }

        if (palette.leftWall === COLORS.wallSolarRed || palette.leftWall === COLORS.wallAuroraIce) {
          ctx.fillStyle = color;
          ctx.globalAlpha = (isFar ? 0.16 : 0.28) * (boostActive ? 1.3 : 1);
          ctx.beginPath();
          ctx.arc(0, 0, isFar ? 2.2 : 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
      ctx.restore();
    }

    _drawSideWallBevels(ctx, side, color, boostActive, speedRatio, palette) {
      // Perspective-inspired outer trench bevel flanking each tunnel edge
      const bevelOffset = 28 + Math.min(12, Math.max(0, speedRatio - 1) * 6);
      ctx.save();

      ctx.beginPath();
      for (let i = 0; i < this.slices.length; i++) {
        const s = this.slices[i];
        const innerX = s.centerX + side * s.halfWidth;
        if (i === 0) ctx.moveTo(innerX, s.y);
        else ctx.lineTo(innerX, s.y);
      }
      for (let i = this.slices.length - 1; i >= 0; i--) {
        const s = this.slices[i];
        const depthScale = 0.72 + Math.max(0, Math.min(1, s.y / this.height)) * 0.48;
        const outerX = s.centerX + side * (s.halfWidth + bevelOffset * depthScale);
        ctx.lineTo(outerX, s.y);
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, 0, 0, this.height);
      grad.addColorStop(0, palette.bevelOuter);
      grad.addColorStop(1, palette.bevelInner);
      ctx.fillStyle = grad;
      ctx.fill();

      // Angled structural struts along the recessed wall face
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < this.slices.length; i++) {
        const s = this.slices[i];
        if (s.index % 4 !== 0) continue;

        const progress = Math.max(0, Math.min(1, s.y / this.height));
        const depthScale = 0.72 + progress * 0.48;
        const innerX = s.centerX + side * s.halfWidth;
        const outerX = s.centerX + side * (s.halfWidth + bevelOffset * depthScale);

        ctx.globalAlpha = (boostActive ? 0.38 : 0.24) * (0.4 + progress * 0.6);
        ctx.beginPath();
        ctx.moveTo(innerX, s.y);
        ctx.lineTo(outerX, s.y - 10 * depthScale);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawTunnelInterior(ctx, boostActive, speedRatio, palette) {
      ctx.save();

      ctx.beginPath();
      ctx.moveTo(this.slices[0].centerX - this.slices[0].halfWidth, this.slices[0].y);
      for (let i = 1; i < this.slices.length; i++) {
        const s = this.slices[i];
        ctx.lineTo(s.centerX - s.halfWidth, s.y);
      }
      for (let i = this.slices.length - 1; i >= 0; i--) {
        const s = this.slices[i];
        ctx.lineTo(s.centerX + s.halfWidth, s.y);
      }
      ctx.closePath();

      // Depth-shaded floor gradient (dark horizon -> richer foreground)
      const floorGrad = ctx.createLinearGradient(0, 0, 0, this.height);
      floorGrad.addColorStop(0, palette.floorTop);
      floorGrad.addColorStop(0.55, palette.floorMid);
      floorGrad.addColorStop(1, palette.floorBottom);
      ctx.fillStyle = floorGrad;
      ctx.fill();

      // Subtle glowing center energy channel + animated speed pulse
      ctx.clip();
      const breath = Math.sin(this.scrollDistance * 0.015) * 6;
      const channelAlpha = Math.min(0.15, 0.045 + speedRatio * 0.025);
      ctx.strokeStyle = boostActive
        ? `rgba(255, 42, 133, ${channelAlpha})`
        : `rgba(${palette.channelRgb}, ${channelAlpha})`;
      ctx.lineWidth = 54 + breath + Math.min(20, Math.max(0, speedRatio - 1) * 14);
      ctx.beginPath();
      ctx.moveTo(this.slices[0].centerX, this.slices[0].y);
      for (let i = 1; i < this.slices.length; i++) {
        ctx.lineTo(this.slices[i].centerX, this.slices[i].y);
      }
      ctx.stroke();

      ctx.restore();
    }

    _drawFloorMarkings(ctx, boostActive, speedRatio, palette) {
      ctx.save();

      // 1. Perspective-weighted horizontal floor ribs with speed-synced pulse wave
      const pulseWave = this.scrollDistance * 0.04;
      for (let i = 0; i < this.slices.length; i++) {
        const s = this.slices[i];
        if (s.index % 5 !== 0) continue;

        const depth = Math.max(0, Math.min(1, s.y / this.height));
        const waveGlow = 0.7 + 0.3 * Math.sin(s.index * 0.45 - pulseWave);
        ctx.globalAlpha = (boostActive ? 0.98 : 0.74) * (0.35 + depth * 0.65) * waveGlow;
        ctx.strokeStyle = palette.ribColor;
        ctx.lineWidth = 0.9 + depth * 1.25;
        ctx.beginPath();
        ctx.moveTo(s.centerX - s.halfWidth + 5, s.y);
        ctx.lineTo(s.centerX + s.halfWidth - 5, s.y);
        ctx.stroke();
      }

      // 1b. Glowing 100m distance milestone stripes stenciled onto the floor
      ctx.globalAlpha = 1;
      for (const s of this.slices) {
        if (!s.milestoneLabel) continue;
        const depth = Math.max(0.25, Math.min(1, s.y / this.height));
        ctx.save();
        ctx.globalAlpha = 0.38 + depth * 0.42;
        ctx.strokeStyle = COLORS.amber;
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(s.centerX - s.halfWidth + 8, s.y);
        ctx.lineTo(s.centerX + s.halfWidth - 8, s.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = COLORS.amber;
        ctx.font = "700 11px Consolas, monospace";
        ctx.textAlign = "left";
        ctx.fillText(s.milestoneLabel, s.centerX - s.halfWidth + 14, s.y - 6);
        ctx.textAlign = "right";
        ctx.fillText(s.milestoneLabel, s.centerX + s.halfWidth - 14, s.y - 6);
        ctx.restore();
      }

      ctx.globalAlpha = 1;

      // 2. Inner shoulder safety lines along left and right floor edges
      ctx.strokeStyle = palette.shoulderColor;
      ctx.lineWidth = 1.4;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i < this.slices.length; i++) {
          const s = this.slices[i];
          const x = s.centerX + side * (s.halfWidth * 0.91);
          if (i === 0) ctx.moveTo(x, s.y);
          else ctx.lineTo(x, s.y);
        }
        ctx.stroke();
      }

      // 3. Animated scrolling lane dividers (dash pattern elongates subtly with speed)
      const laneCount = TUNNEL.laneCount;
      const dashCycle = speedRatio > 1.35 ? 6 : 4;
      const dashOn = speedRatio > 1.35 ? 4 : 2;
      ctx.strokeStyle = boostActive
        ? `rgba(${palette.laneRgb}, 0.34)`
        : `rgba(${palette.laneRgb}, ${Math.min(0.28, 0.15 + speedRatio * 0.04)})`;
      ctx.lineWidth = 1.9;

      for (let lane = 1; lane < laneCount; lane++) {
        const offsetRatio = -1 + (2 * lane) / laneCount;
        ctx.beginPath();
        for (let i = 0; i < this.slices.length - 1; i++) {
          const a = this.slices[i];
          const b = this.slices[i + 1];
          if (a.index % dashCycle < dashOn) {
            ctx.moveTo(a.centerX + a.halfWidth * offsetRatio, a.y);
            ctx.lineTo(b.centerX + b.halfWidth * offsetRatio, b.y);
          }
        }
        ctx.stroke();
      }

      // 4. Curve-aligned 2D transformed directional chevrons along the center lane
      ctx.lineWidth = 1.9;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 1; i < this.slices.length - 1; i++) {
        const s = this.slices[i];
        if (s.index % 10 !== 0) continue;

        const prev = this.slices[i - 1];
        const next = this.slices[i + 1];
        const dx = prev.centerX - next.centerX;
        const dy = prev.y - next.y; // negative (pointing upward)
        const angle = Math.atan2(dx, -dy);

        const depth = Math.max(0, Math.min(1, s.y / this.height));
        const scale = 0.72 + depth * 0.45;
        const stretchY = 1 + Math.max(0, speedRatio - 1) * 0.3;

        ctx.save();
        ctx.translate(s.centerX, s.y);
        ctx.rotate(angle);
        ctx.scale(scale, scale * stretchY);

        ctx.strokeStyle = boostActive
          ? `rgba(255, 42, 133, ${0.22 + depth * 0.3})`
          : `rgba(${palette.chevronRgb}, ${0.12 + depth * 0.22})`;

        ctx.beginPath();
        ctx.moveTo(-20, 10);
        ctx.lineTo(0, -2);
        ctx.lineTo(20, 10);
        ctx.stroke();

        // Unique forged diamond inlay in Level 4 and harmonic aurora arc in Level 5
        const theme = this.difficulty?.levelTheme;
        if (theme === "level4") {
          ctx.strokeStyle = `rgba(255, 77, 109, ${(0.18 + depth * 0.22).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(10, 0);
          ctx.lineTo(0, 10);
          ctx.lineTo(-10, 0);
          ctx.closePath();
          ctx.stroke();
        } else if (theme === "level5") {
          ctx.strokeStyle = `rgba(244, 114, 182, ${(0.16 + depth * 0.22).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(0, 6, 16, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }

        ctx.restore();
      }

      ctx.restore();
    }

    _drawNeonBorders(ctx, boostActive, speedRatio, palette) {
      const glow = boostActive ? 22 : Math.min(20, 12 + speedRatio * 3);
      this._drawWallPath(ctx, -1, palette.leftWall, glow, 6, 0.3);
      this._drawWallPath(ctx, -1, palette.leftWall, 0, 2.8, 0.96);
      this._drawWallPath(ctx, -1, COLORS.white, 0, 1, 0.55);

      this._drawWallPath(ctx, 1, palette.rightWall, glow, 6, 0.3);
      this._drawWallPath(ctx, 1, palette.rightWall, 0, 2.8, 0.96);
      this._drawWallPath(ctx, 1, COLORS.white, 0, 1, 0.55);

      // Scrolling neon border ticks & traveling conduit pulses synchronized with tunnel speed
      ctx.save();
      const conduitPhase = Math.floor(this.scrollDistance * 0.055);
      ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
      for (let i = 0; i < this.slices.length - 1; i++) {
        const s = this.slices[i];
        if (s.index % 4 === 0) {
          ctx.fillRect(s.centerX - s.halfWidth - 6, s.y - 1.5, 8, 3);
          ctx.fillRect(s.centerX + s.halfWidth - 2, s.y - 1.5, 8, 3);
        }
      }

      // Batched traveling neon conduit pulse segments along the tunnel walls
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      for (let i = 0; i < this.slices.length - 1; i++) {
        const s = this.slices[i];
        if ((s.index + conduitPhase) % 14 < 3) {
          const next = this.slices[i + 1];
          ctx.moveTo(s.centerX - s.halfWidth, s.y);
          ctx.lineTo(next.centerX - next.halfWidth, next.y);
          ctx.moveTo(s.centerX + s.halfWidth, s.y);
          ctx.lineTo(next.centerX + next.halfWidth, next.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawHorizonFade(ctx) {
      // Soft atmospheric fade at top edge so incoming corridor emerges cleanly
      const fadeGrad = ctx.createLinearGradient(0, 0, 0, 68);
      fadeGrad.addColorStop(0, "rgba(3, 6, 15, 0.9)");
      fadeGrad.addColorStop(1, "rgba(3, 6, 15, 0)");

      ctx.fillStyle = fadeGrad;
      ctx.fillRect(0, 0, this.width, 68);
    }

    renderFinishGate(ctx, remainingMeters, playerY) {
      const gateY = playerY - remainingMeters * 14;
      if (gateY < -40 || gateY > this.height + 40) return;

      const bounds = this.getBoundsAtY(gateY);
      const width = bounds.right - bounds.left;
      const cellSize = 14;
      const cols = Math.max(4, Math.floor(width / cellSize));
      const startX = bounds.left;
      const theme = this.difficulty?.levelTheme;
      const isFinal = Boolean(this.difficulty?.isFinalLevel);

      const primaryColor =
        theme === "level5"
          ? "rgba(56, 189, 248, 0.9)"
          : theme === "level4"
            ? "rgba(255, 158, 0, 0.9)"
            : "rgba(0, 240, 255, 0.85)";
      const secondaryColor =
        theme === "level5"
          ? "rgba(244, 114, 182, 0.85)"
          : theme === "level4"
            ? "rgba(255, 77, 109, 0.82)"
            : "rgba(255, 184, 0, 0.75)";
      const gateLabel = isFinal
        ? "FINAL SANCTUARY GATE // FINISH"
        : theme === "level4"
          ? "SOLAR FORGE EXIT"
          : "SECTOR EXIT";

      ctx.save();
      ctx.shadowColor =
        theme === "level5"
          ? COLORS.wallAuroraRose
          : theme === "level4"
            ? COLORS.wallSolarGold
            : COLORS.wallCyan;
      ctx.shadowBlur = isFinal ? 24 : 16;

      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < cols; col++) {
          const isLight = (row + col) % 2 === 0;
          ctx.fillStyle = isLight ? primaryColor : secondaryColor;
          const x = startX + col * (width / cols);
          ctx.fillRect(x, gateY - 12 + row * 12, width / cols + 0.5, 12);
        }
      }

      // Glowing finish gate pylons
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(bounds.left, gateY, 6, 0, Math.PI * 2);
      ctx.arc(bounds.right, gateY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = "700 12px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(gateLabel, bounds.centerX, gateY - 19);
      ctx.restore();
    }

    _drawWallPath(ctx, side, color, blur, lineWidth, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = "round";
      if (blur > 0) {
        ctx.shadowColor = color;
        ctx.shadowBlur = blur;
      }

      ctx.beginPath();
      for (let i = 0; i < this.slices.length; i++) {
        const s = this.slices[i];
        const x = s.centerX + side * s.halfWidth;
        if (i === 0) ctx.moveTo(x, s.y);
        else ctx.lineTo(x, s.y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  TG.Tunnel = Tunnel;
})(window.TunnelGame);
