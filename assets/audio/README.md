# Audio Assets

Sound effects and synth cues are generated procedurally via the Web Audio API in `components/audio.js` so the game works offline and over `file://` without external audio file dependencies.

If you want to add custom `.mp3` / `.ogg` / `.wav` tracks or sound effects later, place them in this directory (`assets/audio/`) and load them through `TunnelGame.AudioManager`.
