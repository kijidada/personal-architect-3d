import * as THREE from 'three';

/**
 * Full-Frame 360° Horizon Panorama Dome — Sprint 1.8 (`1.00×` True Aspect Ratio!)
 * - Uses ALL 4 un-cropped `1344 × 756` (16:9) directional plates (N, E, S, W) at full
 *   native horizontal resolution (`5376 × 756` stitched canvas — zero 24% downscale!).
 * - Exact cylinder face match:
 *     r = 540 m  ->  90° quadrant arc width = 848.23 m
 *     16:9 aspect (1344 / 756 = 1.7778)  ->  plateWorldH = 848.23 / 1.7778 = 477.1 m
 *     Vertical stretch factor = 1.00× (zero tall/skinny hills or towers!)
 * - Closed canopy-green lower skirt + floor cap prevent steep downward balcony sky leaks.
 * - Real-time GLSL haze/clarity shader (`uHaze: 0..1`) reveals distant ridges crisply at 0%.
 */

const localLandmarkModules = import.meta.glob('./landmarks.local.js', { eager: true });
const localMod = Object.values(localLandmarkModules)[0];

// Fallback generic compass cues (default compass markers)
const GENERIC_LANDMARKS = [
  { id: 'cue_n', name: 'North Horizon (N)', az: 0,   elev: 6, note: 'True North bearing' },
  { id: 'cue_e', name: 'East Horizon (E)',  az: 90,  elev: 4, note: 'Sunrise bearing' },
  { id: 'cue_s', name: 'South Horizon (S)', az: 180, elev: 4, note: 'True South bearing' },
  { id: 'cue_w', name: 'West Horizon (W)',  az: 270, elev: 4, note: 'Sunset bearing' },
];

export const HORIZON_LANDMARKS = (localMod && Array.isArray(localMod.LOCAL_HORIZON_LANDMARKS))
  ? localMod.LOCAL_HORIZON_LANDMARKS
  : GENERIC_LANDMARKS;

export const HAS_LOCAL_LANDMARKS = Boolean(localMod && Array.isArray(localMod.LOCAL_HORIZON_LANDMARKS));

const PLATES = [
  { key: 'N', src: './horizon_north.jpg' },
  { key: 'E', src: './bengaluru_horizon.jpg' },
  { key: 'S', src: './horizon_south.jpg' },
  { key: 'W', src: './horizon_west.jpg' },
];

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const HORIZON_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HORIZON_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform vec3 uFogColor;
  uniform float uOpacity;
  uniform float uHaze;     // 0.0 = Crystal clear / dehazed, 1.0 = Heavy morning mist
  uniform float uHasMap;
  varying vec2 vUv;

  void main() {
    if (uHasMap < 0.5) discard;
    // Explicit horizontal flip (1.0 - vUv.x) renders CW N -> E -> S -> W un-mirrored from inside!
    vec4 tex = texture2D(uMap, vec2(1.0 - vUv.x, vUv.y));
    vec3 col = tex.rgb;

    // 1) Dehaze / Clarity enhancement when uHaze < 0.45 (horizon band sits at vUv.y ~ 0.44..0.60!)
    float clarity = clamp((0.45 - uHaze) / 0.45, 0.0, 1.0);
    float horizonBand = smoothstep(0.32, 0.48, vUv.y) * (1.0 - smoothstep(0.66, 0.84, vUv.y));
    float dehazeAmt = clarity * (0.20 + 0.80 * horizonBand);

    vec3 contrastCol = clamp((col - 0.22) * (1.0 + 0.28 * dehazeAmt) + 0.21, 0.0, 1.0);
    col = mix(col, pow(max(contrastCol, vec3(0.0001)), vec3(1.0 + 0.07 * dehazeAmt)), dehazeAmt);

    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = clamp(mix(vec3(luma), col, 1.0 + 0.22 * dehazeAmt), 0.0, 1.0);

    col *= uTint;

    // 2) Atmospheric haze veil when uHaze > 0.12 (strongest around distant horizon band)
    float mistAmt = smoothstep(0.12, 1.0, uHaze);
    float mistVert = 0.25 + 0.75 * smoothstep(0.10, 0.56, vUv.y);
    col = mix(col, uFogColor, clamp(mistAmt * 0.78 * mistVert, 0.0, 0.85));

    gl_FragColor = vec4(col, tex.a * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createHorizonBackdrop() {
  const uniforms = {
    uMap: { value: null },
    uTint: { value: new THREE.Color(0xffffff) },
    uFogColor: { value: new THREE.Color(0xd5e3f0) },
    uOpacity: { value: 0.99 },
    uHaze: { value: 0.18 },
    uHasMap: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: HORIZON_VERT,
    fragmentShader: HORIZON_FRAG,
    transparent: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  // Exact 1.00× aspect match for un-cropped 1344×756 (16:9) plates at r = 540 m:
  //   quadrant arc = (2π × 540) / 4 = 848.23 m  ->  16:9 world height = 477.1 m
  //   bottom 16 px skirt out of 772 px canvas -> total cylH = 487.2 m
  const cylR = 540;
  const cylH = 487.2;
  const geo = new THREE.CylinderGeometry(cylR, cylR, cylH, 96, 1, true);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'horizonDome';
  mesh.renderOrder = -1;
  // With horizon sitting ~52% down the full 16:9 frame (~235 m above cylinder bottom),
  // baseCylY = +8 m puts the horizon cleanly at ~-0.3° natural 10F eye level!
  const baseCylY = 8;
  mesh.position.set(-70, baseCylY, -35);

  // Lower canopy skirt + closed floor cap so steep downward balcony views never reveal sky/white void
  const skirtGeo = new THREE.CylinderGeometry(cylR + 0.5, cylR + 0.5, 420, 72, 1, false);
  const skirtMat = new THREE.MeshBasicMaterial({ color: 0x4c5942, side: THREE.BackSide, transparent: true, opacity: 1.0, depthWrite: false, fog: false });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.name = 'horizonSkirt';
  skirtMesh.renderOrder = -2;
  skirtMesh.position.set(0, -(cylH / 2 + 206), 0);
  mesh.add(skirtMesh);

  const floorCap = new THREE.Mesh(
    new THREE.CircleGeometry(cylR + 2, 72),
    new THREE.MeshBasicMaterial({ color: 0x4c5942, side: THREE.DoubleSide, transparent: true, opacity: 1.0, depthWrite: false, fog: false })
  );
  floorCap.rotation.x = -Math.PI / 2;
  floorCap.position.set(0, -(cylH / 2 - 2), 0);
  floorCap.renderOrder = -2;
  mesh.add(floorCap);

  let ready = false;
  Promise.all(PLATES.map((p) => loadImage(p.src))).then((imgs) => {
    if (!imgs.some(Boolean)) return;
    const pw = 1344; // Full native horizontal resolution (zero downscale!)
    const cw = pw * 4; // 5376 px
    const plateH = 756; // Full un-cropped 16:9 height (Option B!)
    const ch = 772; // +16 px seamless canopy skirt at bottom edge
    const overlap = 280; // Wide cosine feather across adjacent skies & trees

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');

    const groundGrad = ctx.createLinearGradient(0, plateH - 42, 0, ch);
    groundGrad.addColorStop(0.0, 'rgba(76, 89, 66, 0.0)');
    groundGrad.addColorStop(0.75, '#4c5942');
    groundGrad.addColorStop(1.0, '#4c5942');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, plateH - 42, cw, ch - (plateH - 42));

    const drawFull = (targetCtx, img, dx, dy, dw, dh) => {
      targetCtx.drawImage(img, dx, dy, dw, dh);
    };

    const tmp = document.createElement('canvas');
    tmp.width = pw + overlap;
    tmp.height = plateH;
    const tctx = tmp.getContext('2d');

    for (let i = 0; i < 4; i++) {
      if (imgs[i]) drawFull(ctx, imgs[i], i * pw, 0, pw, plateH);
    }

    // Feathered cross-blend pass for invisible 360° seams
    for (let i = 0; i < 4; i++) {
      const img = imgs[i];
      if (!img) continue;
      tctx.globalCompositeOperation = 'source-over';
      tctx.clearRect(0, 0, tmp.width, tmp.height);
      drawFull(tctx, img, 0, 0, tmp.width, tmp.height);

      tctx.globalCompositeOperation = 'destination-in';
      const mask = tctx.createLinearGradient(0, 0, tmp.width, 0);
      mask.addColorStop(0.0, 'rgba(0,0,0,0)');
      mask.addColorStop(overlap / tmp.width, 'rgba(0,0,0,1)');
      mask.addColorStop(1 - overlap / tmp.width, 'rgba(0,0,0,1)');
      mask.addColorStop(1.0, 'rgba(0,0,0,0)');
      tctx.fillStyle = mask;
      tctx.fillRect(0, 0, tmp.width, tmp.height);

      const xStart = i * pw - overlap / 2;
      ctx.drawImage(tmp, xStart, 0);
      if (xStart < 0) ctx.drawImage(tmp, cw + xStart, 0);
      if (xStart + tmp.width > cw) ctx.drawImage(tmp, xStart - cw, 0);
    }

    // Soft bottom blend into closed floor cap
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, plateH - 46, cw, ch - (plateH - 46));

    // Gentle high-sky smoothstep fade into the dynamic 3D Preetham sky (horizon sits near ~395 px;
    // distant hills peak sits near ~355 px — completely below the 220 px fade end so 100% opaque!)
    const imgData = ctx.getImageData(0, 0, cw, 240);
    const data = imgData.data;
    const fadeStart = 20;
    const fadeEnd = 220;
    for (let y = 0; y < imgData.height; y++) {
      let a = 1.0;
      if (y <= fadeStart) {
        a = 0.0;
      } else if (y < fadeEnd) {
        const t = (y - fadeStart) / (fadeEnd - fadeStart);
        a = t * t * (3 - 2 * t);
      }
      const alphaByte = Math.round(a * 255);
      const rowOffset = y * cw * 4;
      for (let x = 0; x < cw; x++) {
        data[rowOffset + x * 4 + 3] = Math.min(data[rowOffset + x * 4 + 3], alphaByte);
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;

    uniforms.uMap.value = tex;
    uniforms.uHasMap.value = 1.0;
    ready = true;
  });

  function update({ sunAltitude, northPlanDeg = 120, floorLevel = 10, visible = true, haze = 0.18, fogColor = null }) {
    mesh.visible = visible;
    const northRad = (northPlanDeg * Math.PI) / 180;
    mesh.rotation.y = Math.PI * 1.25 - northRad;
    mesh.position.y = baseCylY + (10 - floorLevel) * 1.4;
    uniforms.uHaze.value = Math.max(0, Math.min(1, Number(haze) || 0));
    if (fogColor) uniforms.uFogColor.value.copy(fogColor);

    if (!ready) return;
    if (sunAltitude <= -4) {
      uniforms.uTint.value.setHex(0x283244);
      uniforms.uOpacity.value = 0.90;
    } else if (sunAltitude <= 0) {
      const t = (sunAltitude + 4) / 4;
      uniforms.uTint.value.setHex(0x283244).lerp(new THREE.Color(0xd2976e), t);
      uniforms.uOpacity.value = 0.95;
    } else if (sunAltitude < 24) {
      // Richer golden-hour warmth so dawn/dusk sun movement shifts visibly across the skyline!
      const t = sunAltitude / 24;
      uniforms.uTint.value.setHex(0xffbe85).lerp(new THREE.Color(0xfffaf0), Math.pow(t, 0.72));
      uniforms.uOpacity.value = 0.985;
    } else {
      uniforms.uTint.value.setHex(0xffffff);
      uniforms.uOpacity.value = 0.985;
    }
  }

  return { mesh, update, landmarks: HORIZON_LANDMARKS, hasLocalLandmarks: HAS_LOCAL_LANDMARKS };
}
