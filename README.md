# NEON TUNNEL // 2D Tunnel Racing Game

A modular, pure 2D HTML5 Canvas tunnel racing game featuring five handcrafted progressive campaign levels plus an unlockable Hyper reflex mode, dynamic offscreen lightmap lighting, SAT polygon/circle sprite collision detection, procedural Web Audio synthesis, persistent progression, and zero external dependencies.

## Features

- **5-Level Campaign Progression & Unlocking**:
  - **Level 1 — Training Corridor** (`500 m`, Beginner): Wide corridor (`245–185`), gentle curves, onboarding guidance, 4 shields, objective: `5` energy orbs.
  - **Level 2 — Blackout Sector** (`900 m`, Challenging): Amber & violet tunnel, scrolling darkness sections (`blackoutIntensity`), moving barriers, pulse mines, and Super-Cores, objective: `8` energy.
  - **Level 3 — Cryo-Plasma Core** (`1250 m`, Medium): Emerald & cyan tunnel, 3 cycling lighting zones (`CRYO-BRIGHT`, `SHADOW DRIFT`, `PLASMA OVERLOAD`), glowing spires, timed surges, objective: `12` energy & `42s` par bonus.
  - **Level 4 — Solar Forge** (`1450 m`, Moderately Challenging): Crimson & gold tunnel with diamond floor inlays, thermal `EMBER GLOW` / `ECLIPSE` cycles, forge pincers, thermal slaloms, reactor gauntlets, and Prism Orbs, objective: `14` energy & `4` close calls.
  - **Level 5 — Aurora Sanctuary** (`1600 m`, Easy–Medium): Ice-blue & rose midnight corridor with drifting aurora curtains, smooth `AURORA FLOW` lighting waves, 4 shields, Sanctuary Chorus & Boost Lanes, culminating in a **Final Victory Sequence** (autopilot glide, aurora fireworks, campaign fanfare), objective: `16` energy & `3` boost pads.
  - **Bonus Hyper Mode** (`2500 m`, Unlockable on Campaign Completion): Extreme reflex gauntlet unlocked after conquering Level 5.
- **Dynamic 2D Lighting System**: Offscreen Canvas lightmap (`destination-out` light carving + additive bloom overlays), player headlight cone, entity illumination reveals, cached radial light-stamp blitting, and collectible flash pulses.
- **2D Sprite Physics & SAT Collision**: Forward-swept Delta Interceptor craft with bank-compressed convex hull hitbox tested against barrier, gate, octagon block, diamond spire, and circular hazard/pickup geometry.
- **Real-Time HUD & Persistent Telemetry**: Live score (`6`-digit readout + combo multiplier), current level indicator, distance & progress bar, energy counter, speed (`km/h`), boost gauge, dynamic shield pips, contextual objective strip, and `localStorage` persistence for both high score and level unlocks/ranks.
- **Complete Overlay Flow**: Interactive Main Menu & Level Selection (`OPEN` / `LOCKED` / `✓ RANK`), Warp Transition corridors, Pause (`P` / `Esc`) with Resume & Restart, contextual Game Over, and Level/Campaign Victory screens.
- **Procedural Web Audio SFX**: Zero-asset synthesized audio for boost pads, orb/prism pickups, near misses, lighting zone shifts, shield impacts, warp transitions, and victory fanfares with persistent mute toggle (`M`).

## Technical Stack

- **Core**: Vanilla JavaScript (`ES6+`, modular IIFE namespace `window.TunnelGame`), HTML5 Canvas 2D API, CSS3 custom properties & Grid/Flexbox overlays.
- **Audio & Storage**: Web Audio API (`AudioContext` oscillators & gain envelopes), browser `localStorage`.
- **Architecture**: No bundlers, frameworks, or external runtime dependencies — loads cleanly via `<script defer>`.

## Project Structure

```text
2D-Tunnel-Racing-Game/
├── index.html                 # Stage viewport, live HUD, objective bar, and overlay screens
├── style.css                  # Cyberpunk neon styling, HUD meters, card grids, and responsive rules
├── main.js                    # DOMContentLoaded entry point initializing TunnelGame
├── README.md                  # Project documentation and setup guide
├── assets/
│   ├── images/                # SVG interceptor emblem and favicon
│   └── audio/                 # Optional audio assets directory (procedural synth active)
└── components/
    ├── config.js              # Canvas constants, color palette, 5+1 level presets, & progression rules
    ├── audio.js               # Procedural Web Audio synthesizer (pickups, near misses, zones, fanfares)
    ├── input.js               # Keyboard, touch-pad hold, focus-loss reset, and lane-step manager
    ├── particles.js           # Theme-aware star streaks, thruster exhaust, burst & firework pools
    ├── tunnel.js              # Procedural winding tunnel slices, floor markings, themes & exit gates
    ├── collision.js           # Broad-phase AABB & SAT polygon/circle intersection utilities
    ├── obstacles.js           # Level-themed hazard/pickup spawners, animations & emissive hints
    ├── playerSprite.js        # Procedural Delta Interceptor hull, glow, thrusters & shield aura
    ├── player.js              # Craft steering inertia, lane snapping, boost gauge & wall clamping
    ├── lighting.js            # Offscreen 2D lightmap, cached light stamp, shadow bands & bloom
    ├── hud.js                 # HUD telemetry, unlock/rank persistence & screen state controller
    └── game.js                # Main requestAnimationFrame loop, scoring & campaign state machine
```

## Controls

| Action | Input |
| :--- | :--- |
| **Steer Left / Right** | `A` / `D` or `←` / `→` (or on-screen touch pads) |
| **Quick Lane Step** | `Q` / `E` |
| **Boost** | `Space`, `W`, or `↑` (or `BOOST` touch pad) |
| **Brake** | `S` or `↓` |
| **Pause / Resume** | `P` or `Esc` |
| **Mute / Unmute SFX** | `M` |
| **Start / Advance / Retry** | `Enter` (or overlay action buttons) |

## Execution Instructions

No build step or package installation is required:

1. **Direct Browser Launch**:
   - Open [index.html](index.html) directly in any modern desktop or mobile browser (Chrome, Edge, Firefox, Safari).
2. **Local Static Server (Optional)**:
   ```bash
   python -m http.server 8080
   ```
   Then visit `http://localhost:8080` in your browser.
