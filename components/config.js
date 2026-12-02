/**
 * Global namespace and central configuration for Neon Tunnel 2D.
 * Keeping constants and presets here makes tuning and extending straightforward.
 */
window.TunnelGame = window.TunnelGame || {};

window.TunnelGame.CONFIG = {
  CANVAS_WIDTH: 900,
  CANVAS_HEIGHT: 720,
  MAX_DPR: 2,
  STORAGE_KEY_BEST: "neon_tunnel_best_score_v1",

  TIMING: {
    maxDeltaSeconds: 0.05,
    minDeltaSeconds: 0.001,
    fixedStepSeconds: 1 / 60,
  },

  STATES: {
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    GAME_OVER: "GAME_OVER",
    VICTORY: "VICTORY",
  },

  COLORS: {
    voidBg: "#040711",
    tunnelFloor: "#070d1e",
    tunnelCenterLine: "rgba(0, 240, 255, 0.12)",
    tunnelRib: "rgba(0, 240, 255, 0.09)",
    wallCyan: "#00f0ff",
    wallMagenta: "#ff2a85",
    amber: "#ffb800",
    danger: "#ff3b5c",
    white: "#ffffff",
  },

  DIFFICULTIES: {
    cruise: {
      label: "CRUISE",
      baseSpeed: 340,
      maxSpeed: 680,
      speedRamp: 5.5,
      startHalfWidth: 235,
      minHalfWidth: 145,
      spawnInterval: 1.05,
      minSpawnInterval: 0.56,
      maxShields: 4,
      targetDistance: 1200,
      scoreMultiplier: 1.0,
    },
    overdrive: {
      label: "OVERDRIVE",
      baseSpeed: 420,
      maxSpeed: 840,
      speedRamp: 7.5,
      startHalfWidth: 215,
      minHalfWidth: 122,
      spawnInterval: 0.88,
      minSpawnInterval: 0.42,
      maxShields: 3,
      targetDistance: 1800,
      scoreMultiplier: 1.35,
    },
    hyper: {
      label: "HYPER",
      baseSpeed: 500,
      maxSpeed: 980,
      speedRamp: 9.8,
      startHalfWidth: 195,
      minHalfWidth: 105,
      spawnInterval: 0.72,
      minSpawnInterval: 0.34,
      maxShields: 2,
      targetDistance: 2500,
      scoreMultiplier: 1.8,
    },
  },

  PLAYER: {
    yRatio: 0.81,
    width: 42,
    height: 48,
    radius: 16,
    maxSteerSpeed: 500,
    steerAccel: 3400,
    counterSteerMultiplier: 1.85,
    steerFriction: 14.5,
    laneSnapStiffness: 14,
    maxBankAngle: 0.38,
    boostSpeedMultiplier: 1.42,
    brakeSpeedMultiplier: 0.72,
    boostDrainRate: 36,
    boostRegenRate: 18,
    invulnDuration: 1.35,
    animation: {
      hoverSpeed: 5.2,
      hoverAmplitude: 1.8,
      pulseSpeed: 4.5,
      thrusterFlickerSpeed: 28,
      beaconPulseSpeed: 6.5,
    },
    spriteColors: {
      hullTop: "#174273",
      hullBottom: "#0a1c38",
      hullOutline: "#5cf6ff",
      noseHighlight: "#ffffff",
      wingAccent: "#ff2a85",
      cockpitCore: "#ffffff",
      cockpitGlow: "#00f0ff",
      thrusterNormal: "#00f0ff",
      thrusterBoost: "#ff2a85",
      underglowNormal: "rgba(0, 240, 255, 0.32)",
      underglowBoost: "rgba(255, 42, 133, 0.42)",
    },
  },

  TUNNEL: {
    segmentHeight: 16,
    edgeMargin: 64,
    narrowRatePerMeter: 0.032,
    laneCount: 3,
    wallPadding: 3,
  },
};
