/**
 * Procedural 2D scrolling tunnel generator and renderer.
 * Maintains evenly spaced horizontal slices from top to bottom of the viewport.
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
      this.difficulty = TG.CONFIG.DIFFICULTIES.overdrive;
      this.targetDrift = 0;
      this.currentDrift = 0;
      this.driftTimer = 0;
      this.reset(this.difficulty);
    }

    reset(difficulty) {
      this.difficulty = difficulty;
      this.slices = [];
      this.generatedLength = 0;
      this.targetDrift = 0;
      this.currentDrift = 0;
      this.driftTimer = 1.5;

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

      // Multi-harmonic wave + smooth drift for organic winding curves
      const waveA = Math.sin(t * 0.72) * 115;
      const waveB = Math.sin(t * 1.48 + 1.1) * 52;
      const waveC = Math.cos(t * 0.35) * 45;

      const maxOffset = this.width * 0.5 - halfWidth - TUNNEL.edgeMargin;
      const rawCenter = this.width * 0.5 + waveA + waveB + waveC + this.currentDrift;
      const centerX = Math.max(
        this.width * 0.5 - maxOffset,
        Math.min(this.width * 0.5 + maxOffset, rawCenter)
      );

      return {
        y,
        centerX,
        halfWidth,
        index: Math.floor(this.generatedLength / this.segHeight),
      };
    }

    update(dt, scrollSpeed, distanceMeters) {
      // Smoothly shift long-term corridor drift
      this.driftTimer -= dt;
      if (this.driftTimer <= 0) {
        this.driftTimer = 1.8 + Math.random() * 2.2;
        this.targetDrift = (Math.random() - 0.5) * 140;
      }
      this.currentDrift += (this.targetDrift - this.currentDrift) * Math.min(1, dt * 1.4);

      const dy = scrollSpeed * dt;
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

    render(ctx, boostActive) {
      if (this.slices.length < 2) return;

      ctx.save();

      // 1. Tunnel interior polygon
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

      ctx.fillStyle = COLORS.tunnelFloor;
      ctx.fill();

      // 2. Interior structural ribs & center guide dashes
      ctx.lineWidth = 1.2;
      for (let i = 0; i < this.slices.length; i++) {
        const s = this.slices[i];
        if (s.index % 5 === 0) {
          ctx.strokeStyle = boostActive ? "rgba(0, 240, 255, 0.16)" : COLORS.tunnelRib;
          ctx.beginPath();
          ctx.moveTo(s.centerX - s.halfWidth + 4, s.y);
          ctx.lineTo(s.centerX + s.halfWidth - 4, s.y);
          ctx.stroke();
        }
      }

      // Scrolling dashed lane dividers (dividing tunnel into TUNNEL.laneCount lanes)
      const laneCount = TUNNEL.laneCount;
      ctx.strokeStyle = boostActive ? "rgba(0, 240, 255, 0.22)" : COLORS.tunnelCenterLine;
      ctx.lineWidth = 1.8;

      for (let lane = 1; lane < laneCount; lane++) {
        const offsetRatio = -1 + (2 * lane) / laneCount;
        ctx.beginPath();
        for (let i = 0; i < this.slices.length - 1; i++) {
          const a = this.slices[i];
          const b = this.slices[i + 1];
          // Slice-anchored dashes scroll naturally with tunnel speed
          if (a.index % 4 < 2) {
            ctx.moveTo(a.centerX + a.halfWidth * offsetRatio, a.y);
            ctx.lineTo(b.centerX + b.halfWidth * offsetRatio, b.y);
          }
        }
        ctx.stroke();
      }

      // 3. Glowing tunnel walls (outer bloom + sharp core)
      this._drawWallPath(ctx, -1, COLORS.wallCyan, boostActive ? 18 : 12, 5, 0.28);
      this._drawWallPath(ctx, -1, COLORS.wallCyan, 0, 2.5, 0.95);

      this._drawWallPath(ctx, 1, COLORS.wallMagenta, boostActive ? 18 : 12, 5, 0.28);
      this._drawWallPath(ctx, 1, COLORS.wallMagenta, 0, 2.5, 0.95);

      // 4. Wall edge ticks for speed feedback
      ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
      for (let i = 0; i < this.slices.length; i++) {
        const s = this.slices[i];
        if (s.index % 4 === 0) {
          ctx.fillRect(s.centerX - s.halfWidth - 5, s.y - 1.5, 7, 3);
          ctx.fillRect(s.centerX + s.halfWidth - 2, s.y - 1.5, 7, 3);
        }
      }

      ctx.restore();
    }

    renderFinishGate(ctx, remainingMeters, playerY) {
      const gateY = playerY - remainingMeters * 14;
      if (gateY < -40 || gateY > this.height + 40) return;

      const bounds = this.getBoundsAtY(gateY);
      const width = bounds.right - bounds.left;
      const cellSize = 14;
      const cols = Math.max(4, Math.floor(width / cellSize));
      const startX = bounds.left;

      ctx.save();
      ctx.shadowColor = COLORS.wallCyan;
      ctx.shadowBlur = 16;

      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < cols; col++) {
          const isLight = (row + col) % 2 === 0;
          ctx.fillStyle = isLight ? "rgba(0, 240, 255, 0.85)" : "rgba(255, 184, 0, 0.75)";
          const x = startX + col * (width / cols);
          ctx.fillRect(x, gateY - 12 + row * 12, width / cols + 0.5, 12);
        }
      }

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText("SECTOR EXIT", bounds.centerX, gateY - 18);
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
