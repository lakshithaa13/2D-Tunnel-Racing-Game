/**
 * 2D futuristic sprite renderer for the player racing craft.
 * Encapsulates hull geometry, high-contrast glow layers, and procedural animations.
 */
(function (TG) {
  const { PLAYER } = TG.CONFIG;

  class PlayerSprite {
    constructor(width = PLAYER.width, height = PLAYER.height) {
      this.width = width;
      this.height = height;
      this.colors = PLAYER.spriteColors;
      this.anim = PLAYER.animation;
    }

    render(ctx, state) {
      const {
        x,
        y,
        bankAngle,
        animTime,
        boosting,
        braking,
        invulnTimer,
        damageFlashTimer = 0,
        shields,
        radius,
      } = state;

      // Invulnerability blink feedback (skip blinking during initial red impact flash)
      if (
        damageFlashTimer <= 0 &&
        invulnTimer > 0 &&
        Math.floor(invulnTimer * 18) % 2 === 0
      ) {
        return;
      }

      const hoverOffsetY = Math.sin(animTime * this.anim.hoverSpeed) * this.anim.hoverAmplitude;
      const pulse = 1 + Math.sin(animTime * this.anim.pulseSpeed) * 0.025;
      const bankCompressX = 1 - Math.abs(bankAngle) * 0.22;

      const halfW = this.width * 0.5;
      const halfH = this.height * 0.5;

      ctx.save();
      ctx.translate(x, y + hoverOffsetY);

      // High-contrast ambient halo so craft stays clearly visible against dark tunnel floor
      this._drawUnderglow(ctx, halfW, halfH, boosting, pulse);

      ctx.rotate(bankAngle);
      ctx.scale(bankCompressX * pulse, pulse);

      // Animated twin + center plasma thrusters
      this._drawThrusters(ctx, halfW, halfH, animTime, boosting, braking);

      // Main futuristic interceptor hull
      this._drawHull(ctx, halfW, halfH, boosting);

      // Swept energy vanes and pulsing wingtip beacons
      this._drawAccentsAndBeacons(ctx, halfW, halfH, animTime, boosting);

      // Luminous cockpit canopy
      this._drawCockpit(ctx, halfW, halfH, boosting);

      // Shield / invulnerability aura
      if (invulnTimer > 0 || shields > 0) {
        this._drawShieldAura(ctx, radius, animTime, invulnTimer > 0, boosting);
      }

      // Brief high-contrast crimson impact flare on collision
      if (damageFlashTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.75, damageFlashTimer * 3);
        ctx.fillStyle = "#ff3b5c";
        ctx.beginPath();
        ctx.arc(0, 0, radius + 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    _drawUnderglow(ctx, halfW, halfH, boosting, pulse) {
      const glowRadius = Math.max(halfW, halfH) * (boosting ? 1.85 : 1.55) * pulse;
      const grad = ctx.createRadialGradient(0, 2, 4, 0, 2, glowRadius);
      grad.addColorStop(
        0,
        boosting ? this.colors.underglowBoost : this.colors.underglowNormal
      );
      grad.addColorStop(0.55, "rgba(0, 240, 255, 0.10)");
      grad.addColorStop(1, "rgba(0, 240, 255, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 2, glowRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawThrusters(ctx, halfW, halfH, animTime, boosting, braking) {
      const flicker =
        0.85 + Math.sin(animTime * this.anim.thrusterFlickerSpeed) * 0.15;
      const baseLen = braking ? 9 : boosting ? 32 : 17;
      const mainLen = baseLen * flicker;
      const sideLen = mainLen * 0.68;

      const outerColor = boosting
        ? this.colors.thrusterBoost
        : this.colors.thrusterNormal;

      ctx.save();
      ctx.shadowColor = outerColor;
      ctx.shadowBlur = boosting ? 20 : 12;

      // Left & right secondary engine cones
      const wingEngineX = halfW * 0.42;
      const wingEngineY = halfH * 0.66;
      for (const dir of [-1, 1]) {
        ctx.fillStyle = outerColor;
        ctx.beginPath();
        ctx.moveTo(dir * (wingEngineX - 3.5), wingEngineY);
        ctx.lineTo(dir * wingEngineX, wingEngineY + sideLen);
        ctx.lineTo(dir * (wingEngineX + 3.5), wingEngineY);
        ctx.closePath();
        ctx.fill();
      }

      // Central main plasma plume
      ctx.fillStyle = outerColor;
      ctx.beginPath();
      ctx.moveTo(-7, halfH * 0.68);
      ctx.lineTo(0, halfH * 0.68 + mainLen);
      ctx.lineTo(7, halfH * 0.68);
      ctx.closePath();
      ctx.fill();

      // White-hot inner core flame
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(-3.2, halfH * 0.68);
      ctx.lineTo(0, halfH * 0.68 + mainLen * 0.55);
      ctx.lineTo(3.2, halfH * 0.68);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawHull(ctx, halfW, halfH, boosting) {
      const hullGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
      hullGrad.addColorStop(0, this.colors.hullTop);
      hullGrad.addColorStop(1, this.colors.hullBottom);

      ctx.save();
      ctx.shadowColor = boosting
        ? this.colors.thrusterBoost
        : this.colors.thrusterNormal;
      ctx.shadowBlur = boosting ? 20 : 14;
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = this.colors.hullOutline;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";

      // Sleek forward-swept delta interceptor silhouette
      ctx.beginPath();
      ctx.moveTo(0, -halfH);
      ctx.lineTo(halfW * 0.42, -halfH * 0.18);
      ctx.lineTo(halfW, halfH * 0.58);
      ctx.lineTo(halfW * 0.52, halfH * 0.48);
      ctx.lineTo(halfW * 0.32, halfH * 0.72);
      ctx.lineTo(0, halfH * 0.54);
      ctx.lineTo(-halfW * 0.32, halfH * 0.72);
      ctx.lineTo(-halfW * 0.52, halfH * 0.48);
      ctx.lineTo(-halfW, halfH * 0.58);
      ctx.lineTo(-halfW * 0.42, -halfH * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright nose leading-edge highlight for instant dark-background contrast
      ctx.shadowBlur = 0;
      ctx.strokeStyle = this.colors.noseHighlight;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-halfW * 0.24, -halfH * 0.48);
      ctx.lineTo(0, -halfH + 1);
      ctx.lineTo(halfW * 0.24, -halfH * 0.48);
      ctx.stroke();

      ctx.restore();
    }

    _drawAccentsAndBeacons(ctx, halfW, halfH, animTime, boosting) {
      ctx.save();
      ctx.strokeStyle = this.colors.wingAccent;
      ctx.shadowColor = this.colors.wingAccent;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 1.7;

      // Inner swept energy vanes
      ctx.beginPath();
      ctx.moveTo(0, -halfH * 0.42);
      ctx.lineTo(halfW * 0.58, halfH * 0.36);
      ctx.lineTo(0, halfH * 0.18);
      ctx.lineTo(-halfW * 0.58, halfH * 0.36);
      ctx.closePath();
      ctx.stroke();

      // Pulsing wingtip navigation lights
      const beaconAlpha =
        0.55 + 0.45 * Math.sin(animTime * this.anim.beaconPulseSpeed);
      ctx.globalAlpha = beaconAlpha;
      ctx.fillStyle = boosting ? "#ffffff" : this.colors.wingAccent;

      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(dir * (halfW - 1.5), halfH * 0.56, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _drawCockpit(ctx, halfW, halfH, boosting) {
      ctx.save();
      ctx.shadowColor = boosting
        ? this.colors.wingAccent
        : this.colors.cockpitGlow;
      ctx.shadowBlur = 12;

      const canopyGrad = ctx.createLinearGradient(0, -halfH * 0.48, 0, halfH * 0.15);
      canopyGrad.addColorStop(0, this.colors.cockpitCore);
      canopyGrad.addColorStop(1, this.colors.cockpitGlow);

      ctx.fillStyle = canopyGrad;
      ctx.beginPath();
      ctx.moveTo(0, -halfH * 0.48);
      ctx.lineTo(halfW * 0.2, -halfH * 0.02);
      ctx.lineTo(0, halfH * 0.16);
      ctx.lineTo(-halfW * 0.2, -halfH * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawShieldAura(ctx, radius, animTime, isInvuln, boosting) {
      ctx.save();
      if (isInvuln) {
        ctx.rotate(animTime * 4.5);
        ctx.strokeStyle = "rgba(255, 42, 133, 0.85)";
        ctx.shadowColor = this.colors.wingAccent;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, radius + 11, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Subtle perimeter shield shimmer so player footprint remains unmistakable
        const alpha = boosting ? 0.26 : 0.14;
        ctx.strokeStyle = `rgba(92, 246, 255, ${alpha})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 9, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  TG.PlayerSprite = PlayerSprite;
})(window.TunnelGame);
