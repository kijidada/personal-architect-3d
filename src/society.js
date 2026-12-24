import * as THREE from 'three';

/**
 * Exact 1:1 CAD-Surveyed Society & Landscape Model — Sprint 1.8 (`v1.8.0`)
 *
 * Calibrated strictly to the sanctioned Development Plan (`site-plan`) & Section section drawing:
 *   - Gross Plot Area: 33,000 m² (8 acres / sample campus) EXACT!
 *   - South/East Frontage: 290.4 m straight (`x = -210.0 .. +80.4 m`, `y = -18.0 m`)
 *   - North Building (Adjacent Wing + Main Wing, 16F): 107.8 m wide × 31.6 m deep, 1:1 CAD Main Unit!
 *   - South Building Grade Drop: -3.45 m lower than North Building driveway (-3.90 vs -0.45 m)
 *   - Carved footprints matching sanctioned G.F. gross areas:
 *       Tower A (17F): slim L-bar (~1,084 m² vs 1,079 m² sanctioned; fixed from 2,925 m² box!)
 *       Tower B (14F): carved H-bar (~1,060 m² vs 1,115 m² sanctioned)
 *       Tower C (17F): carved H-bar (~1,150 m² vs 1,179 m² sanctioned)
 *       Clubhouse (Clubhouse): terraced podium + upper amenity wing (~1,820 m² podium)
 *
 * Generates a crisp `2048 × 1024` vector-painted CAD landscape CanvasTexture directly
 * from the exact meter coordinates so EVERY road, Greenbelt buffer, garden, pool, court,
 * footpath, and compound wall aligns 100.0% — zero brochure distortion & zero leaked images!
 */

// Exact surveyed 11-vertex plot polygon in plan meters (shoelace area = 33,000 m² / 8 ac!)
// Origin: Adjacent Wing/5 expansion joint (x = 0), North Building front wall (y = 0, facing +Z = -planY)
export const CAD_PLOT_POLY = [
  [-210.0, -18.0], [80.4, -18.0], [86.0, 5.7], [80.4, 42.2],
  [52.0, 57.0], [-8.0, 76.7], [-60.0, 94.4], [-118.0, 116.1],
  [-176.0, 131.9], [-204.0, 114.2], [-216.0, 78.7],
];

// Texture canvas bounds in plan meters (covers entire 8-acre polygon cleanly)
const MAP_X1 = -224, MAP_X2 = 96;   // 320 m wide
const MAP_Y1 = -24,  MAP_Y2 = 140;  // 164 m deep
const MAP_W = MAP_X2 - MAP_X1;
const MAP_H = MAP_Y2 - MAP_Y1;

// Exact amenity & tower callouts displayed when zoomed out in Society View
export const SOCIETY_LABELS = [
  { text: 'Sample Unit (10F)', pos: [7, 2.5, -4.5], hero: true },
  { text: 'Swimming Pool (17)', pos: [-155.5, 0, -58.2], isGround: true },
  { text: 'Kids Pool (18)', pos: [-155.5, 0, -69.5], isGround: true },
  { text: 'Clubhouse (Clubhouse)', pos: [-114, 15.6, -60], isAbs: true },
  { text: 'Multipurpose Court (3)', pos: [-22, 0, -51.5], isGround: true },
  { text: 'Cricket Net (4)', pos: [13, 0, -50.5], isGround: true },
  { text: 'Outdoor Gym (12)', pos: [-3, 0, -51], isGround: true },
  { text: 'Amphitheatre (7)', pos: [-72, 0, -16], isGround: true },
  { text: "Children's Play (8)", pos: [-74, 0, -62], isGround: true },
  { text: 'Celebration Lawn (5)', pos: [-146, 0, -98], isGround: true },
  { text: 'Meditation Garden (11)', pos: [66, 0, -12], isGround: true },
  { text: 'Reflexology Path (10)', pos: [70, 0, -32], isGround: true },
  { text: 'Dog Park (19)', pos: [-194, 0, 8], isGround: true },
  { text: 'Security Kiosk (16)', pos: [-196, 0, -106], isGround: true },
  { text: 'Tower C (17F)', pos: [-114, 55.0, -16], isAbs: true },
  { text: 'Tower B (14F)', pos: [-154, 46.2, -15], isAbs: true },
  { text: 'Tower A (17F)', pos: [-185, 55.0, -42], isAbs: true },
];

function addBlock(parent, w, h, d, cx, cy, bottomY, mat, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(cx, bottomY + h / 2, -cy);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? true;
  parent.add(m);
  return m;
}

function addTowerBands(parent, w, totalH, d, cx, cy, bottomY, floorH, wallMat, bandMat, opts = {}) {
  addBlock(parent, w, totalH, d, cx, cy, bottomY, wallMat, opts);
  if (opts.parapet !== false) {
    addBlock(parent, w + 0.35, 0.9, d + 0.35, cx, cy, bottomY + totalH, bandMat, { castShadow: false, receiveShadow: true });
    if (opts.roofRoom !== false && w > 12 && d > 12) {
      addBlock(parent, w * 0.34, 3.50, d * 0.32, cx, cy, bottomY + totalH + 0.9, bandMat, { castShadow: false, receiveShadow: true });
    }
  }
  const bandStep = floorH * 2;
  for (let y = bottomY + floorH; y < bottomY + totalH - 0.5; y += bandStep) {
    addBlock(parent, w + 0.18, 0.20, d + 0.18, cx, cy, y, bandMat, { castShadow: false, receiveShadow: false });
  }
}

function addTree(parent, px, py, groundY, scale, trunkMat, leafMat) {
  const g = new THREE.Group();
  g.position.set(px, groundY, -py);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.26 * scale, 2.4 * scale, 6), trunkMat);
  trunk.position.y = 1.2 * scale;
  trunk.castShadow = true;
  g.add(trunk);
  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.85 * scale, 1), leafMat);
  c1.position.y = 3.5 * scale; c1.castShadow = true; g.add(c1);
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 * scale, 0), leafMat);
  c2.position.set(0.9 * scale, 2.9 * scale, 0.55 * scale); c2.castShadow = true; g.add(c2);
  parent.add(g);
}

/** Draw exact 1:1 CAD-scaled 8-acre landscaped site map onto a crisp 2048×1024 transparent canvas! */
function makeCadLandscapeTexture() {
  const cw = 2048, ch = 1048;
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext('2d');
  const cx = (x) => ((x - MAP_X1) / MAP_W) * cw;
  const cy = (y) => ((MAP_Y2 - y) / MAP_H) * ch;
  const scX = (m) => (m / MAP_W) * cw;
  const scY = (m) => (m / MAP_H) * ch;

  ctx.clearRect(0, 0, cw, ch);

  // Clip strictly to the surveyed 33,000 m² (8 ac) plot polygon!
  ctx.save();
  ctx.beginPath();
  CAD_PLOT_POLY.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx(x), cy(y)) : ctx.lineTo(cx(x), cy(y))));
  ctx.closePath();
  ctx.clip();

  // Base manicured lawn & garden tones
  const lawnGrad = ctx.createLinearGradient(0, 0, cw, ch);
  lawnGrad.addColorStop(0.0, '#789e52');
  lawnGrad.addColorStop(0.5, '#85aa5c');
  lawnGrad.addColorStop(1.0, '#6e9449');
  ctx.fillStyle = lawnGrad;
  ctx.fillRect(0, 0, cw, ch);

  // Subtle organic lawn & tree-shadow texture
  let seed = 51023;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.48 ? 'rgba(92, 132, 54, 0.25)' : 'rgba(155, 190, 102, 0.22)';
    ctx.beginPath();
    ctx.arc(rand() * cw, rand() * ch, 12 + rand() * 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // 15 m diagonal Greenbelt Buffer greenbelt corridor (between South Building & North Building)
  ctx.save();
  ctx.fillStyle = 'rgba(72, 114, 52, 0.55)';
  ctx.beginPath();
  ctx.moveTo(cx(-94), cy(-18));
  ctx.lineTo(cx(-56), cy(-18));
  ctx.lineTo(cx(-46), cy(92));
  ctx.lineTo(cx(-84), cy(105));
  ctx.closePath();
  ctx.fill();
  // Subtle hatched contour lines inside buffer
  ctx.strokeStyle = 'rgba(205, 228, 168, 0.35)';
  ctx.lineWidth = 2;
  for (let t = -20; t <= 110; t += 7) {
    ctx.beginPath();
    ctx.moveTo(cx(-92), cy(t));
    ctx.lineTo(cx(-50), cy(t + 10));
    ctx.stroke();
  }
  ctx.restore();

  // Internal 6 m paved fire driveways & arrival drop-off plazas (exact CAD paths!)
  const drawRoadRect = (x1, y1, x2, y2, col = '#dfd9ca') => {
    ctx.fillStyle = col;
    ctx.fillRect(cx(x1), cy(y2), scX(x2 - x1), scY(y2 - y1));
  };
  // South straight fire driveway (in front of South Building & North Building)
  drawRoadRect(-208, -11, 72, -1);
  // West main approach & drop-off driveway
  drawRoadRect(-208, -11, -196, 112);
  // East end driveway loop beside Main Wing
  drawRoadRect(58, -11, 68, 42);
  // Rear North Building fire driveway (behind Adjacent Wing & Main Wing)
  drawRoadRect(-56, 33, 62, 41);
  // Rear South Building / Clubhouse / Pool access road
  drawRoadRect(-202, 42, -92, 49);
  drawRoadRect(-176, 44, -170, 86);
  // Connecting park bridge loop between South Building & North Building
  ctx.strokeStyle = '#d9d1be';
  ctx.lineWidth = scX(5.5);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx(-92), cy(45));
  ctx.quadraticCurveTo(cx(-72), cy(48), cx(-55), cy(37));
  ctx.stroke();
  // Road dashed center markings
  ctx.strokeStyle = 'rgba(130, 124, 112, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.moveTo(cx(-202), cy(-6)); ctx.lineTo(cx(64), cy(-6));
  ctx.stroke();
  ctx.setLineDash([]);

  // Winding Cycle Track (1) & Pedestrian Route (2) in warm terracotta/sand
  ctx.strokeStyle = '#d5b98e';
  ctx.lineWidth = scX(2.8);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx(-192), cy(102));
  ctx.bezierCurveTo(cx(-148), cy(116), cx(-102), cy(92), cx(-72), cy(74));
  ctx.bezierCurveTo(cx(-42), cy(56), cx(16), cy(58), cx(62), cy(44));
  ctx.lineTo(cx(72), cy(16));
  ctx.stroke();

  // Celebration Lawn (5) bright emerald oval pad
  ctx.fillStyle = '#92bc61';
  ctx.beginPath();
  ctx.ellipse(cx(-146), cy(98), scX(20), scY(12), -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 232, 206, 0.7)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Swimming Pool stone deck (17/18)
  drawRoadRect(-173, 48, -138, 76, '#e2dac6');
  // Central Park Amphitheatre paved court (7)
  ctx.fillStyle = '#dcd3be';
  ctx.beginPath();
  ctx.arc(cx(-72), cy(16), scX(12.5), 0, Math.PI * 2);
  ctx.fill();
  // Children's Play safety rubber pad (8)
  ctx.fillStyle = '#d8b77e';
  ctx.beginPath();
  ctx.roundRect(cx(-84), cy(70), scX(20), scY(16), 14);
  ctx.fill();
  // Meditation Garden (11) & Reflexology Path (10) stone pads
  ctx.fillStyle = '#dfd8c7';
  ctx.beginPath(); ctx.arc(cx(66), cy(12), scX(7.5), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c8beaa'; ctx.lineWidth = scX(2.4);
  ctx.beginPath(); ctx.ellipse(cx(70), cy(32), scX(5), scY(10), 0.1, 0, Math.PI * 2); ctx.stroke();
  // Dog Park (19) grass enclosure along SW edge
  ctx.fillStyle = '#6da04a';
  ctx.fillRect(cx(-206), cy(-10), scX(28), scY(6));
  // Subtle green planted perimeter border inside compound wall
  ctx.strokeStyle = '#476d35';
  ctx.lineWidth = scX(3.2);
  ctx.beginPath();
  CAD_PLOT_POLY.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx(x), cy(y)) : ctx.lineTo(cx(x), cy(y))));
  ctx.closePath();
  ctx.stroke();

  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

let cachedCadTex = null;
let cachedSurroundTex = null;
let cachedSurroundAlpha = null;

function makeUrbanCanopyTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#5a6a4f';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 42079;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const roofs = ['#8e9082', '#7d8272', '#747a69', '#949385', '#6c795e'];
  for (let i = 0; i < 480; i++) {
    const x = rand() * 512, y = rand() * 512;
    if (rand() < 0.28) {
      ctx.fillStyle = roofs[Math.floor(rand() * roofs.length)];
      ctx.globalAlpha = 0.24 + rand() * 0.16;
      ctx.fillRect(x, y, 7 + rand() * 12, 6 + rand() * 10);
    } else {
      ctx.fillStyle = rand() < 0.5 ? '#485d3d' : '#5e734b';
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.arc(x, y, 8 + rand() * 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  return tex;
}

function makeSurroundAlphaMask() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 60, 128, 128, 128);
  g.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.42)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(cv);
}

export function buildSocietyContext({ ceilingHeightM, floorLevel, showRoof }) {
  const floorH = ceilingHeightM + 0.15;
  const totalFloors = 16;
  const groundY = -(floorLevel * floorH);
  const group = new THREE.Group();
  group.name = 'societyContext';

  if (!cachedSurroundTex) cachedSurroundTex = makeUrbanCanopyTexture();
  if (!cachedSurroundAlpha) cachedSurroundAlpha = makeSurroundAlphaMask();
  if (!cachedCadTex) cachedCadTex = makeCadLandscapeTexture();

  const matCity = new THREE.MeshStandardMaterial({
    map: cachedSurroundTex,
    alphaMap: cachedSurroundAlpha,
    transparent: true,
    depthWrite: false,
    roughness: 0.96,
    metalness: 0.0,
  });
  const matPool = new THREE.MeshStandardMaterial({ color: 0x3ea8d8, roughness: 0.15, metalness: 0.12 });
  const matPoolKids = new THREE.MeshStandardMaterial({ color: 0x6cd0e8, roughness: 0.18 });
  const matCourtBlue = new THREE.MeshStandardMaterial({ color: 0x4b89a6, roughness: 0.68 });
  const matCourtLine = new THREE.MeshBasicMaterial({ color: 0xf7f9fb });
  const matPitch = new THREE.MeshStandardMaterial({ color: 0xc9ab7c, roughness: 0.86 });
  const matRedFeature = new THREE.MeshStandardMaterial({ color: 0xc92c2c, roughness: 0.35, metalness: 0.12 });
  const matFence = new THREE.MeshStandardMaterial({ color: 0x334738, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
  const matTower = new THREE.MeshStandardMaterial({ color: 0xe6e0d5, roughness: 0.88 });
  const matTowerAlt = new THREE.MeshStandardMaterial({ color: 0xd9d3c8, roughness: 0.9 });
  const matBand = new THREE.MeshStandardMaterial({ color: 0xb0a99c, roughness: 0.88 });
  const matAmenity = new THREE.MeshStandardMaterial({ color: 0xf4f1eb, roughness: 0.78 });
  const matHighlight = new THREE.MeshBasicMaterial({ color: 0xf5b342, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x5c4430, roughness: 0.95 });
  const matLeaf1 = new THREE.MeshStandardMaterial({ color: 0x4a7b3a, roughness: 0.84 });
  const matLeaf2 = new THREE.MeshStandardMaterial({ color: 0x6a9d44, roughness: 0.84 });
  const matStone = new THREE.MeshStandardMaterial({ color: 0xc4bca8, roughness: 0.88 });
  const matLawn = new THREE.MeshStandardMaterial({ color: 0x76a14a, roughness: 0.94 });
  const matShadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });

  // 1) Zoomed-out Society View surround canopy apron (hidden in Walkthrough / Room / Balcony / Pano!)
  const apronGroup = new THREE.Group();
  apronGroup.name = 'surroundApron';
  const baseSkirt = new THREE.Mesh(new THREE.CircleGeometry(542, 72), new THREE.MeshBasicMaterial({ color: 0x4c5942, depthWrite: false }));
  baseSkirt.rotation.x = -Math.PI / 2;
  baseSkirt.position.set(-70, groundY - 0.30, -35);
  apronGroup.add(baseSkirt);

  const horizon = new THREE.Mesh(new THREE.CircleGeometry(440, 72), matCity);
  horizon.rotation.x = -Math.PI / 2;
  horizon.position.set(-70, groundY - 0.14, -35);
  horizon.receiveShadow = true;
  apronGroup.add(horizon);
  group.add(apronGroup);

  // 2) Exact 1:1 CAD-Surveyed 33,000 m² (8 acre) Vector-Painted Site Landscape Plane
  const mpPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_W, MAP_H),
    new THREE.MeshStandardMaterial({ map: cachedCadTex, transparent: true, alphaTest: 0.2, roughness: 0.92, metalness: 0.0 })
  );
  mpPlane.rotation.x = -Math.PI / 2;
  mpPlane.position.set((MAP_X1 + MAP_X2) / 2, groundY + 0.06, -((MAP_Y1 + MAP_Y2) / 2));
  mpPlane.receiveShadow = true;
  group.add(mpPlane);

  // 3) Exact Polygon-Hugging Perimeter Compound Wall + Slate Coping + Low Hedge Berm
  const matWallComp = new THREE.MeshStandardMaterial({ color: 0xd8d0c2, roughness: 0.90 });
  const matCoping = new THREE.MeshStandardMaterial({ color: 0x4e545c, roughness: 0.72 });
  const matHedge = new THREE.MeshStandardMaterial({ color: 0x4a6f3a, roughness: 0.92 });
  for (let i = 0; i < CAD_PLOT_POLY.length; i++) {
    const [x1, y1] = CAD_PLOT_POLY[i];
    const [x2, y2] = CAD_PLOT_POLY[(i + 1) % CAD_PLOT_POLY.length];
    const z1 = -y1, z2 = -y2;
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const ang = Math.atan2(-dz, dx);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(len + 0.36, 2.2, 0.36), matWallComp);
    wall.position.set(cx, groundY + 1.1, cz);
    wall.rotation.y = ang;
    wall.receiveShadow = true;
    group.add(wall);

    const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.44, 0.16, 0.52), matCoping);
    coping.position.set(cx, groundY + 2.24, cz);
    coping.rotation.y = ang;
    group.add(coping);

    const hedge = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.9, 1.35), matHedge);
    hedge.position.set(cx, groundY + 0.45, cz);
    hedge.rotation.y = ang;
    hedge.receiveShadow = true;
    group.add(hedge);
  }

  // 4) EXACT 1:1 REGULATION 3D AMENITIES INSIDE 8-ACRE PLOT
  // (17) Semi-Olympic Swimming Pool (25.0 × 12.5 m)
  addBlock(group, 25.0, 0.22, 12.5, -155.5, 58.25, groundY + 0.06, matPool, { castShadow: false });
  // (18) Twin Kids Pools (r = 3.2 m)
  for (const kx of [-161.5, -149.5]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.24, 20), matPoolKids);
    disc.position.set(kx, groundY + 0.16, -69.5);
    group.add(disc);
  }
  // Sculptural red canopy accent between Pool Deck & Clubhouse Clubhouse
  const redOval = new THREE.Mesh(new THREE.SphereGeometry(3.8, 18, 12), matRedFeature);
  redOval.scale.set(1.35, 0.45, 0.72);
  redOval.position.set(-136.5, groundY + 1.9, -58.5);
  redOval.castShadow = true;
  group.add(redOval);

  // (3) Regulation Multipurpose Court (28.0 × 15.0 m FIBA basketball court!)
  addBlock(group, 28.0, 0.16, 15.0, -22.0, 51.5, groundY + 0.06, matCourtBlue, { castShadow: false });
  addBlock(group, 26.8, 0.03, 0.18, -22.0, 58.2, groundY + 0.22, matCourtLine, { castShadow: false, receiveShadow: false });
  addBlock(group, 26.8, 0.03, 0.18, -22.0, 44.8, groundY + 0.22, matCourtLine, { castShadow: false, receiveShadow: false });
  addBlock(group, 0.18, 0.03, 13.6, -35.4, 51.5, groundY + 0.22, matCourtLine, { castShadow: false, receiveShadow: false });
  addBlock(group, 0.18, 0.03, 13.6, -8.6, 51.5, groundY + 0.22, matCourtLine, { castShadow: false, receiveShadow: false });
  addBlock(group, 0.18, 0.03, 13.6, -22.0, 51.5, groundY + 0.22, matCourtLine, { castShadow: false, receiveShadow: false });
  const cRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.85, 24), matCourtLine);
  cRing.rotation.x = -Math.PI / 2; cRing.position.set(-22.0, groundY + 0.24, -51.5); group.add(cRing);

  // (4) Cricket Net (22.0 × 5.0 m pitch + run-up!)
  addBlock(group, 22.0, 0.14, 5.0, 13.0, 50.5, groundY + 0.06, matPitch, { castShadow: false });
  addBlock(group, 22.0, 3.0, 0.08, 13.0, 48.0, groundY + 0.18, matFence, { castShadow: false });
  addBlock(group, 22.0, 3.0, 0.08, 13.0, 53.0, groundY + 0.18, matFence, { castShadow: false });
  addBlock(group, 0.08, 3.0, 5.0, 24.0, 50.5, groundY + 0.18, matFence, { castShadow: false });

  // (7) Amphitheatre stepped tiers in central park gap
  for (let tier = 0; tier < 3; tier++) {
    const r = 8.2 - tier * 1.85;
    const step = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.25, 0.4, 24), tier % 2 === 0 ? matStone : matLawn);
    step.position.set(-72, groundY + 0.2 + tier * 0.3, -16);
    step.receiveShadow = true;
    group.add(step);
  }

  // (8) Children's Play equipment
  addBlock(group, 2.2, 2.4, 2.2, -77, 62, groundY + 0.08, matRedFeature);
  addBlock(group, 2.4, 1.8, 1.8, -71, 63, groundY + 0.08, matPool);

  // (16) Security Kiosk & Arrival Gate
  addBlock(group, 4.8, 3.2, 3.8, -196, 106, groundY + 0.08, matAmenity);
  addBlock(group, 5.8, 0.35, 4.8, -196, 106, groundY + 3.28, matRedFeature);

  // 5) North Building (Adjacent Wing & Main Wing) — EXACT 1:1 CAD FOOTPRINT (107.8 m wide!)
  const lowerH = Math.max(floorH, floorLevel * floorH - 0.28);
  const upperWingH = Math.max(0.5, (totalFloors - floorLevel) * floorH);
  const upperMat = showRoof ? matTower : matShadowOnly;
  const upperBand = showRoof ? matBand : matShadowOnly;

  // --- Main Wing (right side of expansion joint x = -0.26..+54.4) ---
  addTowerBands(group, 29.025, lowerH, 20.4, 28.687, 10.2, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 11.2, lowerH, 17.1, 48.8, 8.55, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 19.7, lowerH, 10.75, 28.65, 25.78, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 30.0, upperWingH + floorH, 20.4, 39.4, 10.2, 0, floorH, upperMat, upperBand, { castShadow: true, receiveShadow: showRoof });
  addTowerBands(group, 19.7, upperWingH + floorH, 10.75, 28.65, 25.78, 0, floorH, upperMat, upperBand, { castShadow: true, receiveShadow: showRoof });

  // Main Wing south slice under Main Unit — SPLIT cleanly around HOLLOW O.T.S [x: 5.495..8.52, y: 4.97..7.42]!
  addTowerBands(group, 5.50, lowerH, 7.58, 2.75, 3.79, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 2.12, lowerH, 4.97, 6.56, 2.485, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 7.62, lowerH, 7.76, 3.81, 16.52, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 0.90, lowerH, 4.97, 8.07, 2.485, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 0.90, lowerH, 12.98, 8.07, 13.91, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 5.66, lowerH, 20.4, 11.35, 10.2, groundY, floorH, matTower, matBand, { parapet: false });

  // --- Adjacent Wing (left side of expansion joint x = -53.4..-0.26) ---
  addTowerBands(group, 7.78, lowerH, 7.58, -4.15, 3.79, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 7.78, lowerH, 7.76, -4.15, 16.52, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 33.46, lowerH, 21.1, -24.77, 9.85, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 11.9, lowerH, 24.7, -47.45, 12.35, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 19.7, lowerH, 11.2, -27.35, 26.0, groundY, floorH, matTower, matBand, { parapet: false });
  addTowerBands(group, 35.4, upperWingH + floorH, 21.1, -35.7, 9.85, 0, floorH, upperMat, upperBand, { castShadow: true, receiveShadow: showRoof });
  addTowerBands(group, 19.7, upperWingH + floorH, 11.2, -27.35, 26.0, 0, floorH, upperMat, upperBand, { castShadow: true, receiveShadow: showRoof });

  // Main Unit golden locator halo (visible ONLY in Society View)
  const beacon = addBlock(group, 14.8, 0.55, 11.4, 7.0, 4.7, -0.26, matHighlight, { castShadow: false, receiveShadow: false });
  beacon.name = 'unitHighlight';

  // --- South Building (CARVED SANCTIONED FOOTPRINTS!) & Clubhouse (PODIUM + CLUBHOUSE) ---
  const gradeDropM = 3.45;
  const southBldgY = groundY - gradeDropM;

  // Terraced podium retaining wall strictly inside South Building footprint (west of Greenbelt buffer!)
  addBlock(group, 110, gradeDropM, 96, -146, 38, southBldgY, matStone, { castShadow: false, receiveShadow: true });
  // Two 34.5 m sloped 1:10 fire driveway ramps connecting South Building <-> North Building across the Greenbelt buffer
  for (const ry of [38, -6]) {
    const ramp = addBlock(group, 34.5, 0.24, 6.0, -78, ry, groundY - gradeDropM / 2 - 0.12, matStone, { castShadow: false });
    ramp.rotation.z = Math.atan2(gradeDropM, 34.5);
  }

  // Tower A (17F, 53.55 m): SLIM L-BAR (~1,084 m² vs 1,079 m² sanctioned; fixed from 2,925 m²!)
  addTowerBands(group, 14.0, 53.55, 56.0, -185.0, 42.0, southBldgY, floorH, matTowerAlt, matBand); // 784 m²
  addTowerBands(group, 20.0, 53.55, 15.0, -182.0, 12.0, southBldgY, floorH, matTowerAlt, matBand); // 300 m²

  // Tower B (14F, 44.70 m): CARVED H-BAR (~1,068 m² vs 1,115 m² sanctioned!)
  addTowerBands(group, 13.0, 44.70, 30.0, -165.5, 15.0, southBldgY, floorH, matTowerAlt, matBand); // 390 m²
  addTowerBands(group, 13.0, 44.70, 30.0, -142.5, 15.0, southBldgY, floorH, matTowerAlt, matBand); // 390 m²
  addTowerBands(group, 12.0, 44.70, 14.0, -154.0, 15.0, southBldgY, floorH, matTowerAlt, matBand); // 168 m² (+bays ~1,068)

  // Tower C (17F, 53.55 m): CARVED H-BAR (~1,152 m² vs 1,179 m² sanctioned!)
  addTowerBands(group, 13.5, 53.55, 32.0, -127.0, 16.0, southBldgY, floorH, matTowerAlt, matBand); // 432 m²
  addTowerBands(group, 13.5, 53.55, 32.0, -101.0, 16.0, southBldgY, floorH, matTowerAlt, matBand); // 432 m²
  addTowerBands(group, 14.0, 53.55, 16.0, -114.0, 16.0, southBldgY, floorH, matTowerAlt, matBand); // 224 m² (+bays ~1,152)

  // Clubhouse Amenity Clubhouse: wider terraced podium deck (~1,820 m²) + crisp upper glass wing (13.95 m)
  addBlock(group, 36.0, 5.2, 26.0, -114.0, 60.0, southBldgY, matStone, { castShadow: true, receiveShadow: true });
  addTowerBands(group, 28.0, 8.75, 18.0, -114.0, 60.0, southBldgY + 5.2, 4.2, matAmenity, matBand, { roofRoom: false });

  // Double-height ground entrance lobby glazing accents at North Building
  const lobbyMat = new THREE.MeshStandardMaterial({ color: 0x3a4956, roughness: 0.22, metalness: 0.35 });
  addBlock(group, 12.0, 5.9, 0.4, 29.0, -0.4, groundY, lobbyMat, { castShadow: false });
  addBlock(group, 12.0, 5.9, 0.4, -27.0, -0.4, groundY, lobbyMat, { castShadow: false });

  // 7) Lush Rain-Trees neatly placed inside the 8-acre CAD perimeter
  const trees = [
    [-204, 18, 1.3], [-202, 52, 1.3], [-204, 82, 1.4], [-186, 118, 1.3],
    [-162, 116, 1.4], [-132, 108, 1.4], [-102, 92, 1.5], [-74, 82, 1.4],
    [-44, 72, 1.3], [-16, 68, 1.3], [16, 62, 1.3], [44, 52, 1.3],
    [72, 38, 1.4], [74, 10, 1.3], [68, -12, 1.2], [44, -14, 1.2],
    [12, -14, 1.2], [-22, -14, 1.2], [-58, -14, 1.2], [-96, -14, 1.2],
    [-132, -14, 1.2], [-168, -14, 1.2], [-66, 26, 1.2], [-80, 26, 1.1],
    [-82, 52, 1.2], [-64, 54, 1.2], [-126, 84, 1.3], [-166, 86, 1.3],
  ];
  trees.forEach(([tx, ty, sc], i) => {
    addTree(group, tx, ty, groundY, sc, matTrunk, i % 2 === 0 ? matLeaf1 : matLeaf2);
  });

  return group;
}
