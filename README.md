# Personal Architect 3D — Interactive Walkthrough & Solar Simulator (`v1.8.1`)

An interactive **Three.js + Vite** 3D architectural walkthrough, sunlight simulator, and interior-planning showcase built around a sample 3BHK high-rise apartment (~1600 sqft, Level 10).

## Features
- **Guided Auto Walkthrough (`▶ Auto Tour`):** Smooth 13-waypoint `CatmullRomCurve3` tour across living, balcony, kitchen, utility, hallway, and bedrooms with Play/Pause/Stop, speed control (`0.5×–2.0×`), auto-opening doors, and instant manual takeover on drag/`WASD`/touch.
- **Astronomical Solar Simulator & Walkthrough Sun:** Real-time sun position, shadows, sunrise/noon/sunset times, and seasonal presets (**Mar 21 / Apr 26 Zenith / Jun 21 / Sep 22 / Dec 21**) configured for Bengaluru (`12.97° N, 77.59° E`, editable). Includes a sky-scale moving sun orb, corona, translucent `6a–6p` arc visible through windows & balcony, silky volumetric sunbeam shafts that respond to overhangs and curtains, and a quick **`▶ Sun`** toggle on the Walk Pad.
- **360° Horizon Dome & Haze/Clarity Control:** Seamless 4-plate sky/skyline vista with a real-time GLSL **Atmospheric Haze / Clarity slider (`0%–100%`)** synced to scene fog and sky turbidity.
- **FPS Walkthrough & Mobile AR Controls:** Pointer-lock mouse look, `WASD`/Arrows, crouch (`C`), wall collision, person height slider, multi-touch on-screen Walk Pad, and mobile Gyroscope AR look.
- **Interactive Doors, Curtains & Utility:** Click any door or press `E` to swing doors open/closed (all hallway, bedroom, bathroom, foyer, and utility doors open inward); pleated fabric curtains cast real shadows when closed; detailed sunken utility balcony with double-leaf louvered shaft door.
- **Surface Measure Tool (`M`) & Global Units (`U`):** Click Point A → Point B on any solid 3D surface for 3D distance, horizontal length (`ΔXZ`), and vertical height (`ΔY`) in **`m` / `ft·in` / `cm`**.
- **Dollhouse Pan (`P`), Collapsible HUD & Gallery Wall Art:** Trackpad/touch-friendly panning, auto-translucent HUD while moving, collapsible sections/cards, `? Help` modal (`H`/`?`), procedural abstract wall artwork, and JSON spec export.

## Run Locally
```bash
npm install
npm run dev
```

Build production bundle:
```bash
npm run build
npm run preview
```
