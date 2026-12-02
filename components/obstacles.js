/**
 * Spawns, updates, and renders obstacles, moving drones, boost pads, and energy orbs
 * inside the live 2D tunnel corridor.
 */
(function (TG) {
  const { COLORS } = TG.CONFIG;

  class ObstacleManager {
    constructor(tunnel, height) {
      this.tunnel = tunnel;
      this.height = height;
      this.entities = [];
      this.spawnTimer = 0.8;
      this.difficulty = TG.CONFIG.DIFFICULTIES.overdrive;
    }

    reset(difficulty) {
      this.difficulty = difficulty;
      this.entities.length = 0;
      this.spawnTimer = 0.7;
    }

    update(dt, scrollSpeed, elapsedSeconds) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnEntity();
        const ramp = Math.min(0.45, elapsedSeconds * 0.005);
        const interval = Math.max(
          this.difficulty.minSpawnInterval,
          this.difficulty.spawnInterval - ramp
        );
        this.spawnTimer = interval * (0.82 + Math.random() * 0.36);
      }

      for (let i = this.entities.length - 1; i >= 0; i--) {
        const e = this.entities[i];
        e.y += scrollSpeed * dt;
        e.age += dt;

        // Keep drones oscillating smoothly inside current tunnel bounds
        if (e.kind === "drone") {
          const bounds = this.tunnel.getBoundsAtY(e.y);
          const margin = e.radius + 14;
          const span = Math.max(12, bounds.halfWidth - margin);
          e.x = bounds.centerX + Math.sin(e.age * e.freq + e.phase) * span;
        } else if (e.kind === "orb" || e.kind === "shield") {
          e.pulse = Math.sin(e.age * 6) * 2.5;
        }

        if (e.y > this.height + 80) {
          this.entities.splice(i, 1);
        }
      }
    }

    _spawnEntity() {
      const spawnY = -36;
      const bounds = this.tunnel.getBoundsAtY(spawnY);
      const roll = Math.random();

      if (roll < 0.42) {
        // Static neon barrier block positioned within the corridor
        const width = Math.min(bounds.halfWidth * 0.62, 54 + Math.random() * 44);
        const height = 22;
        const safeSpan = Math.max(10, bounds.halfWidth - width * 0.5 - 16);
        const x = bounds.centerX + (Math.random() * 2 - 1) * safeSpan;

        this.entities.push({
          kind: "barrier",
          x,
          y: spawnY,
          width,
          height,
          age: 0,
        });
      } else if (roll < 0.68) {
        // Patrol sentinel drone
        this.entities.push({
          kind: "drone",
          x: bounds.centerX,
          y: spawnY,
          radius: 15,
          freq: 2.0 + Math.random() * 1.4,
          phase: Math.random() * Math.PI * 2,
          age: 0,
        });
      } else if (roll < 0.84) {
        // Boost pad strip on tunnel floor
        const width = 46;
        const height = 64;
        const safeSpan = Math.max(10, bounds.halfWidth - width * 0.5 - 20);
        this.entities.push({
          kind: "boostPad",
          x: bounds.centerX + (Math.random() * 2 - 1) * safeSpan,
          y: spawnY,
          width,
          height,
          triggered: false,
          age: 0,
        });
      } else {
        // Collectible energy orb or rare shield cell
        const isShield = Math.random() < 0.22;
        const safeSpan = Math.max(10, bounds.halfWidth - 28);
        this.entities.push({
          kind: isShield ? "shield" : "orb",
          x: bounds.centerX + (Math.random() * 2 - 1) * safeSpan,
          y: spawnY,
          radius: 12,
          pulse: 0,
          age: 0,
        });
      }
    }

    checkCollisions(player) {
      const results = {
        hitHazard: false,
        collectedOrb: false,
        collectedShield: false,
        hitBoostPad: false,
        impactX: player.x,
        impactY: player.y,
      };

      for (let i = this.entities.length - 1; i >= 0; i--) {
        const e = this.entities[i];

        if (e.kind === "barrier") {
          const halfW = e.width * 0.5;
          const halfH = e.height * 0.5;
          const closestX = Math.max(e.x - halfW, Math.min(player.x, e.x + halfW));
          const closestY = Math.max(e.y - halfH, Math.min(player.y, e.y + halfH));
          const dx = player.x - closestX;
          const dy = player.y - closestY;

          if (dx * dx + dy * dy < player.radius * player.radius) {
            results.hitHazard = true;
            results.impactX = closestX;
            results.impactY = closestY;
            this.entities.splice(i, 1);
          }
        } else if (e.kind === "drone") {
          const dx = player.x - e.x;
          const dy = player.y - e.y;
          const minDist = player.radius + e.radius - 2;
          if (dx * dx + dy * dy < minDist * minDist) {
            results.hitHazard = true;
            results.impactX = e.x;
            results.impactY = e.y;
            this.entities.splice(i, 1);
          }
        } else if (e.kind === "boostPad") {
          if (
            !e.triggered &&
            Math.abs(player.x - e.x) < e.width * 0.5 + player.radius * 0.5 &&
            Math.abs(player.y - e.y) < e.height * 0.5 + player.radius * 0.5
          ) {
            e.triggered = true;
            results.hitBoostPad = true;
          }
        } else if (e.kind === "orb" || e.kind === "shield") {
          const dx = player.x - e.x;
          const dy = player.y - e.y;
          const minDist = player.radius + e.radius + 4;
          if (dx * dx + dy * dy < minDist * minDist) {
            if (e.kind === "shield") results.collectedShield = true;
            else results.collectedOrb = true;
            results.impactX = e.x;
            results.impactY = e.y;
            this.entities.splice(i, 1);
          }
        }
      }

      return results;
    }

    render(ctx, lighting = null, player = null) {
      for (const e of this.entities) {
        const visibility = lighting ? lighting.getEntityVisibility(e, player) : 1;
        if (e.kind === "boostPad") this._drawBoostPad(ctx, e, visibility);
        else if (e.kind === "barrier") this._drawBarrier(ctx, e, visibility);
        else if (e.kind === "drone") this._drawDrone(ctx, e, visibility);
        else if (e.kind === "orb" || e.kind === "shield") this._drawPickup(ctx, e, visibility);
      }
    }

    renderEmissiveHints(ctx, lighting = null, player = null) {
      // Keeps important gameplay objects identifiable even inside dark visibility zones
      ctx.save();
      for (const e of this.entities) {
        const visibility = lighting ? lighting.getEntityVisibility(e, player) : 1;
        ctx.globalAlpha = 0.42 + visibility * 0.48;

        if (e.kind === "barrier") {
          ctx.fillStyle = "#ff7894";
          ctx.fillRect(e.x - e.width * 0.28, e.y - 1.5, e.width * 0.56, 3);
        } else if (e.kind === "drone") {
          ctx.fillStyle = COLORS.amber;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 3.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.kind === "boostPad") {
          ctx.strokeStyle = COLORS.wallCyan;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(e.x - 10, e.y + 4);
          ctx.lineTo(e.x, e.y - 5);
          ctx.lineTo(e.x + 10, e.y + 4);
          ctx.stroke();
        } else if (e.kind === "orb" || e.kind === "shield") {
          ctx.fillStyle = e.kind === "shield" ? COLORS.wallMagenta : "#ffffff";
          ctx.beginPath();
          ctx.arc(e.x, e.y, 3.2, 0, Math.PI * 2);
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
      ctx.shadowBlur = 14 * visibility;
      ctx.fillStyle = "rgba(255, 59, 92, 0.24)";
      ctx.strokeStyle = COLORS.danger;
      ctx.lineWidth = 2.2;

      ctx.beginPath();
      ctx.roundRect(x, y, e.width, e.height, 6);
      ctx.fill();
      ctx.stroke();

      // Inner hazard core stripe
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff9bb0";
      ctx.fillRect(x + 8, e.y - 2, e.width - 16, 4);
      ctx.restore();
    }

    _drawDrone(ctx, e, visibility = 1) {
      ctx.save();
      ctx.globalAlpha = visibility;
      ctx.translate(e.x, e.y);
      ctx.rotate(e.age * 3.2);

      ctx.shadowColor = COLORS.amber;
      ctx.shadowBlur = 16 * visibility;
      ctx.fillStyle = "rgba(255, 184, 0, 0.22)";
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 2.4;

      const r = e.radius;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawBoostPad(ctx, e, visibility = 1) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.globalAlpha = (e.triggered ? 0.35 : 0.85) * visibility;
      ctx.strokeStyle = COLORS.wallCyan;
      ctx.shadowColor = COLORS.wallCyan;
      ctx.shadowBlur = 10 * visibility;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let row = -1; row <= 1; row++) {
        const cy = row * 16;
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
      const color = isShield ? COLORS.wallMagenta : COLORS.wallCyan;
      const r = e.radius + (e.pulse || 0) * 0.4;

      ctx.globalAlpha = visibility;
      ctx.shadowColor = color;
      ctx.shadowBlur = 16 * visibility;
      ctx.fillStyle = isShield ? "rgba(255, 42, 133, 0.24)" : "rgba(0, 240, 255, 0.24)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;

      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(e.x, e.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  TG.ObstacleManager = ObstacleManager;
})(window.TunnelGame);
