import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

import {
  DEFAULT_LOCATION,
  getSunPosition,
  getSunTimes,
  sunToWorldDir,
  formatClock,
  formatShortDate,
  formatISO,
  dateToDayOfYear,
  compassLabel,
  facadeAzimuth,
  computeRoomSunlightWindows,
} from './solar.js';
import {
  ROOMS,
  CAMERA_PRESETS,
  FT_TO_M,
  SANCTIONED_SECTIONS,
  buildUnitSpecExport,
} from './floorplan.js';
import { createMaterialLibrary } from './textures.js';
import { buildFurniture, FURNITURE_CATALOG } from './furniture.js';
import { buildUnit, buildSunPathArc, buildWalkthroughSkySun, createSunbeamShafts } from './builder.js';
import { buildSocietyContext, SOCIETY_LABELS } from './society.js';
import { createHorizonBackdrop } from './horizon.js';
import { createMinimap, createCompass } from './minimap.js';
import { createFPSController } from './walkthrough.js';
import { createMeasureTool, formatLength } from './measure.js';

// ---- Application State ----
const state = {
  mode: 'orbit',         // 'orbit' | 'walk'
  timeHours: 8.0,        // IST decimal hour (default 8 AM shows dramatic ENE morning light!)
  doy: 172,              // Summer Solstice Jun 21
  year: 2026,
  playing: false,
  playSpeed: 1.0,        // Sun animation speed multiplier: 0.5 | 1 | 2
  ceilingFt: Number(SANCTIONED_SECTIONS.clearCeilingFt.toFixed(2)), // Sanctioned 2.80 m / 9.19 ft (2.95 m F2F!)
  floorLevel: 10,        // User's unit is 10F Unit (10 / 16 floors, Elev +29.50 m!)
  showRoof: false,       // Start in Dollhouse view so interior sunlight reads immediately!
  upperSlabShadow: true, // Upper floor slab casts true shadow even in Dollhouse mode
  showContext: true,     // Terraced society, South Building/2/3, hollow court, O.T.S shaft
  showSunPath: true,
  showFurniture: true,
  showLabels: true,
  showDimensions: false,
  interiorLights: false,
  glassRail: false,      // Standard Finish Spec default = MS vertical picket railing
  woodFloor: false,      // Standard Finish Spec default = Vitrified tile across all rooms
  showHorizon: true,     // 360° Bengaluru / North Bengaluru panorama outside windows
  showHorizonLabels: false, // Toggleable landmark identifiers along horizon
  haze: 0.18,            // 0 = crystal clear (sharp distant hills), 1 = misty morning
  autoFadeHud: true,     // Smoothly make HUD translucent while interacting/moving
  panMode: false,        // Left-drag Pan toggle in Dollhouse / Orbit mode
  unitSystem: 'm',       // Global display unit system: 'm' | 'ft'
  doorOpenMap: {},       // Persisted open/close state per door id
  curtainStateMap: { living: 0, bed1: 0, bed2: 0, bed3: 0 }, // 0=open, 1=closed blocking sun
  northPlanDeg: DEFAULT_LOCATION.northPlanDeg, // 120.0° CW from Plan UP
  lat: DEFAULT_LOCATION.lat,
  lon: DEFAULT_LOCATION.lon,
};

// ---- Three.js Scene Setup ----
const wrap = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec5e8);
scene.fog = new THREE.FogExp2(0xc8dcf0, 0.0014);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.08, 1600);
camera.position.set(8.6, 17.8, 13.8);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.appendChild(renderer.domElement);

// Physical Sky Dome (Preetham scattering shader)
const sky = new Sky();
sky.scale.setScalar(1100);
sky.renderOrder = -10;
scene.add(sky);
const skyUniforms = sky.material.uniforms;
skyUniforms['turbidity'].value = 5.5;
skyUniforms['rayleigh'].value = 1.9;
skyUniforms['mieCoefficient'].value = 0.004;
skyUniforms['mieDirectionalG'].value = 0.82;

// Orbit controls (floor-parallel pan enabled for smooth Dollhouse panning!)
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.screenSpacePanning = false;
orbit.panSpeed = 1.05;
orbit.maxPolarAngle = Math.PI * 0.495;
orbit.minDistance = 1.5;
orbit.maxDistance = 360;
orbit.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
orbit.target.set(7.6, 0.8, -4.4);
orbit.update();

// Lighting rig (balanced sky fill + soft indoor bounce so shadowed walls stay airy & readable)
const ambientBounce = new THREE.AmbientLight(0xf6efe4, 0.36);
scene.add(ambientBounce);

const hemiLight = new THREE.HemisphereLight(0xd6e8ff, 0x9b8c76, 0.86);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d6, 3.0);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 95;
const sd = 20;
sunLight.shadow.camera.left = -sd;
sunLight.shadow.camera.right = sd;
sunLight.shadow.camera.top = sd;
sunLight.shadow.camera.bottom = -sd;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.03;
sunLight.target.position.set(7.4, 1.0, -4.0);
scene.add(sunLight);
scene.add(sunLight.target);

// Warm subtle bounce light from O.T.S & open Utility SSE sky court!
const otsFill = new THREE.PointLight(0xd9ecff, 1.5, 10, 1.3);
otsFill.position.set(7.01, 2.4, -6.20);
scene.add(otsFill);

const utilFill = new THREE.PointLight(0xe5f2ff, 1.9, 8.5, 1.3);
utilFill.position.set(7.95, 2.1, -8.80);
scene.add(utilFill);

// Optional warm interior ceiling downlights
const interiorLightGroup = new THREE.Group();
const lightPoints = [
  [12.19, 2.6, -3.1], [12.19, 2.6, -5.9],
  [8.68, 2.6, -1.85], [5.32, 2.6, -1.85],
  [1.82, 2.6, -5.75], [10.65, 2.6, -8.8],
  [13.24, 2.6, -8.17], [7.0, 2.6, -4.31],
];
for (const [x, y, z] of lightPoints) {
  const pl = new THREE.PointLight(0xffdfa8, 4.0, 8.5, 1.5);
  pl.position.set(x, y, z);
  interiorLightGroup.add(pl);
}
interiorLightGroup.visible = state.interiorLights;
scene.add(interiorLightGroup);

// Materials, furniture, horizon backdrop & dynamic unit group
const mats = createMaterialLibrary();
const furnitureGroup = buildFurniture(mats);
scene.add(furnitureGroup);

const horizonBackdrop = createHorizonBackdrop();
scene.add(horizonBackdrop.mesh);

let unitRoot = null;
let societyRoot = null;
let sunArcObj = null;
let walkSkySunObj = null;
let northArrowObj = null;
const sunbeamShafts = createSunbeamShafts();
scene.add(sunbeamShafts.group);
let activeDoors = [];
let activeCurtains = [];
let lastPitchUpdate = '';

function buildNorthArrow3D() {
  const g = new THREE.Group();
  const c = new THREE.Vector3(7.0, 0.25, -4.4);
  const d = sunToWorldDir(0, 0, state.northPlanDeg); // True North unit vector on XZ!
  const len = 13.8;
  const shaftPts = [
    new THREE.Vector3(c.x - d.x * 5.0, c.y, c.z - d.z * 5.0),
    new THREE.Vector3(c.x + d.x * len, c.y, c.z + d.z * len),
  ];
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(shaftPts),
    new THREE.LineBasicMaterial({ color: 0xff5a4f })
  );
  g.add(line);

  // Bold red pointer cone at North tip
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.58, 1.85, 16),
    new THREE.MeshBasicMaterial({ color: 0xff5a4f })
  );
  cone.position.set(c.x + d.x * len, c.y + 0.02, c.z + d.z * len);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(d.x, 0, d.z).normalize());
  g.add(cone);

  // Crisp "N" canvas sprite above arrow tip
  const cv = document.createElement('canvas');
  cv.width = 96; cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ff5a4f';
  ctx.beginPath(); ctx.arc(48, 48, 38, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 52px Segoe UI, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', 48, 52);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  sprite.position.set(c.x + d.x * (len + 2.1), c.y + 0.35, c.z + d.z * (len + 2.1));
  sprite.scale.set(2.3, 2.3, 1);
  g.add(sprite);

  return g;
}

function rebuildGeometry() {
  if (unitRoot) scene.remove(unitRoot);
  if (societyRoot) scene.remove(societyRoot);
  const ceilingHeightM = state.ceilingFt * FT_TO_M;
  unitRoot = buildUnit(
    {
      ceilingHeightM,
      floorLevel: state.floorLevel,
      showRoof: state.showRoof,
      upperSlabShadow: state.upperSlabShadow,
      showContext: state.showContext,
      showFurniture: state.showFurniture,
      glassRail: state.glassRail,
      woodFloor: state.woodFloor,
      doorOpenMap: state.doorOpenMap,
      curtainStateMap: state.curtainStateMap,
    },
    mats,
    furnitureGroup
  );
  scene.add(unitRoot);
  activeDoors = unitRoot.userData.doorRegistry || [];
  activeCurtains = unitRoot.userData.curtainRegistry || [];
  renderDoorChips();
  renderCurtainRoomControls();

  if (state.showContext) {
    societyRoot = buildSocietyContext({
      ceilingHeightM,
      floorLevel: state.floorLevel,
      showRoof: state.showRoof,
    });
    scene.add(societyRoot);
  }

  // Move interior downlights just under ceiling height
  for (const child of interiorLightGroup.children) {
    child.position.y = Math.max(1.8, ceilingHeightM - 0.18);
  }
  otsFill.position.y = Math.max(1.8, ceilingHeightM - 0.25);

  const floorMeta = document.getElementById('floor-meta');
  if (floorMeta) {
    const f2f = ceilingHeightM + 0.15;
    const overhead = 16 - state.floorLevel;
    const otsDrop = overhead * f2f;
    const f2fTxt = fmtGlobalLen(f2f);
    const otsTxt = fmtGlobalLen(otsDrop);
    floorMeta.textContent = `F2F ${f2fTxt} · ${overhead} floor${overhead === 1 ? '' : 's'} overhead (${otsTxt} O.T.S depth)`;
  }
  const floorVal = document.getElementById('floor-val');
  if (floorVal) {
    const rlM = state.floorLevel * (ceilingHeightM + 0.15);
    const rlTxt = state.unitSystem === 'ft' ? `${(rlM / FT_TO_M).toFixed(1)} ft` : `${rlM.toFixed(1)}m`;
    floorVal.textContent = `${ordinal(state.floorLevel)} / 16 · +${rlTxt}`;
  }
  const brandMeta = document.querySelector('.brand-meta');
  if (brandMeta) {
    const rlM = state.floorLevel * (ceilingHeightM + 0.15);
    const rlTxt = state.unitSystem === 'ft' ? `${(rlM / FT_TO_M).toFixed(1)} ft` : `${rlM.toFixed(2)} m`;
    const facAz = Math.round(facadeAzimuth(state.northPlanDeg));
    brandMeta.textContent = `~1600 sqft (Sample 3BHK) · Elev +${rlTxt} · Façade ${facAz}° ${compassLabel(facAz)}`;
  }

  rebuildSunArc();
  updateExposureUI();
}

function rebuildSunArc() {
  if (sunArcObj) scene.remove(sunArcObj.group);
  if (walkSkySunObj) scene.remove(walkSkySunObj.group);
  if (northArrowObj) scene.remove(northArrowObj);
  sunArcObj = buildSunPathArc(
    (h) => getSunPosition(state.doy, h, state.lat, state.lon),
    (alt, az) => sunToWorldDir(alt, az, state.northPlanDeg),
    18.5,
    {
      summer: (h) => getSunPosition(172, h, state.lat, state.lon),
      winter: (h) => getSunPosition(355, h, state.lat, state.lon),
    }
  );
  sunArcObj.group.visible = state.showSunPath && state.mode !== 'walk';
  scene.add(sunArcObj.group);

  walkSkySunObj = buildWalkthroughSkySun(
    (h) => getSunPosition(state.doy, h, state.lat, state.lon),
    (alt, az) => sunToWorldDir(alt, az, state.northPlanDeg),
    410
  );
  scene.add(walkSkySunObj.group);

  northArrowObj = buildNorthArrow3D();
  northArrowObj.visible = state.showSunPath && state.mode !== 'walk';
  scene.add(northArrowObj);

  updateSolar();
}

// ---- Solar Lighting Update ----
let currentSunPos = { altitude: 26, azimuth: 74 };

function updateSolar() {
  const sun = getSunPosition(state.doy, state.timeHours, state.lat, state.lon);
  currentSunPos = sun;
  const dir = sunToWorldDir(Math.max(sun.altitude, -15), sun.azimuth, state.northPlanDeg);
  const unitCenter = new THREE.Vector3(7.4, 1.0, -4.0);

  const dist = 42;
  sunLight.position.set(unitCenter.x + dir.x * dist, unitCenter.y + dir.y * dist, unitCenter.z + dir.z * dist);

  // Sky shader update
  const sunSkyVec = new THREE.Vector3(dir.x, dir.y, dir.z).normalize();
  skyUniforms['sunPosition'].value.copy(sunSkyVec);

  // Position glowing orb, incoming solar ray & vertical plumb line on sun path arc
  if (sunArcObj) {
    const r = sunArcObj.radius;
    const c = sunArcObj.center;
    const ox = c.x + dir.x * r;
    const oy = c.y + dir.y * r;
    const oz = c.z + dir.z * r;
    sunArcObj.sunOrb.position.set(ox, oy, oz);
    const vis = sun.altitude > -1;
    sunArcObj.sunOrb.visible = vis;
    if (sunArcObj.rayLine) {
      sunArcObj.rayLine.visible = vis;
      if (vis) {
        sunArcObj.rayLine.geometry.dispose();
        sunArcObj.rayLine.geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ox, oy, oz), c.clone()]);
        sunArcObj.rayLine.computeLineDistances();
      }
    }
    if (sunArcObj.plumbLine && sunArcObj.groundDot) {
      sunArcObj.plumbLine.visible = vis;
      sunArcObj.groundDot.visible = vis;
      if (vis) {
        const gp = new THREE.Vector3(ox, 0.05, oz);
        sunArcObj.groundDot.position.copy(gp);
        sunArcObj.plumbLine.geometry.dispose();
        sunArcObj.plumbLine.geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ox, oy, oz), gp]);
        sunArcObj.plumbLine.computeLineDistances();
      }
    }
  }

  // Sky-scale glowing Sun Orb + Corona + Translucent Arc (visible inside Walkthrough & window views!)
  if (walkSkySunObj) {
    const wc = walkSkySunObj.center;
    const wr = walkSkySunObj.radius;
    const vis = sun.altitude > -1.5;
    walkSkySunObj.orb.position.set(wc.x + dir.x * wr, wc.y + dir.y * wr, wc.z + dir.z * wr);
    walkSkySunObj.orb.visible = vis;
    if (vis) {
      const wt = Math.min(1, Math.max(0, sun.altitude / 22));
      walkSkySunObj.coreMat.color.setHex(0xfff4d6).lerp(new THREE.Color(0xffffff), Math.pow(wt, 0.6));
      walkSkySunObj.haloMat.color.setHex(0xffad52).lerp(new THREE.Color(0xfff3cc), Math.pow(wt, 0.78));
      walkSkySunObj.haloMat.opacity = 0.62 + 0.34 * Math.min(1, Math.max(0, (sun.altitude + 1) / 8));
    }
    walkSkySunObj.arcGroup.visible = state.showSunPath && (state.mode === 'walk' || qs.has('pano'));
  }

  // Physically-inspired color temperature & intensity by solar altitude
  const alt = sun.altitude;
  if (alt <= 0) {
    sunLight.intensity = 0.0;
    ambientBounce.intensity = 0.11;
    hemiLight.intensity = 0.22;
    hemiLight.color.setHex(0x3a4d70);
    hemiLight.groundColor.setHex(0x1e2026);
    scene.fog.color.setHex(0x151e2c);
    otsFill.intensity = 0.14;
    utilFill.intensity = 0.12;
    renderer.toneMappingExposure = 0.85;
    skyUniforms['turbidity'].value = 2.5 + state.haze * 6.0;
    skyUniforms['rayleigh'].value = 0.5;
    skyUniforms['mieCoefficient'].value = 0.002 + state.haze * 0.006;
    scene.fog.density = 0.0002 + state.haze * 0.0038;
  } else {
    const t = Math.min(1, alt / 30); // 0=horizon golden hour, 1=bright day
    const warm = new THREE.Color(0xff9238);
    const bright = new THREE.Color(0xfff7e2);
    sunLight.color.copy(warm).lerp(bright, Math.pow(t, 0.58));
    sunLight.intensity = 2.15 + 2.65 * Math.pow(t, 0.40); // Vivid indoor sunbeams & floor patches!

    const skyLow = new THREE.Color(0xffc99e);
    const skyHigh = new THREE.Color(0xc8e0ff);
    hemiLight.color.copy(skyLow).lerp(skyHigh, t);
    hemiLight.groundColor.setHex(0x7e705c);
    hemiLight.intensity = 0.34 + 0.22 * t;
    ambientBounce.intensity = 0.12 + 0.09 * t;

    const fogLow = new THREE.Color(0xdcbba2);
    const fogHigh = new THREE.Color(0xd3e4f5);
    scene.fog.color.copy(fogLow).lerp(fogHigh, t);
    scene.fog.density = 0.00012 + state.haze * 0.0038;

    otsFill.intensity = 0.65 + 0.9 * t;
    utilFill.intensity = 0.95 + 1.35 * t;
    renderer.toneMappingExposure = 0.98 + 0.14 * t;
    skyUniforms['turbidity'].value = (5.2 - 2.6 * t) + state.haze * 9.5;
    skyUniforms['rayleigh'].value = (2.6 - 1.0 * t) * (1.0 - state.haze * 0.35);
    skyUniforms['mieCoefficient'].value = 0.0012 + state.haze * 0.012;
  }

  // Dynamic volumetric sunbeam shafts inside Living, Bed-1, Bed-2 & Bed-3!
  sunbeamShafts.update({
    sunDir: dir,
    sunAlt: alt,
    ceilingH: state.ceilingFt * FT_TO_M,
    curtainStateMap: state.curtainStateMap,
    visible: state.mode === 'walk' || camera.position.distanceTo(orbit.target) < 34,
  });

  // Update 360° horizon backdrop tint, haze clarity, floor parallax & north alignment
  horizonBackdrop.update({
    sunAltitude: alt,
    northPlanDeg: state.northPlanDeg,
    floorLevel: state.floorLevel,
    visible: state.showHorizon,
    haze: state.haze,
    fogColor: scene.fog.color,
  });

  // Update HUD text
  const clockStr = formatClock(state.timeHours);
  const dateStr = formatShortDate(state.doy, state.year);
  document.getElementById('hud-time').textContent = clockStr;
  document.getElementById('time-val').textContent = clockStr;
  document.getElementById('hud-season').textContent = dateStr;
  document.getElementById('date-val').textContent = dateStr;
  document.getElementById('hud-angles').textContent =
    alt > 0
      ? `Alt ${alt.toFixed(1)}° · Az ${sun.azimuth.toFixed(0)}° ${compassLabel(sun.azimuth)}`
      : `Night · Below horizon (${alt.toFixed(1)}°)`;

  const dot = document.getElementById('solar-dot');
  dot.style.background = alt > 10 ? '#f5b342' : (alt > 0 ? '#ff7d3b' : '#557094');
  dot.style.boxShadow = alt > 0 ? `0 0 8px ${dot.style.background}` : 'none';

  // Sunrise / Noon / Sunset strip
  const times = getSunTimes(state.doy, state.lat, state.lon);
  const sunStripEl = document.getElementById('sun-times-label');
  sunStripEl.innerHTML = `
    <span>Rise ${times.sunrise ? formatClock(times.sunrise) : '—'}</span>
    <span>Noon ${formatClock(times.noon)}</span>
    <span>Set ${times.sunset ? formatClock(times.sunset) : '—'}</span>
  `;

  // Bottom strip & walkthrough banner live sunlight reading on Main Unit façade
  const facAz = facadeAzimuth(state.northPlanDeg);
  const diff = Math.abs((((sun.azimuth - facAz) + 540) % 360) - 180);
  const strip = document.getElementById('sun-strip');
  const walkSunEl = document.getElementById('walk-sun-state');
  if (alt <= 0) {
    strip.textContent = 'After sunset — try Interior Lights or slide to 06:30–11:00 AM IST';
    if (walkSunEl) { walkSunEl.textContent = `🌙 Night (${clockStr})`; walkSunEl.style.color = '#94a3b8'; }
  } else if (diff < 88) {
    const inc = diff.toFixed(0);
    strip.innerHTML = `☀ <strong>Direct sun on façade</strong> (${inc}° from ENE normal) · entering Sitout &amp; east-facing bays`;
    if (walkSunEl) { walkSunEl.textContent = `☀ Direct ${clockStr} · Alt ${alt.toFixed(0)}°`; walkSunEl.style.color = '#ffd166'; }
  } else {
    strip.innerHTML = `Shade side (${diff.toFixed(0)}° from ENE normal) · indirect daylight + bright O.T.S skywell`;
    if (walkSunEl) { walkSunEl.textContent = `Shade ${clockStr} · Alt ${alt.toFixed(0)}°`; walkSunEl.style.color = '#a5d8ff'; }
  }

  // Update live time markers on exposure bars
  document.querySelectorAll('.exp-now-marker').forEach((el) => {
    const pct = ((state.timeHours - 5) / 14.5) * 100;
    el.style.left = `${Math.max(0, Math.min(100, pct))}%`;
  });
}

// ---- Sunlight Entry Bar Chart ----
function updateExposureUI() {
  const list = document.getElementById('sun-exposure-list');
  const results = computeRoomSunlightWindows(
    state.doy, state.lat, state.lon, state.northPlanDeg, state.ceilingFt * FT_TO_M, state.floorLevel
  );
  list.innerHTML = '';
  for (const r of results) {
    const row = document.createElement('div');
    row.className = 'exp-row';
    const rangeTxt = r.firstHit !== null
      ? `${formatClock(r.firstHit).replace(' AM', 'a').replace(' PM', 'p')} – ${formatClock(r.lastHit).replace(' AM', 'a').replace(' PM', 'p')} (${r.hours.toFixed(1)}h)`
      : 'Indirect only (0h)';
    const leftPct = r.firstHit !== null ? ((r.firstHit - 5) / 14.5) * 100 : 0;
    const widthPct = r.firstHit !== null ? Math.max(2, ((r.lastHit - r.firstHit) / 14.5) * 100) : 0;
    const nowPct = Math.max(0, Math.min(100, ((state.timeHours - 5) / 14.5) * 100));
    row.innerHTML = `
      <div class="exp-top">
        <span>${r.label}</span>
        <span style="color:var(--accent);font-weight:600">${rangeTxt}</span>
      </div>
      <div class="exp-bar-bg">
        ${widthPct > 0 ? `<div class="exp-bar-fill" style="left:${leftPct}%;width:${widthPct}%"></div>` : ''}
        <div class="exp-now-marker" style="left:${nowPct}%"></div>
      </div>
    `;
    list.appendChild(row);
  }
}

// ---- First-Person Game Walkthrough Controls (dedicated FPS module w/ collision + crouch + head-bob) ----
function renderDoorChips() {
  const wrapEl = document.getElementById('door-chips');
  if (!wrapEl) return;
  wrapEl.innerHTML = '';
  const shortNames = {
    door_ed: 'ED',
    door_bed1: 'Bed-1',
    door_bed2: 'Bed-2',
    door_bed3: 'Bed-3',
    door_toi1: 'TOI-1',
    door_toi2: 'TOI-2',
    door_toi3: 'TOI-3',
    door_dw1: 'Util',
    door_dd1: 'DD1',
  };
  for (const d of activeDoors) {
    const b = document.createElement('button');
    b.className = 'door-chip' + (d.isOpen ? ' open' : '');
    b.title = `${d.label} — click to ${d.isOpen ? 'close' : 'open'}`;
    b.textContent = `${shortNames[d.id] || d.tag} ${d.isOpen ? '●' : '○'}`;
    b.addEventListener('click', () => setDoor(d.id, !d.isOpen));
    wrapEl.appendChild(b);
  }
}

function setDoor(id, isOpen) {
  const d = activeDoors.find((x) => x.id === id);
  state.doorOpenMap[id] = !!isOpen;
  if (d) d.isOpen = !!isOpen;
  renderDoorChips();
}

function setAllDoors(isOpen) {
  for (const d of activeDoors) {
    d.isOpen = !!isOpen;
    state.doorOpenMap[d.id] = !!isOpen;
  }
  renderDoorChips();
}

function toggleNearestDoor() {
  if (!activeDoors.length) return;
  let best = null;
  let bestDist = 2.8;
  for (const d of activeDoors) {
    const dist = Math.hypot(camera.position.x - d.pos.x, camera.position.z - d.pos.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  if (best) setDoor(best.id, !best.isOpen);
}

function setCurtain(id, val01) {
  const v = Math.max(0, Math.min(1, Number(val01)));
  state.curtainStateMap[id] = v;
  const c = activeCurtains.find((x) => x.id === id);
  if (c) c.apply(v);
  syncCurtainMasterUI();
  const s = document.querySelector(`[data-curtain-id="${id}"]`);
  if (s) s.value = String(Math.round(v * 100));
  const lbl = document.querySelector(`[data-curtain-val="${id}"]`);
  if (lbl) lbl.textContent = `${Math.round(v * 100)}%`;
  updateSolar();
}

function setAllCurtains(val01) {
  const v = Math.max(0, Math.min(1, Number(val01)));
  for (const key of ['living', 'bed1', 'bed2', 'bed3']) {
    state.curtainStateMap[key] = v;
  }
  for (const c of activeCurtains) c.apply(v);
  syncCurtainMasterUI();
  document.querySelectorAll('[data-curtain-id]').forEach((el) => {
    el.value = String(Math.round(v * 100));
  });
  document.querySelectorAll('[data-curtain-val]').forEach((el) => {
    el.textContent = `${Math.round(v * 100)}%`;
  });
  updateSolar();
}

function syncCurtainMasterUI() {
  const vals = Object.values(state.curtainStateMap);
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const pct = Math.round(avg * 100);
  const ms = document.getElementById('curtain-master-slider');
  const mv = document.getElementById('curtain-master-val');
  if (ms) ms.value = String(pct);
  if (mv) mv.textContent = `${pct}%`;
}

function renderCurtainRoomControls() {
  const listEl = document.getElementById('curtain-room-list');
  if (!listEl) return;
  listEl.innerHTML = '';
  for (const c of activeCurtains) {
    const pct = Math.round((state.curtainStateMap[c.id] ?? 0) * 100);
    const row = document.createElement('div');
    row.className = 'curtain-row';
    row.innerHTML = `
      <div class="row-between">
        <span>${c.label}</span>
        <span data-curtain-val="${c.id}">${pct}%</span>
      </div>
      <input type="range" min="0" max="100" step="1" value="${pct}" data-curtain-id="${c.id}" />
    `;
    const slider = row.querySelector('input');
    slider.addEventListener('input', () => setCurtain(c.id, Number(slider.value) / 100));
    listEl.appendChild(row);
  }
  syncCurtainMasterUI();
}

const fps = createFPSController(camera, renderer.domElement, () => state.ceilingFt * FT_TO_M, toggleNearestDoor);

// ---- Interactive 3D Surface Measurement Tool ----
const measureListEl = document.getElementById('measure-list');
const measureCopyBtn = document.getElementById('btn-measure-copy');
const measureToggleBtn = document.getElementById('btn-measure-toggle');
const measureBanner = document.getElementById('measure-banner');
const measureBannerTxt = document.getElementById('measure-banner-text');

const measureTool = createMeasureTool({
  scene,
  camera,
  domElement: renderer.domElement,
  getTargets: () => [unitRoot, furnitureGroup],
  labelsLayer: document.getElementById('measure-labels-layer'),
  onChange: renderMeasureUI,
});

function renderMeasureUI() {
  const on = measureTool.state.active;
  measureToggleBtn.textContent = on ? '⏹ Stop Measure' : '📏 Start Measure';
  measureToggleBtn.classList.toggle('playing', on);
  measureBanner.classList.toggle('hidden', !on);
  if (on) {
    const snapLbl = measureTool.state.snapOverride || 'Free';
    measureBannerTxt.innerHTML = measureTool.state.touchAimMode
      ? '📏 <strong>Aim Mode:</strong> Slide finger to place dot above thumb · lift to pin · tap <strong>Aim</strong> to orbit'
      : (measureTool.state.pendingA
        ? `📏 <strong>Point A set:</strong> Tap Point B (${snapLbl}) · Drag to orbit/look`
        : '📏 <strong>Measure Mode:</strong> Tap Point A on any wall, floor, or counter · Drag to orbit/look');
    const aimBtn = document.getElementById('mbar-aim');
    const snapBtn = document.getElementById('mbar-snap');
    if (aimBtn) aimBtn.classList.toggle('active', measureTool.state.touchAimMode);
    if (snapBtn) {
      snapBtn.textContent = `Snap: ${snapLbl}`;
      snapBtn.classList.toggle('active', !!measureTool.state.snapOverride);
    }
    // Keep orbit enabled during normal Measure taps, lock only during touch Aim drag
    if (state.mode === 'orbit') orbit.enabled = !measureTool.state.touchAimMode;
  } else {
    if (state.mode === 'orbit') orbit.enabled = true;
  }
  document.querySelectorAll('#measure-unit-btns [data-munit]').forEach((b) => {
    b.classList.toggle('active', b.dataset.munit === measureTool.state.unit);
  });

  measureListEl.innerHTML = '';
  for (const m of measureTool.state.measurements) {
    const row = document.createElement('div');
    row.className = 'measure-item';
    const isDiag = m.horizDist > 0.08 && m.vertDist > 0.08;
    const sub = isDiag
      ? `L ${measureTool.formatLength(m.horizDist)} · H ${measureTool.formatLength(m.vertDist)}`
      : (m.vertDist > m.horizDist ? 'Vertical Height (ΔY)' : 'Horizontal Length (ΔXZ)');
    row.innerHTML = `
      <div class="measure-item-info">
        <strong>#${m.id} · ${measureTool.formatLength(m.dist3D)}</strong>
        <span>${sub}</span>
      </div>
      <button class="measure-del" title="Remove measurement">×</button>
    `;
    row.querySelector('.measure-del').addEventListener('click', () => measureTool.removeById(m.id));
    measureListEl.appendChild(row);
  }
  measureCopyBtn.classList.toggle('hidden', measureTool.state.measurements.length === 0);
}
renderMeasureUI();

const toggleMeasureWithMobileDrawer = () => {
  measureTool.toggleActive();
  if (measureTool.state.active && window.innerWidth <= 820) {
    // Auto-collapse mobile bottom Controls drawer so the user sees the full 3D view!
    document.body.classList.add('panel-collapsed');
    document.getElementById('btn-toggle-panel').textContent = '+';
  }
};
measureToggleBtn.addEventListener('click', toggleMeasureWithMobileDrawer);
document.getElementById('btn-measure-undo').addEventListener('click', () => measureTool.undoLast());
document.getElementById('btn-measure-clear').addEventListener('click', () => measureTool.clearAll());
document.getElementById('mbar-undo')?.addEventListener('click', () => measureTool.undoLast());
document.getElementById('mbar-done')?.addEventListener('click', () => measureTool.setActive(false));
document.getElementById('mbar-aim')?.addEventListener('click', () => {
  measureTool.setTouchAimMode(!measureTool.state.touchAimMode);
});
document.getElementById('mbar-snap')?.addEventListener('click', () => {
  const order = [null, 'V', 'X', 'Z'];
  const cur = order.indexOf(measureTool.state.snapOverride);
  measureTool.setSnapOverride(order[(cur + 1) % order.length]);
});
measureCopyBtn.addEventListener('click', async () => {
  const txt = measureTool.exportText();
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    measureCopyBtn.textContent = '✓ Copied to Clipboard!';
  } catch {
    measureCopyBtn.textContent = 'Copy unavailable';
  }
  setTimeout(() => { measureCopyBtn.textContent = 'Copy Measurements'; }, 1800);
});
document.querySelectorAll('#measure-unit-btns [data-munit]').forEach((b) => {
  b.addEventListener('click', () => measureTool.setUnit(b.dataset.munit));
});

// Live surface preview while moving mouse OR touch-aim dragging in Measure Mode!
const activePointers = new Set();
let downPos = null;
const TOUCH_OFFSET_Y = -42; // lift aim point cleanly above thumb tip on touchscreens!

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!measureTool.state.active) return;
  if (e.pointerType === 'touch') {
    if (!measureTool.state.touchAimMode || activePointers.size !== 1) return;
    measureTool.updatePreview(e.clientX, e.clientY + TOUCH_OFFSET_Y, false, false);
    return;
  }
  measureTool.updatePreview(e.clientX, e.clientY, document.pointerLockElement === renderer.domElement, e.shiftKey);
});

// Click/tap any 3D surface to measure OR click door leaf/handle to toggle!
const raycaster = new THREE.Raycaster();
const ndcPointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => {
  activePointers.add(e.pointerId);
  if (activePointers.size >= 2) {
    downPos = null; // Multi-touch pinch/zoom — never accidentally drop a pin!
    return;
  }
  downPos = { x: e.clientX, y: e.clientY, button: e.button, type: e.pointerType, id: e.pointerId };
  if (measureTool.state.active && e.pointerType === 'touch' && measureTool.state.touchAimMode) {
    measureTool.updatePreview(e.clientX, e.clientY + TOUCH_OFFSET_Y, false, false);
  }
});
const clearPtr = (e) => { activePointers.delete(e.pointerId); };
renderer.domElement.addEventListener('pointercancel', clearPtr);
window.addEventListener('pointerup', (e) => {
  activePointers.delete(e.pointerId);
});
renderer.domElement.addEventListener('pointerup', (e) => {
  const start = downPos;
  downPos = null;
  if (!start || start.id !== e.pointerId) return;
  const isTouch = e.pointerType === 'touch' || start.type === 'touch';
  if (!isTouch && start.button !== 0) return;

  // In mobile Aim Mode, releasing a single-finger drag drops the pin right above the thumb!
  if (measureTool.state.active && isTouch && measureTool.state.touchAimMode) {
    measureTool.handleClick(e.clientX, e.clientY + TOUCH_OFFSET_Y, false, false);
    return;
  }

  const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
  // Generous 14 px tolerance for finger taps (vs 5 px mouse) so slight thumb roll still registers!
  const tapTol = isTouch ? 14 : 5;
  if (moved > tapTol) return;

  if (measureTool.state.active) {
    measureTool.handleClick(e.clientX, e.clientY, document.pointerLockElement === renderer.domElement, e.shiftKey);
    return;
  }

  // In locked FPS mode, aim directly down crosshair; otherwise use click coordinates
  if (document.pointerLockElement === renderer.domElement) {
    ndcPointer.set(0, 0);
  } else {
    if (state.mode === 'walk') return; // in walk mode, first click engages pointer lock
    const rect = renderer.domElement.getBoundingClientRect();
    ndcPointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  }
  raycaster.setFromCamera(ndcPointer, camera);
  const targets = [];
  for (const d of activeDoors) d.pivot.traverse((o) => { if (o.isMesh && o.userData.doorId) targets.push(o); });
  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length > 0 && hits[0].distance < 22) {
    const id = hits[0].object.userData.doorId;
    const d = activeDoors.find((x) => x.id === id);
    if (d) setDoor(id, !d.isOpen);
  }
});

function fmtGlobalLen(meters) {
  return state.unitSystem === 'ft' ? formatLength(meters, 'ftin') : `${meters.toFixed(2)} m`;
}

function fmtRoomDimText(dimStr) {
  if (!dimStr || state.unitSystem !== 'ft') return dimStr;
  const two = dimStr.match(/([\d.]+)\s*×\s*([\d.]+)\s*m/i);
  if (two) {
    const a = formatLength(parseFloat(two[1]), 'ftin').replace(/\.0"/, '"');
    const b = formatLength(parseFloat(two[2]), 'ftin').replace(/\.0"/, '"');
    return `${a} × ${b}`;
  }
  const one = dimStr.match(/([\d.]+)\s*m\b/i);
  if (one) {
    return dimStr.replace(one[0], formatLength(parseFloat(one[1]), 'ftin').replace(/\.0"/, '"'));
  }
  return dimStr;
}

function refreshRoomLabelDims() {
  for (const { r, el } of labelNodes) {
    const dimEl = el.querySelector('.dim-txt');
    if (dimEl) dimEl.textContent = fmtRoomDimText(r.dims);
  }
}

function setUnitSystem(sys) {
  state.unitSystem = sys === 'ft' ? 'ft' : 'm';
  document.querySelectorAll('#unit-btns [data-unit]').forEach((b) => {
    b.classList.toggle('active', b.dataset.unit === state.unitSystem);
  });
  measureTool.setUnit(state.unitSystem === 'ft' ? 'ftin' : 'm');
  ceilM.textContent = state.unitSystem === 'ft'
    ? `(${formatLength(state.ceilingFt * FT_TO_M, 'ftin')})`
    : `(${(state.ceilingFt * FT_TO_M).toFixed(2)} m)`;
  syncPersonHeightUI();
  refreshRoomLabelDims();
  lastPitchUpdate = '';
  // Refresh floor/brand elevation meta without tearing down 3D geometry
  const ceilingHeightM = state.ceilingFt * FT_TO_M;
  const f2f = ceilingHeightM + 0.15;
  const overhead = 16 - state.floorLevel;
  const floorMeta = document.getElementById('floor-meta');
  if (floorMeta) floorMeta.textContent = `F2F ${fmtGlobalLen(f2f)} · ${overhead} floor${overhead === 1 ? '' : 's'} overhead (${fmtGlobalLen(overhead * f2f)} O.T.S depth)`;
  const rlM = state.floorLevel * f2f;
  const floorVal = document.getElementById('floor-val');
  if (floorVal) floorVal.textContent = `${ordinal(state.floorLevel)} / 16 · +${state.unitSystem === 'ft' ? `${(rlM / FT_TO_M).toFixed(1)} ft` : `${rlM.toFixed(1)}m`}`;
  const brandMeta = document.querySelector('.brand-meta');
  if (brandMeta) {
    const facAz = Math.round(facadeAzimuth(state.northPlanDeg));
    brandMeta.textContent = `~1600 sqft (Sample 3BHK) · Elev +${state.unitSystem === 'ft' ? `${(rlM / FT_TO_M).toFixed(1)} ft` : `${rlM.toFixed(2)} m`} · Façade ${facAz}° ${compassLabel(facAz)}`;
  }
}

function syncPersonHeightUI() {
  const { ftIn, cm, eyeM } = fps.formatHeight();
  const v = document.getElementById('person-h-val');
  if (v) v.textContent = `${ftIn} (${cm})`;
  const h = document.getElementById('person-eye-hint');
  if (h) {
    const standStr = fmtGlobalLen(parseFloat(eyeM));
    const crouchStr = fmtGlobalLen(0.96);
    h.textContent = `Standing eye: ${standStr} · Press C to crouch (${crouchStr})`;
  }
}
syncPersonHeightUI();

function setMode(newMode) {
  state.mode = newMode;
  document.querySelectorAll('#mode-btns .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === newMode);
  });
  const isWalk = newMode === 'walk';
  orbit.enabled = !isWalk;
  fps.setActive(isWalk);
  if (!isWalk) fps.resetVirtualInputs();
  if (sunArcObj) sunArcObj.group.visible = state.showSunPath && !isWalk;
  if (northArrowObj) northArrowObj.visible = state.showSunPath && !isWalk;
  document.body.classList.toggle('walk-mode', isWalk);
  document.getElementById('crosshair').classList.toggle('hidden', !isWalk);
  document.getElementById('walk-banner').classList.toggle('hidden', !isWalk);
  document.getElementById('walk-pad').classList.toggle('hidden', !isWalk);
  document.getElementById('btn-orbit-pan').classList.toggle('hidden', isWalk);
  if (isWalk && state.panMode) setPanMode(false);
  document.getElementById('mode-hint').textContent = isWalk
    ? 'Drag/Gyro look · WASD / Pad move · E door · C crouch'
    : (state.panMode ? 'Left-drag to PAN · Scroll zoom · Press P for Orbit' : 'Drag orbit · Right/2-finger pan · Scroll zoom · P pan');

  if (isWalk) {
    state.showRoof = true;
    document.getElementById('chk-roof').checked = true;
    // Collapse right panel on mobile/tablet so walkthrough view stays wide open!
    if (window.innerWidth <= 1024 && !document.body.classList.contains('panel-collapsed')) {
      document.body.classList.add('panel-collapsed');
      document.getElementById('btn-toggle-panel').textContent = '+';
    }
    rebuildGeometry();
    jumpToRoom('living', false);
  }
  updateSolar();
}

function syncYawPitchFromCamera() {
  fps.syncFromCamera();
}

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const helpModal = document.getElementById('help-modal');
  const helpOpen = helpModal && !helpModal.classList.contains('hidden');
  if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code.startsWith('Arrow')) {
    if (autoTour.active && !autoTour.paused) pauseAutoTour();
  }
  if (e.key === '?' || e.code === 'KeyH') {
    toggleHelpModal();
    e.preventDefault();
  } else if (e.code === 'KeyU') {
    setUnitSystem(state.unitSystem === 'm' ? 'ft' : 'm');
  } else if (e.code === 'KeyZ') {
    setHudHidden(!document.body.classList.contains('hud-hidden'));
  } else if (e.code === 'KeyP' && state.mode === 'orbit') {
    setPanMode(!state.panMode);
  } else if (e.code === 'KeyR' && state.mode === 'orbit') {
    jumpToRoom('overview');
  } else if (e.code === 'Space') {
    state.playing = !state.playing;
    syncPlayButton();
    e.preventDefault();
  } else if (e.code === 'KeyM') {
    measureTool.toggleActive();
    if (measureTool.state.active) document.getElementById('measure-section').open = true;
  } else if (e.code === 'Escape') {
    if (helpOpen) setHelpModal(false);
    else if (measureTool.state.active) {
      if (measureTool.state.pendingA) measureTool.cancelPending();
      else measureTool.setActive(false);
    }
  }
});

function updateWalkthrough(dt) {
  if (state.mode !== 'walk') return;
  if (autoTour.active && !autoTour.paused) return;
  fps.update(dt);
}

// ---- Guided Cinematic Auto Walkthrough Tour (CatmullRomCurve3!) ----
const TOUR_STOPS = [
  { label: 'Foyer Entry',           pos: [13.24, 8.20], look: [12.15, 3.80] },
  { label: 'Living / Dining',       pos: [12.20, 5.20], look: [12.90, 2.20] },
  { label: 'Living Lounge & Art',   pos: [11.95, 3.20], look: [13.85, 2.85] },
  { label: 'Sitout Balcony · East', pos: [12.19, 0.25], look: [14.00, -4.80] },
  { label: 'Dining & Kitchen View', pos: [11.75, 5.65], look: [10.45, 8.40] },
  { label: 'Kitchen (B & F)',       pos: [11.55, 8.80], look: [8.85, 9.05] },
  { label: 'Utility Courtyard',     pos: [8.52,  8.88], look: [7.55, 9.55] },
  { label: 'Kitchen Return',        pos: [11.40, 8.35], look: [9.80, 4.35] },
  { label: 'Hallway & O.T.S Art',   pos: [9.25,  4.31], look: [5.40, 4.31] },
  { label: 'Bedroom-1 & Bay',       pos: [8.35,  2.55], look: [9.35, 0.20] },
  { label: 'Bedroom-2 & Bay',       pos: [5.75,  2.55], look: [5.35, -0.35] },
  { label: 'Master Bedroom-3',      pos: [2.85,  4.45], look: [0.65, 5.25] },
  { label: 'Bedroom-3 Bay Window',  pos: [1.35,  4.95], look: [0.90, 1.95] },
];
const tourPosCurve = new THREE.CatmullRomCurve3(
  TOUR_STOPS.map((s) => new THREE.Vector3(s.pos[0], 0, -s.pos[1])), false, 'catmullrom', 0.45
);
const tourLookCurve = new THREE.CatmullRomCurve3(
  TOUR_STOPS.map((s) => new THREE.Vector3(s.look[0], 0, -s.look[1])), false, 'catmullrom', 0.45
);
const autoTour = {
  active: false,
  paused: false,
  t: 0,
  speed: 1.0,
  durationSec: 54, // smooth relaxed full-home tour
};
const _tourPos = new THREE.Vector3();
const _tourLook = new THREE.Vector3();

function syncTourUI() {
  const playBtn = document.getElementById('btn-autotour-play');
  const wpadTour = document.getElementById('wpad-tour');
  const banner = document.getElementById('tour-banner');
  const pillToggle = document.getElementById('btn-tour-pill-toggle');
  const roomLbl = document.getElementById('tour-room-label');
  const prog = document.getElementById('tour-progress-fill');

  if (playBtn) {
    playBtn.textContent = !autoTour.active ? '▶ Auto Tour' : (autoTour.paused ? '▶ Resume Tour' : '❚❚ Pause Tour');
    playBtn.classList.toggle('playing', autoTour.active && !autoTour.paused);
  }
  if (wpadTour) {
    wpadTour.classList.toggle('active', autoTour.active && !autoTour.paused);
    wpadTour.textContent = autoTour.active && !autoTour.paused ? '❚❚ Tour' : '▶ Tour';
  }
  if (banner) banner.classList.toggle('hidden', !autoTour.active);
  if (pillToggle) pillToggle.textContent = autoTour.paused ? '▶ Resume' : '❚❚ Pause';
  if (prog) prog.style.width = `${Math.round(autoTour.t * 100)}%`;
  if (roomLbl) {
    const idx = Math.min(TOUR_STOPS.length - 1, Math.round(autoTour.t * (TOUR_STOPS.length - 1)));
    roomLbl.textContent = `Auto Tour · ${TOUR_STOPS[idx].label}`;
  }
}

function applyTourFrame(t) {
  const u = Math.max(0, Math.min(0.9999, t));
  tourPosCurve.getPointAt(u, _tourPos);
  tourLookCurve.getPointAt(u, _tourLook);
  const eyeY = Math.min(fps.state.currentEyeM || 1.59, state.ceilingFt * FT_TO_M - 0.22);
  camera.position.set(_tourPos.x, eyeY, _tourPos.z);
  camera.lookAt(_tourLook.x, Math.max(1.05, eyeY - 0.08), _tourLook.z);
  syncYawPitchFromCamera();
  // Auto-open doors slightly ahead as the cinematic tour approaches!
  for (const d of activeDoors) {
    if (Math.hypot(_tourPos.x - d.pos.x, _tourPos.z - d.pos.z) < 2.6 && !d.isOpen) {
      d.isOpen = true;
      state.doorOpenMap[d.id] = true;
    }
  }
}

function startAutoTour(startT = null) {
  if (autoTour.active && autoTour.paused && startT === null) {
    autoTour.paused = false;
    syncTourUI();
    return;
  }
  if (startT !== null) autoTour.t = Math.max(0, Math.min(0.99, startT));
  else if (!autoTour.active) autoTour.t = 0;

  autoTour.active = true;
  autoTour.paused = false;
  tween = null;
  if (state.mode !== 'walk') {
    state.mode = 'walk';
    state.showRoof = true;
    document.getElementById('chk-roof').checked = true;
    orbit.enabled = false;
    fps.setActive(true);
    document.body.classList.add('walk-mode');
    document.querySelectorAll('#mode-btns .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'walk'));
    document.getElementById('crosshair').classList.remove('hidden');
    document.getElementById('walk-banner').classList.remove('hidden');
    document.getElementById('walk-pad').classList.remove('hidden');
    document.getElementById('btn-orbit-pan').classList.add('hidden');
    rebuildGeometry();
  }
  if (sunArcObj) sunArcObj.group.visible = false;
  if (northArrowObj) northArrowObj.visible = false;
  applyTourFrame(autoTour.t);
  syncTourUI();
}

function pauseAutoTour() {
  if (!autoTour.active || autoTour.paused) return;
  autoTour.paused = true;
  syncTourUI();
}

function stopAutoTour() {
  autoTour.active = false;
  autoTour.paused = false;
  autoTour.t = 0;
  syncTourUI();
}

// ---- Smooth Camera Jump Presets ----
let tween = null;
function startCameraTween(toPos, toTarget) {
  tween = {
    t: 0,
    dur: 0.75,
    fromPos: camera.position.clone(),
    toPos: toPos.clone(),
    fromTarget: orbit.target.clone(),
    toTarget: toTarget.clone(),
  };
}

function jumpToRoom(id, autoWalkMode = false) {
  if (id === 'overview') {
    setModeOrbitSilent();
    document.getElementById('north-bar').classList.add('hidden');
    startCameraTween(new THREE.Vector3(8.6, 17.8, 13.8), new THREE.Vector3(7.6, 0.8, -4.4));
    return;
  }
  if (id === 'top') {
    setModeOrbitSilent();
    if (state.showRoof) {
      state.showRoof = false;
      document.getElementById('chk-roof').checked = false;
      rebuildGeometry();
    }
    document.getElementById('north-bar').classList.remove('hidden');
    // Straight overhead plan view aligned identically to floor plan!
    startCameraTween(new THREE.Vector3(7.2, 31.0, -4.25), new THREE.Vector3(7.2, 0.0, -4.3));
    return;
  }
  if (id === 'society') {
    setModeOrbitSilent();
    document.getElementById('north-bar').classList.add('hidden');
    if (!state.showRoof) {
      state.showRoof = true;
      document.getElementById('chk-roof').checked = true;
      rebuildGeometry();
    }
    // Full society bird's-eye showing ALL wings, Main Wing right end, Reflexology, Dog Park & all 19 amenities cleanly framed!
    startCameraTween(new THREE.Vector3(-46, 232, 168), new THREE.Vector3(-42, -12, -26));
    return;
  }
  if (id === 'exterior') {
    setModeOrbitSilent();
    document.getElementById('north-bar').classList.add('hidden');
    startCameraTween(new THREE.Vector3(9.6, 5.4, 15.8), new THREE.Vector3(7.2, 1.5, -1.2));
    return;
  }
  const r = ROOMS.find((x) => x.id === id);
  if (!r || !r.cam) return;
  const eyeY = Math.min(fps.state.currentEyeM, state.ceilingFt * FT_TO_M - 0.22);
  const pos = new THREE.Vector3(r.cam[0], eyeY, -r.cam[1]);
  const tgt = new THREE.Vector3(r.look[0], Math.max(1.0, eyeY - 0.08), -r.look[1]);

  if (state.mode === 'walk' || autoWalkMode) {
    if (state.mode !== 'walk') {
      state.mode = 'walk';
      orbit.enabled = false;
      fps.setActive(true);
      if (sunArcObj) sunArcObj.group.visible = false;
      if (northArrowObj) northArrowObj.visible = false;
      document.body.classList.add('walk-mode');
      document.querySelectorAll('#mode-btns .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'walk'));
      document.getElementById('crosshair').classList.remove('hidden');
      document.getElementById('walk-banner').classList.remove('hidden');
      document.getElementById('walk-pad').classList.remove('hidden');
      document.getElementById('btn-orbit-pan').classList.add('hidden');
    }
    tween = null;
    camera.position.copy(pos);
    camera.lookAt(tgt);
    syncYawPitchFromCamera();
  } else {
    startCameraTween(pos, tgt);
  }
}

function setModeOrbitSilent() {
  if (state.mode === 'walk') {
    state.mode = 'orbit';
    orbit.enabled = true;
    fps.setActive(false);
    if (sunArcObj) sunArcObj.group.visible = state.showSunPath;
    if (northArrowObj) northArrowObj.visible = state.showSunPath;
    document.querySelectorAll('#mode-btns .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'orbit'));
    document.body.classList.remove('walk-mode');
    fps.resetVirtualInputs();
    document.getElementById('crosshair').classList.add('hidden');
    document.getElementById('walk-banner').classList.add('hidden');
    document.getElementById('walk-pad').classList.add('hidden');
  }
}

// ---- Room & Society Amenity Label Overlays ----
const labelsLayer = document.getElementById('labels-layer');
const labelNodes = [];
for (const r of ROOMS) {
  if (r.hideLabel) continue;
  const el = document.createElement('div');
  el.className = 'room-label';
  el.innerHTML = `${r.short || r.name}<small class="dim-txt">${r.dims}</small>`;
  labelsLayer.appendChild(el);
  labelNodes.push({ r, el });
}

const societyLabelNodes = [];
for (const sl of SOCIETY_LABELS) {
  const el = document.createElement('div');
  el.className = 'room-label' + (sl.hero ? ' hero-label' : ' amenity-label');
  el.textContent = sl.text;
  labelsLayer.appendChild(el);
  societyLabelNodes.push({ sl, el });
}

// Horizon Landmark Identifier overlay pills (toggleable!)
const horizonLabelsLayer = document.getElementById('horizon-labels-layer');
const horizonLabelNodes = [];
for (const lm of (horizonBackdrop.landmarks || [])) {
  const el = document.createElement('div');
  el.className = 'horizon-label';
  el.textContent = lm.name;
  el.title = lm.note;
  horizonLabelsLayer.appendChild(el);
  horizonLabelNodes.push({ lm, el });
}

const lmRay = new THREE.Raycaster();
function updateHorizonLabels() {
  const isTopDown = camera.position.y > 26 && Math.abs(camera.position.x - orbit.target.x) < 1.5;
  const active = state.showHorizon && state.showHorizonLabels && !isTopDown;
  horizonLabelsLayer.style.display = active ? 'block' : 'none';
  if (!active) return;
  const w = window.innerWidth, h = window.innerHeight;
  // Anchor landmark world coordinates directly ON the fixed horizon cylinder (center -70, -35; r=540)
  // so pills stay mathematically locked to the painted lakes, hills & towers from EVERY room!
  const cylCx = horizonBackdrop.mesh.position.x;
  const cylCz = horizonBackdrop.mesh.position.z;
  const cylR = 540;
  // In Walkthrough mode, raycast against opaque walls so landmarks NEVER bleed through solid plaster!
  const occTargets = [];
  if (state.mode === 'walk' && unitRoot) {
    unitRoot.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.colorWrite === false || (m.transparent && m.opacity < 0.7)) return;
      occTargets.push(o);
    });
  }
  for (const { lm, el } of horizonLabelNodes) {
    const dir = sunToWorldDir(0, lm.az, state.northPlanDeg);
    const wx = cylCx + dir.x * cylR;
    const wy = Math.max(camera.position.y - 6, camera.position.y + lm.elev * 2.2);
    const wz = cylCz + dir.z * cylR;
    const vDir = new THREE.Vector3(wx - camera.position.x, wy - camera.position.y, wz - camera.position.z).normalize();
    if (occTargets.length) {
      lmRay.set(camera.position, vDir);
      lmRay.far = 25;
      const hits = lmRay.intersectObjects(occTargets, false);
      if (hits.length > 0) {
        el.style.opacity = '0';
        continue;
      }
    }
    tmpVec.set(wx, wy, wz);
    tmpVec.project(camera);
    if (tmpVec.z <= -1 || tmpVec.z >= 1 || tmpVec.x < -0.92 || tmpVec.x > 0.92 || tmpVec.y < -0.9 || tmpVec.y > 0.9) {
      el.style.opacity = '0';
      continue;
    }
    el.style.opacity = '1';
    el.style.left = `${(tmpVec.x * 0.5 + 0.5) * w}px`;
    el.style.top = `${(-tmpVec.y * 0.5 + 0.5) * h}px`;
  }
}

const tmpVec = new THREE.Vector3();
function updateLabels() {
  const camDist = camera.position.distanceTo(orbit.target);
  const isSocietyZoom = camDist > 68;
  // ALWAYS manage Main Unit golden locator halo even when Room Labels are hidden!
  if (societyRoot) {
    const hMesh = societyRoot.getObjectByName('unitHighlight');
    if (hMesh) hMesh.visible = isSocietyZoom && state.mode !== 'walk';
  }
  labelsLayer.style.display = state.showLabels ? 'block' : 'none';
  if (!state.showLabels) return;
  const w = window.innerWidth, h = window.innerHeight;
  const isLowFacade = camera.position.z > 8.5 && camera.position.y < 8.5 && state.mode === 'orbit';
  const groundY = -(state.floorLevel * (state.ceilingFt * FT_TO_M + 0.15));

  for (const { r, el } of labelNodes) {
    const dimEl = el.querySelector('.dim-txt');
    if (dimEl) dimEl.style.display = state.showDimensions ? 'block' : 'none';
    tmpVec.set(r.labelPos[0], 0.55, -r.labelPos[1]);
    tmpVec.project(camera);
    const inFront = tmpVec.z < 1 && tmpVec.z > -1;
    const dist = camera.position.distanceTo(new THREE.Vector3(r.labelPos[0], 0.55, -r.labelPos[1]));
    if (!inFront || dist < 1.8 || isSocietyZoom || isLowFacade || state.mode === 'walk') {
      el.style.opacity = '0';
      continue;
    }
    el.style.opacity = '1';
    el.style.left = `${(tmpVec.x * 0.5 + 0.5) * w}px`;
    el.style.top = `${(-tmpVec.y * 0.5 + 0.5) * h}px`;
  }

  for (const { sl, el } of societyLabelNodes) {
    if (!isSocietyZoom) {
      el.style.opacity = '0';
      continue;
    }
    const y = sl.isGround ? groundY + 1.5 : (sl.isAbs ? groundY + sl.pos[1] : sl.pos[1]);
    tmpVec.set(sl.pos[0], y, sl.pos[2]);
    tmpVec.project(camera);
    const inFront = tmpVec.z < 1 && tmpVec.z > -1;
    if (!inFront) {
      el.style.opacity = '0';
      continue;
    }
    el.style.opacity = '1';
    el.style.left = `${(tmpVec.x * 0.5 + 0.5) * w}px`;
    el.style.top = `${(-tmpVec.y * 0.5 + 0.5) * h}px`;
  }
}

// ---- Minimap & Compass ----
const minimap = createMinimap(document.getElementById('minimap-canvas'), (roomId) => jumpToRoom(roomId));
const compass = createCompass(document.getElementById('compass-canvas'));

// ---- Wire UI Controls ----
const roomBtns = document.getElementById('room-btns');
for (const p of CAMERA_PRESETS) {
  const b = document.createElement('button');
  b.className = 'room-btn';
  b.textContent = p.label;
  b.addEventListener('click', () => jumpToRoom(p.id));
  roomBtns.appendChild(b);
}

document.getElementById('btn-toggle-panel').addEventListener('click', (e) => {
  const collapsed = document.body.classList.toggle('panel-collapsed');
  e.target.textContent = collapsed ? '+' : '−';
  if (!collapsed && window.innerWidth <= 768) {
    document.getElementById('minimap-wrap').classList.add('collapsed');
    document.getElementById('btn-minimap-collapse').textContent = '+';
  }
});

document.querySelectorAll('#mode-btns .seg-btn').forEach((b) => {
  b.addEventListener('click', () => setMode(b.dataset.mode));
});

const timeSlider = document.getElementById('time-slider');
timeSlider.addEventListener('input', () => {
  state.timeHours = parseFloat(timeSlider.value);
  state.playing = false;
  syncPlayButton();
  updateSolar();
});

function syncPlayButton() {
  const btn = document.getElementById('btn-play');
  btn.textContent = state.playing ? '❚❚ Pause' : '▶ Play Day';
  btn.classList.toggle('playing', state.playing);
  const wb = document.getElementById('wpad-playday');
  if (wb) {
    wb.textContent = state.playing ? '❚❚ Sun' : '▶ Sun';
    wb.classList.toggle('active', state.playing);
  }
}
document.getElementById('btn-play').addEventListener('click', () => {
  state.playing = !state.playing;
  syncPlayButton();
});
document.getElementById('wpad-playday')?.addEventListener('click', () => {
  state.playing = !state.playing;
  syncPlayButton();
});
document.getElementById('btn-play-speed')?.addEventListener('click', (e) => {
  const speeds = [0.5, 1.0, 2.0];
  const next = speeds[(speeds.indexOf(state.playSpeed) + 1) % speeds.length];
  state.playSpeed = next;
  e.currentTarget.textContent = `${next}×`;
});

document.querySelectorAll('[data-time]').forEach((b) => {
  b.addEventListener('click', () => {
    state.timeHours = parseFloat(b.dataset.time);
    timeSlider.value = state.timeHours;
    state.playing = false;
    syncPlayButton();
    updateSolar();
  });
});

const doySlider = document.getElementById('doy-slider');
const dateInput = document.getElementById('date-input');
function setDayOfYear(doy) {
  state.doy = Math.max(1, Math.min(365, Math.round(doy)));
  doySlider.value = state.doy;
  dateInput.value = formatISO(state.doy, state.year);
  document.querySelectorAll('#season-btns .seg-btn').forEach((b) => {
    b.classList.toggle('active', Math.abs(parseInt(b.dataset.doy, 10) - state.doy) <= 1);
  });
  rebuildSunArc();
  updateExposureUI();
}
document.querySelectorAll('#season-btns .seg-btn').forEach((b) => {
  b.addEventListener('click', () => setDayOfYear(parseInt(b.dataset.doy, 10)));
});
doySlider.addEventListener('input', () => setDayOfYear(parseInt(doySlider.value, 10)));
dateInput.addEventListener('change', () => {
  if (dateInput.value) {
    state.year = parseInt(dateInput.value.slice(0, 4), 10) || 2026;
    setDayOfYear(dateToDayOfYear(dateInput.value));
  }
});

// Editable Ceiling Height (default 9.5 ft!)
const ceilSlider = document.getElementById('ceiling-slider');
const ceilNum = document.getElementById('ceiling-num');
const ceilM = document.getElementById('ceiling-m');
function setCeilingFt(val) {
  const ft = Math.max(7.5, Math.min(14, Number(val) || 9.5));
  state.ceilingFt = ft;
  ceilSlider.value = ft;
  ceilNum.value = ft.toFixed(1);
  ceilM.textContent = state.unitSystem === 'ft'
    ? `(${formatLength(ft * FT_TO_M, 'ftin')})`
    : `(${(ft * FT_TO_M).toFixed(2)} m)`;
  rebuildGeometry();
}
ceilSlider.addEventListener('input', () => setCeilingFt(ceilSlider.value));
ceilNum.addEventListener('change', () => setCeilingFt(ceilNum.value));
document.querySelectorAll('[data-ceil]').forEach((b) => {
  b.addEventListener('click', () => setCeilingFt(parseFloat(b.dataset.ceil)));
});

// Person Height slider (FPS eye height!)
const personHSlider = document.getElementById('person-h-slider');
personHSlider.addEventListener('input', () => {
  fps.setPersonHeightCm(parseInt(personHSlider.value, 10));
  syncPersonHeightUI();
});

const floorSlider = document.getElementById('floor-slider');
const floorVal = document.getElementById('floor-val');
function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
floorSlider.addEventListener('input', () => {
  state.floorLevel = parseInt(floorSlider.value, 10);
  floorVal.textContent = `${ordinal(state.floorLevel)} / 16`;
  rebuildGeometry();
});

// Toggles
const bindChk = (id, key, onChange) => {
  const el = document.getElementById(id);
  el.addEventListener('change', () => {
    state[key] = el.checked;
    onChange(el.checked);
  });
};
bindChk('chk-roof', 'showRoof', () => rebuildGeometry());
bindChk('chk-slab-shadow', 'upperSlabShadow', () => rebuildGeometry());
bindChk('chk-context', 'showContext', () => rebuildGeometry());
bindChk('chk-sunpath', 'showSunPath', (v) => {
  if (sunArcObj) sunArcObj.group.visible = v && state.mode !== 'walk';
  if (northArrowObj) northArrowObj.visible = v && state.mode !== 'walk';
  if (walkSkySunObj) walkSkySunObj.arcGroup.visible = v && (state.mode === 'walk' || qs.has('pano'));
});
bindChk('chk-furniture', 'showFurniture', (v) => { furnitureGroup.visible = v; });
bindChk('chk-labels', 'showLabels', () => updateLabels());
bindChk('chk-dimensions', 'showDimensions', () => updateLabels());
bindChk('chk-interior-lights', 'interiorLights', (v) => { interiorLightGroup.visible = v; });
bindChk('chk-glass-rail', 'glassRail', () => rebuildGeometry());
bindChk('chk-wood-floor', 'woodFloor', () => rebuildGeometry());
bindChk('chk-horizon', 'showHorizon', () => { updateSolar(); updateHorizonLabels(); });
bindChk('chk-horizon-labels', 'showHorizonLabels', () => updateHorizonLabels());

// Atmospheric Haze / Clarity control slider (0% Crystal Clear -> 100% Misty!)
const hazeSlider = document.getElementById('haze-slider');
const hazeValEl = document.getElementById('haze-val');
function setHazePct(pct) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  state.haze = clamped / 100;
  if (hazeSlider) hazeSlider.value = String(Math.round(clamped));
  if (hazeValEl) hazeValEl.textContent = `${Math.round(clamped)}%`;
  updateSolar();
}
if (hazeSlider) hazeSlider.addEventListener('input', () => setHazePct(hazeSlider.value));
document.querySelectorAll('[data-haze]').forEach((b) => {
  b.addEventListener('click', () => setHazePct(Number(b.dataset.haze)));
});

// Guided Auto Walkthrough controls
document.getElementById('btn-autotour-play').addEventListener('click', () => {
  if (autoTour.active && !autoTour.paused) pauseAutoTour();
  else startAutoTour();
});
document.getElementById('btn-autotour-stop').addEventListener('click', () => stopAutoTour());
document.getElementById('btn-tour-pill-toggle').addEventListener('click', () => {
  if (autoTour.paused) startAutoTour();
  else pauseAutoTour();
});
document.getElementById('btn-tour-pill-stop').addEventListener('click', () => stopAutoTour());
const speedSlider = document.getElementById('autotour-speed');
const speedValEl = document.getElementById('autotour-speed-val');
if (speedSlider) {
  speedSlider.addEventListener('input', () => {
    autoTour.speed = Number(speedSlider.value) || 1.0;
    if (speedValEl) speedValEl.textContent = `${autoTour.speed.toFixed(1)}×`;
  });
}
bindChk('chk-autofade-hud', 'autoFadeHud', (v) => {
  if (!v) {
    clearTimeout(hudFadeTimer);
    document.body.classList.remove('hud-dimmed');
  }
});
document.getElementById('chk-headbob').addEventListener('change', (e) => {
  fps.state.headBobEnabled = e.target.checked;
});
document.getElementById('btn-doors-open').addEventListener('click', () => setAllDoors(true));
document.getElementById('btn-doors-close').addEventListener('click', () => setAllDoors(false));
document.getElementById('curtain-master-slider').addEventListener('input', (e) => {
  setAllCurtains(Number(e.target.value) / 100);
});
document.getElementById('btn-curtains-open').addEventListener('click', () => setAllCurtains(0));
document.getElementById('btn-curtains-close').addEventListener('click', () => setAllCurtains(1));
document.getElementById('btn-export-spec').addEventListener('click', () => {
  const payload = buildUnitSpecExport(state, FURNITURE_CATALOG);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Apartment_3BHK_F${state.floorLevel}_Spec_v1.8.0.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
});

// Advanced alignment & location (synced with floating Manual North Alignment Bar!)
const northSlider = document.getElementById('north-slider');
const northVal = document.getElementById('north-val');
const facadeDegEl = document.getElementById('facade-deg');
const compassCaption = document.getElementById('compass-caption');
const northBar = document.getElementById('north-bar');
const nbSlider = document.getElementById('nb-slider');
const nbNorthNum = document.getElementById('nb-north-num');
const nbFacadeNum = document.getElementById('nb-facade-num');

function setNorthPlanDeg(deg) {
  const norm = ((Number(deg) % 360) + 360) % 360;
  state.northPlanDeg = Math.round(norm * 2) / 2;
  northSlider.value = state.northPlanDeg;
  nbSlider.value = state.northPlanDeg;
  nbNorthNum.value = state.northPlanDeg.toFixed(1);
  const facAz = facadeAzimuth(state.northPlanDeg);
  nbFacadeNum.value = facAz.toFixed(1);
  northVal.textContent = `${state.northPlanDeg.toFixed(1)}°`;
  facadeDegEl.textContent = `${Math.round(facAz)}° ${compassLabel(facAz)}`;
  compassCaption.textContent = `N · ${Math.round(state.northPlanDeg)}°`;
  rebuildSunArc();
  updateExposureUI();
}

function updateAlignUI() {
  setNorthPlanDeg(state.northPlanDeg);
}

northSlider.addEventListener('input', () => setNorthPlanDeg(northSlider.value));
nbSlider.addEventListener('input', () => setNorthPlanDeg(nbSlider.value));
nbNorthNum.addEventListener('change', () => setNorthPlanDeg(nbNorthNum.value));
nbFacadeNum.addEventListener('change', () => setNorthPlanDeg(180 - Number(nbFacadeNum.value)));
document.querySelectorAll('#north-bar [data-nudge]').forEach((b) => {
  b.addEventListener('click', () => setNorthPlanDeg(state.northPlanDeg + Number(b.dataset.nudge)));
});
document.getElementById('nb-reset').addEventListener('click', () => setNorthPlanDeg(DEFAULT_LOCATION.northPlanDeg));
document.getElementById('nb-close').addEventListener('click', () => northBar.classList.add('hidden'));
document.getElementById('compass-wrap').addEventListener('click', () => northBar.classList.toggle('hidden'));

document.getElementById('lat-input').addEventListener('change', (e) => {
  state.lat = parseFloat(e.target.value) || DEFAULT_LOCATION.lat;
  rebuildSunArc();
  updateExposureUI();
});
document.getElementById('lon-input').addEventListener('change', (e) => {
  state.lon = parseFloat(e.target.value) || DEFAULT_LOCATION.lon;
  rebuildSunArc();
  updateExposureUI();
});
document.getElementById('btn-reset-align').addEventListener('click', () => {
  state.lat = DEFAULT_LOCATION.lat;
  state.lon = DEFAULT_LOCATION.lon;
  document.getElementById('lat-input').value = state.lat;
  document.getElementById('lon-input').value = state.lon;
  setNorthPlanDeg(DEFAULT_LOCATION.northPlanDeg);
});

// Toast notification helper
let toastTimer = null;
function showToast(msg, ms = 2400) {
  const el = document.getElementById('toast-pill');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

// Dollhouse / Orbit left-drag Pan toggle (for trackpads, iPads, & phones!)
function setPanMode(on) {
  state.panMode = !!on && state.mode === 'orbit';
  orbit.mouseButtons.LEFT = state.panMode ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  orbit.touches.ONE = state.panMode ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  document.body.classList.toggle('pan-mode', state.panMode);
  const topBtn = document.getElementById('btn-orbit-pan');
  const panBtn = document.getElementById('btn-panel-pan');
  if (topBtn) {
    topBtn.classList.toggle('active', state.panMode);
    topBtn.textContent = state.panMode ? '✋ Panning' : '✋ Pan';
  }
  if (panBtn) {
    panBtn.textContent = state.panMode ? '🔄 Left-Drag: Pan' : '✋ Left-Drag: Orbit';
  }
  if (state.mode === 'orbit') {
    document.getElementById('mode-hint').textContent = state.panMode
      ? 'Left-drag to PAN · Scroll/pinch zoom · Press P for Orbit'
      : 'Drag orbit · Right/2-finger pan · Scroll zoom · P pan';
  }
}
document.getElementById('btn-orbit-pan').addEventListener('click', () => setPanMode(!state.panMode));
document.getElementById('btn-panel-pan').addEventListener('click', () => setPanMode(!state.panMode));
document.getElementById('btn-reset-view').addEventListener('click', () => jumpToRoom('overview'));

// Auto-translucent HUD while dragging/panning/zooming/walking
let hudFadeTimer = null;
let pointerOnCanvas = false;
function bumpHudDim() {
  if (!state.autoFadeHud || document.body.classList.contains('hud-hidden')) return;
  document.body.classList.add('hud-dimmed');
  clearTimeout(hudFadeTimer);
  hudFadeTimer = setTimeout(() => {
    if (!pointerOnCanvas) document.body.classList.remove('hud-dimmed');
  }, 1100);
}
function clearHudDim() {
  pointerOnCanvas = false;
  clearTimeout(hudFadeTimer);
  document.body.classList.remove('hud-dimmed');
}
renderer.domElement.addEventListener('pointerdown', () => {
  pointerOnCanvas = true;
  if (autoTour.active && !autoTour.paused) pauseAutoTour();
  bumpHudDim();
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (pointerOnCanvas || e.buttons > 0 || document.pointerLockElement === renderer.domElement) bumpHudDim();
});
window.addEventListener('pointerup', () => {
  if (pointerOnCanvas) { pointerOnCanvas = false; bumpHudDim(); }
});
renderer.domElement.addEventListener('wheel', () => bumpHudDim(), { passive: true });
renderer.domElement.addEventListener('touchmove', () => bumpHudDim(), { passive: true });
['#hud-top', '#compass-wrap', '#panel', '#minimap-wrap'].forEach((sel) => {
  const el = document.querySelector(sel);
  if (!el) return;
  el.addEventListener('pointerenter', () => clearHudDim());
  el.addEventListener('pointerdown', () => clearHudDim());
});

// Mobile Gyroscope AR Look button + Re-center
const gyroBtn = document.getElementById('wpad-gyro');
const recenterBtn = document.getElementById('wpad-recenter');
gyroBtn.addEventListener('click', async () => {
  if (fps.state.gyroEnabled) {
    fps.disableGyro();
    gyroBtn.classList.remove('active');
    recenterBtn.classList.add('hidden');
    showToast('Gyro AR look off');
    return;
  }
  const res = await fps.enableGyro();
  if (res.ok) {
    gyroBtn.classList.add('active');
    recenterBtn.classList.remove('hidden');
    showToast('Gyro AR active — move phone to look around');
  } else {
    showToast(res.reason || 'Gyroscope unavailable — drag canvas to aim', 3200);
  }
});
recenterBtn.addEventListener('click', () => {
  fps.recenterGyro();
  showToast('Heading re-centered');
});

// Collapsible HUD controls (Global Hide/Show, Brand Card, Compass, Minimap, Expand/Collapse All sections)
function setHudHidden(hidden) {
  document.body.classList.toggle('hud-hidden', !!hidden);
  document.getElementById('btn-hud-show').classList.toggle('hidden', !hidden);
}
document.getElementById('btn-hud-hide').addEventListener('click', () => setHudHidden(true));
document.getElementById('btn-hud-show').addEventListener('click', () => setHudHidden(false));

document.getElementById('btn-brand-collapse').addEventListener('click', (e) => {
  e.stopPropagation();
  const c = document.getElementById('brand-card').classList.toggle('collapsed');
  e.target.textContent = c ? '+' : '−';
});

document.getElementById('btn-compass-collapse').addEventListener('click', (e) => {
  e.stopPropagation();
  const c = document.getElementById('compass-wrap').classList.toggle('collapsed');
  e.target.textContent = c ? '+' : '−';
});

document.getElementById('btn-minimap-collapse').addEventListener('click', (e) => {
  e.stopPropagation();
  const c = document.getElementById('minimap-wrap').classList.toggle('collapsed');
  e.target.textContent = c ? '+' : '−';
});

document.getElementById('btn-sec-expand').addEventListener('click', () => {
  document.querySelectorAll('#panel-body > details.ctrl-section').forEach((d) => { d.open = true; });
});
document.getElementById('btn-sec-collapse').addEventListener('click', () => {
  document.querySelectorAll('#panel-body > details.ctrl-section').forEach((d) => { d.open = false; });
});

// Auto-open Measure section when Measure Tool activates
const origMeasureToggle = measureToggleBtn;
void origMeasureToggle;
measureToggleBtn.addEventListener('click', () => {
  if (measureTool.state.active) document.getElementById('measure-section').open = true;
});

// On-screen Walkthrough Navigation Pad (multi-touch & mouse!)
document.querySelectorAll('#walk-pad [data-wdir]').forEach((btn) => {
  const dir = btn.dataset.wdir;
  const down = (e) => {
    e.preventDefault();
    if (autoTour.active && !autoTour.paused) pauseAutoTour();
    fps.setVirtualInput(dir, true);
    btn.classList.add('active');
  };
  const up = () => {
    fps.setVirtualInput(dir, false);
    btn.classList.remove('active');
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
});

let turnTimer = null;
const bindTurnBtn = (id, delta) => {
  const btn = document.getElementById(id);
  const start = (e) => {
    e.preventDefault();
    fps.turnYaw(delta);
    clearInterval(turnTimer);
    turnTimer = setInterval(() => fps.turnYaw(delta * 0.55), 40);
  };
  const stop = () => { clearInterval(turnTimer); turnTimer = null; };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('pointerleave', stop);
};
bindTurnBtn('wpad-turn-l', 0.08);
bindTurnBtn('wpad-turn-r', -0.08);

document.getElementById('wpad-crouch').addEventListener('click', (e) => {
  const on = fps.toggleCrouch();
  e.currentTarget.classList.toggle('active', on);
});
document.getElementById('wpad-door').addEventListener('click', () => toggleNearestDoor());
document.getElementById('wpad-tour').addEventListener('click', () => {
  if (autoTour.active && !autoTour.paused) pauseAutoTour();
  else startAutoTour();
});
document.getElementById('wpad-exit').addEventListener('click', () => { stopAutoTour(); setMode('orbit'); });

document.getElementById('btn-help').addEventListener('click', () => toggleHelpModal());
document.getElementById('btn-help-close').addEventListener('click', () => setHelpModal(false));
document.getElementById('btn-help-done').addEventListener('click', () => setHelpModal(false));
document.getElementById('help-modal').addEventListener('click', (e) => {
  if (e.target.id === 'help-modal') setHelpModal(false);
});
document.querySelectorAll('#unit-btns [data-unit]').forEach((b) => {
  b.addEventListener('click', () => setUnitSystem(b.dataset.unit));
});

function setHelpModal(open) {
  const modal = document.getElementById('help-modal');
  modal.classList.toggle('hidden', !open);
  if (open && document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock?.();
  }
}
function toggleHelpModal() {
  const modal = document.getElementById('help-modal');
  setHelpModal(modal.classList.contains('hidden'));
}
function setHelpTab(tabId) {
  document.querySelectorAll('#help-tabs [data-htab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.htab === tabId);
  });
  document.querySelectorAll('.htab-pane[data-hpane]').forEach((p) => {
    p.classList.toggle('hidden', p.dataset.hpane !== tabId);
  });
}
document.querySelectorAll('#help-tabs [data-htab]').forEach((b) => {
  b.addEventListener('click', () => setHelpTab(b.dataset.htab));
});
document.querySelectorAll('[data-hact]').forEach((b) => {
  b.addEventListener('click', () => {
    const act = b.dataset.hact;
    setHelpModal(false);
    if (act === 'walk') setMode('walk');
    else if (act === 'top') jumpToRoom('top');
    else if (act === 'measure') measureTool.setActive(true);
    else if (act === 'dawn') { state.timeHours = 7.75; timeSlider.value = 7.75; updateSolar(); }
    else if (act === 'zenith') { setDayOfYear(116); state.timeHours = 12.2; timeSlider.value = 12.2; updateSolar(); }
    else if (act === 'align') { jumpToRoom('top'); northBar.classList.remove('hidden'); }
    else if (act === 'hide-hud') setHudHidden(true);
    else if (act === 'horizon-labels') {
      state.showHorizonLabels = !state.showHorizonLabels;
      document.getElementById('chk-horizon-labels').checked = state.showHorizonLabels;
      updateHorizonLabels();
    }
    else if (act === 'unit-ft') setUnitSystem('ft');
    else if (act === 'unit-m') setUnitSystem('m');
  });
});
document.querySelectorAll('[data-htour]').forEach((b) => {
  b.addEventListener('click', () => {
    const rid = b.dataset.htour;
    setHelpModal(false);
    if (['living', 'kitchen', 'bed3'].includes(rid)) jumpToRoom(rid, true);
    else jumpToRoom(rid);
  });
});

// Resize handler
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Initial Build & Main Loop ----
const qs = new URLSearchParams(window.location.search);
if (qs.has('time')) { state.timeHours = parseFloat(qs.get('time')) || state.timeHours; timeSlider.value = state.timeHours; }
if (qs.has('doy')) {
  state.doy = parseInt(qs.get('doy'), 10) || state.doy;
  doySlider.value = state.doy;
  dateInput.value = formatISO(state.doy, state.year);
  document.querySelectorAll('#season-btns .seg-btn').forEach((b) => {
    b.classList.toggle('active', Math.abs(parseInt(b.dataset.doy, 10) - state.doy) <= 1);
  });
}
if (qs.has('ceil')) { state.ceilingFt = parseFloat(qs.get('ceil')) || state.ceilingFt; ceilSlider.value = state.ceilingFt; ceilNum.value = state.ceilingFt.toFixed(1); ceilM.textContent = `(${(state.ceilingFt * FT_TO_M).toFixed(2)} m)`; }
if (qs.has('roof')) { state.showRoof = qs.get('roof') === '1'; document.getElementById('chk-roof').checked = state.showRoof; }
if (qs.has('context')) { state.showContext = qs.get('context') !== '0'; document.getElementById('chk-context').checked = state.showContext; }
if (qs.has('floor')) { state.floorLevel = Math.max(2, Math.min(16, parseInt(qs.get('floor'), 10) || 10)); floorSlider.value = state.floorLevel; }
if (qs.has('north')) { state.northPlanDeg = ((parseFloat(qs.get('north')) % 360) + 360) % 360; }
if (qs.has('align') && qs.get('align') === '1') { northBar.classList.remove('hidden'); }
if (qs.has('labels')) { state.showLabels = qs.get('labels') !== '0'; document.getElementById('chk-labels').checked = state.showLabels; }
if (qs.has('horizon')) { state.showHorizon = qs.get('horizon') !== '0'; document.getElementById('chk-horizon').checked = state.showHorizon; }
if (qs.has('doors')) {
  const open = qs.get('doors') !== 'closed';
  for (const id of ['door_ed', 'door_bed1', 'door_bed2', 'door_bed3', 'door_toi1', 'door_toi2', 'door_toi3', 'door_dw1', 'door_dd1']) {
    state.doorOpenMap[id] = open;
  }
}
if (qs.has('curtains')) {
  const v = Math.max(0, Math.min(1, parseFloat(qs.get('curtains')) || 0));
  for (const k of ['living', 'bed1', 'bed2', 'bed3']) state.curtainStateMap[k] = v;
}
for (const k of ['living', 'bed1', 'bed2', 'bed3']) {
  if (qs.has(`curtain_${k}`)) {
    state.curtainStateMap[k] = Math.max(0, Math.min(1, parseFloat(qs.get(`curtain_${k}`)) || 0));
  }
}
if (qs.get('panel') === '0') { document.body.classList.add('panel-collapsed'); document.getElementById('btn-toggle-panel').textContent = '+'; }
else if (!qs.has('panel') && window.innerWidth <= 820) {
  // Mobile/small tablet: start cleanly with Controls drawer & Minimap collapsed!
  document.body.classList.add('panel-collapsed');
  document.getElementById('btn-toggle-panel').textContent = '+';
  document.getElementById('minimap-wrap').classList.add('collapsed');
  document.getElementById('btn-minimap-collapse').textContent = '+';
}
if (qs.get('hlabels') === '1') {
  state.showHorizonLabels = true;
  document.getElementById('chk-horizon-labels').checked = true;
}
if (qs.get('hud') === '0') {
  setHudHidden(true);
}
if (qs.get('dim') === '1') {
  document.body.classList.add('hud-dimmed');
}
if (qs.get('pan') === '1') {
  setPanMode(true);
}
if (qs.get('expand') === 'all') {
  document.querySelectorAll('#panel-body > details.ctrl-section').forEach((d) => { d.open = true; });
}
if (qs.has('haze')) {
  setHazePct(parseFloat(qs.get('haze')) * (parseFloat(qs.get('haze')) <= 1.0 ? 100 : 1));
}
if (qs.has('autotour') && qs.get('autotour') === '1') {
  const startT = qs.has('tour_t') ? parseFloat(qs.get('tour_t')) : 0.0;
  setTimeout(() => {
    startAutoTour(startT);
    if (qs.get('tour_pause') === '1') pauseAutoTour();
  }, 150);
}
if (qs.has('pano')) {
  // Full-frame directional horizon views (East from Sitout balcony, North/South from clear 10F+ vantage!)
  const pdir = qs.get('pano').toLowerCase();
  const dirAz = { north: 0, east: 72, south: 162, west: 265 }[pdir] ?? 72;
  const lookVec = sunToWorldDir(0, dirAz, state.northPlanDeg);
  if (pdir === 'east') {
    state.mode = 'walk';
    orbit.enabled = false;
    fps.setActive(true);
    if (sunArcObj) sunArcObj.group.visible = false;
    if (northArrowObj) northArrowObj.visible = false;
    document.body.classList.add('walk-mode');
    document.getElementById('crosshair').classList.remove('hidden');
    document.getElementById('walk-banner').classList.remove('hidden');
    document.getElementById('walk-pad').classList.remove('hidden');
    document.getElementById('btn-orbit-pan').classList.add('hidden');
    camera.position.set(12.19, 1.59, 0.35);
    camera.lookAt(12.19 + lookVec.x * 200, 1.59 - 4, 0.35 + lookVec.z * 200);
    syncYawPitchFromCamera();
  } else {
    // Use Orbit mode at elevated clear sightline so camera height stays fixed on North/South/West vistas
    if (sunArcObj) sunArcObj.group.visible = false;
    if (northArrowObj) northArrowObj.visible = false;
    const posMap = {
      north: [28.0, 22.0, -4.0],
      south: [-18.0, 22.0, -4.0],
      west:  [8.30, 18.0, -28.0],
    };
    const pt = posMap[pdir] || posMap.north;
    camera.position.set(pt[0], pt[1], pt[2]);
    orbit.target.set(pt[0] + lookVec.x * 120, pt[1] - 4, pt[2] + lookVec.z * 120);
    orbit.update();
  }
}
if (qs.get('scroll') === 'doors') {
  document.getElementById('doors-curtains-section').open = true;
  setTimeout(() => {
    const sec = document.getElementById('doors-curtains-section');
    if (sec) sec.scrollIntoView({ block: 'center' });
  }, 150);
}
if (qs.has('unit')) {
  setUnitSystem(qs.get('unit'));
}
if (qs.get('dims') === '1') {
  state.showDimensions = true;
  document.getElementById('chk-dimensions').checked = true;
  refreshRoomLabelDims();
}
if (qs.get('help') === '1') {
  setHelpModal(true);
  if (qs.has('htab')) setHelpTab(qs.get('htab'));
}
if (qs.has('munit')) {
  measureTool.setUnit(qs.get('munit'));
}
if (qs.get('measure') === 'demo') {
  // Showcase exact surface-to-surface measurements: clear ceiling height, diagonal opening, & room width!
  document.getElementById('measure-section').open = true;
  measureTool.addMeasurement(new THREE.Vector3(10.37, 0.0, -3.50), new THREE.Vector3(10.37, 2.80, -3.50));
  measureTool.addMeasurement(new THREE.Vector3(11.01, 0.0, -1.27), new THREE.Vector3(13.37, 2.15, -1.27));
  measureTool.addMeasurement(new THREE.Vector3(3.65, 0.02, -2.10), new THREE.Vector3(7.00, 0.02, -2.10));
  measureTool.setActive(true);
}
if (qs.get('scroll') === 'measure') {
  document.getElementById('measure-section').open = true;
  setTimeout(() => {
    const sec = document.getElementById('measure-section');
    if (sec) sec.scrollIntoView({ block: 'center' });
  }, 150);
}

rebuildGeometry();
syncPlayButton();

if (qs.has('room')) {
  const rid = qs.get('room');
  if (rid === 'overview') {
    camera.position.set(8.6, 17.8, 13.8);
    orbit.target.set(7.6, 0.8, -4.4);
    orbit.update();
  } else if (rid === 'top') {
    northBar.classList.remove('hidden');
    camera.position.set(7.2, 31.0, -4.25);
    orbit.target.set(7.2, 0.0, -4.3);
    orbit.update();
  } else if (rid === 'society') {
    camera.position.set(-46, 232, 168);
    orbit.target.set(-42, -12, -26);
    orbit.update();
  } else if (rid === 'exterior') {
    camera.position.set(9.6, 5.4, 15.8);
    orbit.target.set(7.2, 1.5, -1.2);
    orbit.update();
  } else {
    const r = ROOMS.find((x) => x.id === rid);
    if (r && r.cam) {
      const eyeY = Math.min(fps.state.currentEyeM, state.ceilingFt * FT_TO_M - 0.22);
      camera.position.set(r.cam[0], eyeY, -r.cam[1]);
      orbit.target.set(r.look[0], Math.max(1.0, eyeY - 0.08), -r.look[1]);
      orbit.update();
      if (qs.get('mode') === 'walk') {
        state.mode = 'walk';
        orbit.enabled = false;
        fps.setActive(true);
        if (sunArcObj) sunArcObj.group.visible = false;
        if (northArrowObj) northArrowObj.visible = false;
        document.body.classList.add('walk-mode');
        document.querySelectorAll('#mode-btns .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'walk'));
        document.getElementById('crosshair').classList.remove('hidden');
        document.getElementById('walk-banner').classList.remove('hidden');
        document.getElementById('walk-pad').classList.remove('hidden');
        document.getElementById('btn-orbit-pan').classList.add('hidden');
        syncYawPitchFromCamera();
      }
    }
  }
}

if (qs.has('cam') && qs.has('tgt')) {
  const c = qs.get('cam').split(',').map(Number);
  const g = qs.get('tgt').split(',').map(Number);
  if (c.length === 3 && g.length === 3 && c.every(Number.isFinite) && g.every(Number.isFinite)) {
    camera.position.set(c[0], c[1], c[2]);
    if (qs.get('mode') === 'walk') {
      camera.lookAt(g[0], g[1], g[2]);
      state.mode = 'walk';
      orbit.enabled = false;
      fps.setActive(true);
      if (sunArcObj) sunArcObj.group.visible = false;
      if (northArrowObj) northArrowObj.visible = false;
      document.body.classList.add('walk-mode');
      document.querySelectorAll('#mode-btns .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'walk'));
      document.getElementById('crosshair').classList.remove('hidden');
      document.getElementById('walk-banner').classList.remove('hidden');
      document.getElementById('walk-pad').classList.remove('hidden');
      document.getElementById('btn-orbit-pan').classList.add('hidden');
      syncYawPitchFromCamera();
      updateSolar();
    } else {
      orbit.target.set(g[0], g[1], g[2]);
      orbit.update();
    }
  }
}

const clock = new THREE.Clock();
const camDir = new THREE.Vector3();
const compassPitchEl = document.getElementById('compass-pitch');
const camPitchValEl = document.getElementById('cam-pitch-val');
const camEyeValEl = document.getElementById('cam-eye-val');
const walkPitchEl = document.getElementById('walk-pitch');

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());

  if (state.playing) {
    state.timeHours += dt * 1.1 * state.playSpeed;
    if (state.timeHours > 19.0) state.timeHours = 5.5;
    timeSlider.value = state.timeHours;
    updateSolar();
  }

  if (tween) {
    tween.t += dt / tween.dur;
    const u = Math.min(1, tween.t);
    const ease = 1 - Math.pow(1 - u, 3);
    camera.position.lerpVectors(tween.fromPos, tween.toPos, ease);
    orbit.target.lerpVectors(tween.fromTarget, tween.toTarget, ease);
    if (u >= 1) tween = null;
  }

  if (state.mode === 'orbit') {
    orbit.update();
    // Hide sun path ring & north arrow line when zoomed tightly inside unit/at windows
    // so zero wireframe lines ever cross East Lake or room vistas!
    const dist = camera.position.distanceTo(orbit.target);
    const arcVis = state.showSunPath && !qs.has('pano') && dist >= 11.5;
    if (sunArcObj) sunArcObj.group.visible = arcVis;
    if (northArrowObj) northArrowObj.visible = arcVis;
    if (walkSkySunObj) {
      const showSkySun = dist < 11.5 || qs.has('pano');
      walkSkySunObj.group.visible = showSkySun;
      walkSkySunObj.arcGroup.visible = state.showSunPath && showSkySun;
    }
    sunbeamShafts.group.visible = dist < 34;
    if (societyRoot) {
      const apron = societyRoot.getObjectByName('surroundApron');
      if (apron) apron.visible = !qs.has('pano') && dist > 52;
    }
  } else {
    if (walkSkySunObj) {
      walkSkySunObj.group.visible = true;
      walkSkySunObj.arcGroup.visible = state.showSunPath;
    }
    sunbeamShafts.group.visible = true;
    if (societyRoot) {
      const apron = societyRoot.getObjectByName('surroundApron');
      if (apron) apron.visible = false;
    }
    if (autoTour.active && !autoTour.paused) {
      autoTour.t = (autoTour.t + (dt * autoTour.speed) / autoTour.durationSec) % 1.0;
      applyTourFrame(autoTour.t);
      syncTourUI();
    } else {
      updateWalkthrough(dt);
      if (fps.isMoving()) bumpHudDim();
    }
  }

  // Smooth animated door swing (supports double-leaf DD1 via extraPivots!)
  const doorBlend = 1 - Math.exp(-9.0 * dt);
  for (const d of activeDoors) {
    const targetRot = d.isOpen ? d.openRot : d.closedRot;
    if (Math.abs(d.currentRot - targetRot) > 0.001) {
      d.currentRot = THREE.MathUtils.lerp(d.currentRot, targetRot, doorBlend);
      d.pivot.rotation.y = d.currentRot;
      if (d.extraPivots) {
        const frac = Math.abs(d.openRot) > 0.001 ? Math.abs(d.currentRot / d.openRot) : 0;
        for (const ep of d.extraPivots) {
          ep.pivot.rotation.y = ep.openRot * frac;
        }
      }
    }
  }

  renderer.render(scene, camera);

  // Sync overlays
  camera.getWorldDirection(camDir);
  minimap.render({ camPos: camera.position, camLookDir: camDir, sunPos: currentSunPos, northPlanDeg: state.northPlanDeg });
  compass.render({ camForwardXZ: camDir, northPlanDeg: state.northPlanDeg, sunPos: currentSunPos });
  updateLabels();
  updateHorizonLabels();
  measureTool.updateLabels(camera, window.innerWidth, window.innerHeight);

  // Live viewer eye pitch angle readout (0.0° = level horizon, + up, - down)
  const pitchDeg = THREE.MathUtils.radToDeg(Math.asin(Math.max(-1, Math.min(1, camDir.y))));
  const absP = Math.abs(pitchDeg);
  const signStr = absP < 0.05 ? '' : (pitchDeg > 0 ? '+' : '-');
  const arrow = absP < 0.25 ? '—' : (pitchDeg > 0 ? '↑' : '↓');
  const pitchStr = `${signStr}${absP.toFixed(1)}° ${arrow}`;
  const eyeStr = fmtGlobalLen(camera.position.y);
  const key = `${pitchStr}|${eyeStr}`;
  if (key !== lastPitchUpdate) {
    lastPitchUpdate = key;
    if (compassPitchEl) compassPitchEl.textContent = `Pitch ${pitchStr}`;
    if (camPitchValEl) camPitchValEl.textContent = pitchStr;
    if (camEyeValEl) camEyeValEl.textContent = eyeStr;
    if (walkPitchEl) walkPitchEl.textContent = `Pitch ${pitchStr} · Eye ${eyeStr}`;
  }
}

// Expose tiny debug hook for automated visual verification screenshots
window.__app = {
  state,
  camera,
  orbit,
  setState(patch) {
    Object.assign(state, patch);
    if ('ceilingFt' in patch) setCeilingFt(patch.ceilingFt);
    if ('doy' in patch) setDayOfYear(patch.doy);
    if ('timeHours' in patch) { timeSlider.value = patch.timeHours; updateSolar(); }
    if ('mode' in patch) setMode(patch.mode);
    if ('showRoof' in patch) document.getElementById('chk-roof').checked = patch.showRoof;
    if ('showContext' in patch) document.getElementById('chk-context').checked = patch.showContext;
    rebuildGeometry();
    updateSolar();
  },
  jumpToRoom,
  setDoor,
  setAllDoors,
  setCurtain,
  setAllCurtains,
  setHazePct,
  startAutoTour,
  pauseAutoTour,
  stopAutoTour,
  measure: measureTool,
  setUnitSystem,
  setHelpModal,
  setHelpTab,
};

animate();
