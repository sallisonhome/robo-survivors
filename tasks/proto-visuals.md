# 60° arena prototype

Use the same URL with `?render=2d` or `?render=3d` (default here). Both
play the full game, not a scripted wave. No gameplay, control, score,
network or rules changes. Mouse aim would be an optional **MAJOR** proposal
requiring approval, not a feature of either mode.

## Design

A small, local WebGL2 renderer uses four instanced solids, a tiled floor,
directional and rim shading, emissive highlights, moving pools of light
under shots and explosions, and a quarter-resolution bloom pass. The light
pools illuminate the floor, not a per-pixel simulation of light on other
robots. The original 2D canvas draws weapons, projectiles, particles,
text, touch controls, HUD and menus, and owns all pointer input.

I chose custom WebGL2 over Three.js because this fixed camera, four shapes
and two post-processing passes fit in one script without a scene graph,
loader or runtime dependency. The cost is maintaining shader, buffer
and fallback code ourselves. Revisit Three.js if the design needs rigged
animation, authored models, shadows or more camera angles.

Orthographic elevation is 60°. Compensating for vertical foreshortening
keeps ground coordinates identical to 2D; height projects upward by
0.57735 times Z. The camera and controls never rotate. The renderer consumes
the original Prog glitch RNG after chain lightning and decrements hit
flashes as before, including offscreen Progs.

## Performance

Override automatic selection with `&quality=high` (bloom, up to 1.5×),
`&quality=medium` (no bloom, 1×), or `&quality=low` (no bloom, 0.72×).
The arena has a 2.2 MP cap; UI resolution is unchanged. Auto starts high,
dropping a tier if more than 12 of 60 gameplay frames exceed 21 ms
(ignores gaps ≥500 ms). Reload to retry high. No WebGL2, shader failure,
context loss or a rendering exception returns to 2D.

Headless Linux, software graphics, 1280×720 CSS pixels. Mean / p95
requestAnimationFrame intervals in ms over 40 intervals after warmup.
These are static paused scenes including the pause UI, not simulation
benchmarks or hardware phone results. Seed 2701, wave 1 (27 enemies)
versus wave 10 plus 400 extra enemies (521 total), spawn effects cleared.
Offscreen entities count toward population, not necessarily draw calls.

| Browser / DPR | Mode | Wave 1, ms | Wave 10, ms |
|---|---|---:|---:|
| Chromium / 1 | 2d | 16.7 / 16.8 | 16.7 / 16.8 |
| Chromium / 1 | high | 62.5 / 83.4 | 93.7 / 100.1 |
| Chromium / 1 | medium | 31.7 / 50.0 | 66.7 / 83.4 |
| Chromium / 1 | low | 21.7 / 33.3 | 55.0 / 66.8 |
| Chromium / 3 | 2d | 16.7 / 16.7 | 16.7 / 16.8 |
| Chromium / 3 | high | 125.4 / 150.0 | 158.3 / 183.3 |
| Chromium / 3 | medium | 35.8 / 50.0 | 67.9 / 83.3 |
| Chromium / 3 | low | 24.2 / 33.4 | 56.7 / 66.7 |
| WebKit / 1 | 2d | 118.9 / 126.0 | 130.4 / 142.0 |
| WebKit / 1 | high | 69.7 / 73.0 | 77.7 / 94.0 |
| WebKit / 1 | medium | 54.3 / 58.0 | 60.6 / 67.0 |
| WebKit / 1 | low | 51.9 / 58.0 | 56.5 / 61.0 |
| WebKit / 3 | 2d | 497.4 / 520.0 | 506.8 / 536.0 |
| WebKit / 3 | high | 322.3 / 356.0 | 331.4 / 351.0 |
| WebKit / 3 | medium | 275.3 / 298.0 | 281.4 / 305.0 |
| WebKit / 3 | low | 273.7 / 311.0 | 276.5 / 303.0 |

The heavy scene did not reach 60 fps on any 3D tier. Chromium strongly
favored 2D here; WebKit was slower across the board, especially at DPR 3,
and the 3D path actually outpaced 2D there. The low tier saves only world
rendering work, not overlay cost. Do not extrapolate to native Safari.
