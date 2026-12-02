<<<<<<< HEAD
# NEON TUNNEL // 2D Tunnel Racing Game

A modular, pure 2D HTML5 Canvas tunnel racing game featuring a dark futuristic interface, procedural winding corridors, boost pads, patrol drones, and synthesized Web Audio sound effects. Built with zero 3D engines or external dependencies.

## Project Structure

```text
2D-Tunnel-Racing-Game/
├── index.html             # Viewport, HUD, and overlay screens (Title, Pause, Game Over)
├── style.css              # Dark futuristic styling, neon glow effects, responsive layout
├── main.js                # Entry point initializing the game loop
├── assets/
│   ├── images/            # SVG ship emblem and favicon
│   └── audio/             # Audio directory (procedural Web Audio used by default)
└── components/
    ├── config.js          # Constants, difficulty presets, palette, and state enums
    ├── audio.js           # Procedural Web Audio API sound effects & mute state
    ├── input.js           # Keyboard and touch/pointer input manager
    ├── particles.js       # Speed streaks, thruster exhaust, and impact particle bursts
    ├── tunnel.js          # Procedural 2D scrolling tunnel generator & renderer
    ├── collision.js       # 2D SAT polygon/circle sprite hitbox intersection helpers
    ├── obstacles.js       # Barriers, electric gates, tunnel blocks, moving hazards & patterns
    ├── playerSprite.js    # 2D futuristic craft sprite geometry, glow effects, and animation
    ├── player.js          # Interceptor positioning, physics, boost gauge, and shields
    ├── lighting.js        # 2D dynamic lightmap, headlight cone, shadow zones, and flashes
    ├── hud.js             # HUD telemetry, overlay transitions, and localStorage high score
    └── game.js            # Core requestAnimationFrame loop and state machine
```

## Controls

- **Steer:** `A` / `D` or `←` / `→`
- **Quick Lane Step:** `Q` / `E`
- **Boost:** `Space`, `W`, or `↑`
- **Brake:** `S` or `↓`
- **Pause / Resume:** `P` or `Esc`
- **Mute / Unmute SFX:** `M`

## Running Locally

Open `index.html` directly in any modern browser, or serve the folder with any static HTTP server.
=======


