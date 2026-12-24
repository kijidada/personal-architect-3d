import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

function finalizeTex(c, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Standard Finish Spec Phase 1 Standard: 800×800 mm warm ivory vitrified tile
export function createVitrifiedTexture(rx = 4, ry = 4) {
  const { c, ctx } = makeCanvas(512, 512);
  const rand = rng(101);
  ctx.fillStyle = '#ece6dc';
  ctx.fillRect(0, 0, 512, 512);

  const cells = 2;
  const step = 512 / cells;
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const shade = 230 + Math.floor(rand() * 12);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      ctx.fillRect(gx * step + 1.5, gy * step + 1.5, step - 3, step - 3);

      ctx.save();
      ctx.beginPath();
      ctx.rect(gx * step + 2, gy * step + 2, step - 4, step - 4);
      ctx.clip();
      for (let v = 0; v < 5; v++) {
        ctx.strokeStyle = `rgba(176, 165, 148, ${0.10 + rand() * 0.14})`;
        ctx.lineWidth = 1 + rand() * 3.0;
        ctx.beginPath();
        let px = gx * step + rand() * step;
        let py = gy * step;
        ctx.moveTo(px, py);
        for (let k = 0; k < 6; k++) {
          px += (rand() - 0.5) * 80;
          py += step / 5;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.strokeStyle = 'rgba(155, 148, 138, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(512, i * step); ctx.stroke();
  }
  return finalizeTex(c, rx, ry, true);
}

// Optional wood flooring upgrade (or loft lower-level reference)
export function createWoodTexture(rx = 3, ry = 3) {
  const { c, ctx } = makeCanvas(512, 512);
  const rand = rng(202);
  const planks = 6;
  const ph = 512 / planks;
  for (let r = 0; r < planks; r++) {
    const offset = (r % 2) * 180 + Math.floor(rand() * 40);
    for (let x = -256; x < 512; x += 256) {
      const baseR = 178 + Math.floor(rand() * 26);
      const baseG = 140 + Math.floor(rand() * 22);
      const baseB = 100 + Math.floor(rand() * 18);
      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      ctx.fillRect(x + offset, r * ph, 255, ph - 1.5);
      for (let g = 0; g < 16; g++) {
        ctx.strokeStyle = `rgba(92, 62, 34, ${0.06 + rand() * 0.08})`;
        ctx.lineWidth = 0.8 + rand() * 1.4;
        const gy = r * ph + rand() * ph;
        ctx.beginPath();
        ctx.moveTo(x + offset, gy);
        ctx.bezierCurveTo(x + offset + 85, gy + (rand() - 0.5) * 6, x + offset + 170, gy + (rand() - 0.5) * 6, x + offset + 255, gy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(72, 48, 28, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + offset, r * ph, 255, ph);
    }
  }
  return finalizeTex(c, rx, ry, true);
}

// Matte anti-skid vitrified deck tile (per Standard Finish Spec: decks in vitrified tile!)
export function createDeckTileTexture(rx = 3, ry = 1.5) {
  const { c, ctx } = makeCanvas(512, 512);
  const rand = rng(303);
  ctx.fillStyle = '#c2b9aa';
  ctx.fillRect(0, 0, 512, 512);
  const cells = 4;
  const step = 512 / cells;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const sh = 186 + Math.floor(rand() * 16);
      ctx.fillStyle = `rgb(${sh},${sh - 6},${sh - 16})`;
      ctx.fillRect(i * step + 1.5, j * step + 1.5, step - 3, step - 3);
      for (let s = 0; s < 35; s++) {
        ctx.fillStyle = `rgba(110,102,90,${0.08 + rand() * 0.08})`;
        ctx.fillRect(i * step + rand() * step, j * step + rand() * step, 3, 3);
      }
    }
  }
  ctx.strokeStyle = 'rgba(115, 108, 96, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= cells; i++) {
    ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(512, i * step); ctx.stroke();
  }
  return finalizeTex(c, rx, ry, true);
}

export function createTileTexture(baseHex, groutHex, cols = 4, rows = 4, rx = 3, ry = 3) {
  const { c, ctx } = makeCanvas(512, 512);
  const rand = rng(404 + cols * 13 + rows * 7);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  const sw = 512 / cols;
  const sh = 512 / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const a = 0.025 + rand() * 0.05;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 0.7})`;
      ctx.fillRect(i * sw, j * sh, sw, sh);
    }
  }
  ctx.strokeStyle = groutHex;
  ctx.lineWidth = 3;
  for (let i = 0; i <= cols; i++) {
    ctx.beginPath(); ctx.moveTo(i * sw, 0); ctx.lineTo(i * sw, 512); ctx.stroke();
  }
  for (let j = 0; j <= rows; j++) {
    ctx.beginPath(); ctx.moveTo(0, j * sh); ctx.lineTo(512, j * sh); ctx.stroke();
  }
  return finalizeTex(c, rx, ry, true);
}

export function createOtsTexture() {
  const { c, ctx } = makeCanvas(256, 256);
  const rand = rng(505);
  ctx.fillStyle = '#c8ccc8';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const v = 178 + Math.floor(rand() * 44);
    ctx.fillStyle = `rgb(${v},${v + 2},${v - 2})`;
    ctx.fillRect(rand() * 256, rand() * 256, 3 + rand() * 4, 3 + rand() * 4);
  }
  ctx.strokeStyle = 'rgba(100,105,100,0.45)';
  ctx.lineWidth = 2;
  for (let k = 0; k <= 4; k++) {
    ctx.beginPath(); ctx.moveTo(k * 64, 0); ctx.lineTo(k * 64, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, k * 64); ctx.lineTo(256, k * 64); ctx.stroke();
  }
  return finalizeTex(c, 2, 2, true);
}

export function createPlasterBump() {
  const { c, ctx } = makeCanvas(256, 256);
  const rand = rng(606);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 115 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  return finalizeTex(c, 3, 2, false);
}

export function createMaterialLibrary() {
  const plasterBump = createPlasterBump();
  return {
    floorMarble: new THREE.MeshStandardMaterial({
      map: createVitrifiedTexture(5, 5),
      roughness: 0.25,
      metalness: 0.04,
    }),
    floorWood: new THREE.MeshStandardMaterial({
      map: createWoodTexture(3, 3),
      roughness: 0.56,
      metalness: 0.02,
    }),
    floorDeck: new THREE.MeshStandardMaterial({
      map: createDeckTileTexture(3.5, 1.8),
      roughness: 0.66,
      metalness: 0.02,
    }),
    floorKitchen: new THREE.MeshStandardMaterial({
      map: createTileTexture('#dad5cd', '#aba499', 4, 4, 2.5, 2),
      roughness: 0.4,
      metalness: 0.04,
    }),
    floorBath: new THREE.MeshStandardMaterial({
      map: createTileTexture('#c8ccd0', '#969ca4', 5, 5, 1.8, 2.2),
      roughness: 0.52,
      metalness: 0.03,
    }),
    floorOts: new THREE.MeshStandardMaterial({
      map: createOtsTexture(),
      roughness: 0.9,
    }),
    wallInt: new THREE.MeshStandardMaterial({
      color: 0xf4efe6,
      roughness: 0.88,
      bumpMap: plasterBump,
      bumpScale: 0.004,
    }),
    // Standard Finish Spec: Ceramic wall dado tiles in bathrooms up to false ceiling
    wallDadoBath: new THREE.MeshStandardMaterial({
      map: createTileTexture('#dfe2e4', '#b2b9bf', 4, 6, 1.6, 1.4),
      roughness: 0.28,
      metalness: 0.04,
    }),
    // Standard Finish Spec: Ceramic backsplash dado tile above kitchen counter
    wallDadoKitchen: new THREE.MeshStandardMaterial({
      map: createTileTexture('#e7e3dc', '#c0bab0', 6, 4, 2.2, 1.0),
      roughness: 0.26,
      metalness: 0.04,
    }),
    wallExt: new THREE.MeshStandardMaterial({
      color: 0xe9e3d8,
      roughness: 0.85,
    }),
    wallParty: new THREE.MeshStandardMaterial({
      color: 0xdcd6ca,
      roughness: 0.9,
    }),
    ceiling: new THREE.MeshStandardMaterial({
      color: 0xfbf9f5,
      roughness: 0.92,
      side: THREE.DoubleSide,
    }),
    shadowOnly: new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    skirting: new THREE.MeshStandardMaterial({
      color: 0xc9c0b2,
      roughness: 0.5,
    }),
    upvcFrame: new THREE.MeshStandardMaterial({
      color: 0x2e333b,
      roughness: 0.36,
      metalness: 0.28,
    }),
    upvcWhite: new THREE.MeshStandardMaterial({
      color: 0xeaecef,
      roughness: 0.36,
      metalness: 0.08,
    }),
    // Powder-coated MS railing & duct louver finish (Standard Finish Spec & elevation)
    msMetal: new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.42,
      metalness: 0.65,
    }),
    glassClear: new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.05,
      metalness: 0.08,
      reflectivity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    glassRail: new THREE.MeshPhysicalMaterial({
      color: 0xcbe6f5,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    woodDoor: new THREE.MeshStandardMaterial({
      color: 0x7c5739,
      roughness: 0.52,
    }),
    woodWalnut: new THREE.MeshStandardMaterial({
      color: 0x5c3f28,
      roughness: 0.48,
    }),
    woodLight: new THREE.MeshStandardMaterial({
      color: 0xb99771,
      roughness: 0.58,
    }),
    metalBrass: new THREE.MeshStandardMaterial({
      color: 0xcba15a,
      roughness: 0.32,
      metalness: 0.8,
    }),
    metalDark: new THREE.MeshStandardMaterial({
      color: 0x25282e,
      roughness: 0.4,
      metalness: 0.72,
    }),
    metalSteel: new THREE.MeshStandardMaterial({
      color: 0xcad0d6,
      roughness: 0.24,
      metalness: 0.85,
    }),
    fabricSofa: new THREE.MeshStandardMaterial({ color: 0xd4cdc0, roughness: 0.92 }),
    fabricBed1: new THREE.MeshStandardMaterial({ color: 0x7c8d9e, roughness: 0.9 }),
    fabricBed2: new THREE.MeshStandardMaterial({ color: 0xa49686, roughness: 0.9 }),
    fabricBed3: new THREE.MeshStandardMaterial({ color: 0x6b7f76, roughness: 0.9 }),
    fabricLinen: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.95 }),
    rugLight: new THREE.MeshStandardMaterial({ color: 0xb8ad9c, roughness: 0.96 }),
    graniteDark: new THREE.MeshStandardMaterial({ color: 0x2e3136, roughness: 0.22, metalness: 0.1 }),
    cabinetMat: new THREE.MeshStandardMaterial({ color: 0xe4dfd4, roughness: 0.38 }),
    wardrobeMat: new THREE.MeshStandardMaterial({ color: 0xd8d1c5, roughness: 0.46 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xf7f8f9, roughness: 0.18, metalness: 0.05 }),
    plantLeaf: new THREE.MeshStandardMaterial({ color: 0x4b7447, roughness: 0.72 }),
    plantPot: new THREE.MeshStandardMaterial({ color: 0xb68b6c, roughness: 0.85 }),
    contextWall: new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.9 }),
    contextAccent: new THREE.MeshStandardMaterial({ color: 0xcbc4b8, roughness: 0.88 }),
    artFrameMat: new THREE.MeshStandardMaterial({ color: 0x3f2d1f, roughness: 0.45, metalness: 0.08 }),
    artMatBoard: new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.94 }),
  };
}

// Tasteful procedural abstract wall artwork canvases (gallery-grade mid-century Bengaluru palette!)
function makeArtTexture(w, h, drawFn) {
  const { c, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#f3eee4';
  ctx.fillRect(0, 0, w, h);
  drawFn(ctx, w, h);
  // Subtle canvas weave grain
  const rand = rng(w * 31 + h * 17);
  ctx.fillStyle = 'rgba(0,0,0,0.018)';
  for (let i = 0; i < 650; i++) ctx.fillRect(rand() * w, rand() * h, 2, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createArtworkMaterials() {
  const mk = (w, h, fn) => new THREE.MeshStandardMaterial({
    map: makeArtTexture(w, h, fn),
    roughness: 0.78,
    metalness: 0.02,
  });

  // Living Triptych — 3 coordinated terracotta, ochre, sage & charcoal mid-century panels
  const living1 = mk(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#e8dfd1'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#be6a48';
    ctx.beginPath(); ctx.arc(w * 0.62, h * 0.42, w * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2d353b';
    ctx.beginPath(); ctx.roundRect(w * 0.14, h * 0.56, w * 0.52, h * 0.34, [99, 99, 0, 0]); ctx.fill();
    ctx.strokeStyle = '#d4a359'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(w * 0.18, h * 0.22); ctx.quadraticCurveTo(w * 0.52, h * 0.08, w * 0.86, h * 0.34); ctx.stroke();
  });

  const living2 = mk(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#e6ddd0'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5f7668';
    ctx.beginPath(); ctx.roundRect(w * 0.12, h * 0.12, w * 0.76, h * 0.50, [150, 150, 12, 12]); ctx.fill();
    ctx.fillStyle = '#d19a4f';
    ctx.beginPath(); ctx.arc(w * 0.48, h * 0.66, w * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2a2e33'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(w * 0.50, h * 0.37, w * 0.24, Math.PI * 0.15, Math.PI * 1.15); ctx.stroke();
  });

  const living3 = mk(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#eae2d5'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c47b56';
    ctx.beginPath(); ctx.moveTo(0, h * 0.88); ctx.quadraticCurveTo(w * 0.48, h * 0.32, w, h * 0.68); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3c4c57';
    ctx.beginPath(); ctx.arc(w * 0.36, h * 0.30, w * 0.20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8b26e';
    ctx.fillRect(w * 0.60, h * 0.14, w * 0.24, h * 0.34);
  });

  // Dining — warm organic horizon & brushstroke arcs
  const dining = mk(512, 384, (ctx, w, h) => {
    ctx.fillStyle = '#ece5d8'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d5b892'; ctx.fillRect(0, h * 0.52, w, h * 0.48);
    ctx.fillStyle = '#a85d44';
    ctx.beginPath(); ctx.arc(w * 0.32, h * 0.52, w * 0.16, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#4e635a';
    ctx.beginPath(); ctx.moveTo(w * 0.45, h * 0.78); ctx.quadraticCurveTo(w * 0.72, h * 0.28, w, h * 0.60); ctx.lineTo(w, h); ctx.lineTo(w * 0.45, h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2d3134'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(w * 0.08, h * 0.30); ctx.bezierCurveTo(w * 0.35, h * 0.14, w * 0.58, h * 0.44, w * 0.88, h * 0.22); ctx.stroke();
  });

  // Foyer — minimalist architectural arch & terracotta sun
  const foyer = mk(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#efe9df'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2c343a';
    ctx.beginPath(); ctx.roundRect(w * 0.20, h * 0.18, w * 0.60, h * 0.66, [120, 120, 0, 0]); ctx.fill();
    ctx.fillStyle = '#d49a52';
    ctx.beginPath(); ctx.arc(w * 0.50, h * 0.42, w * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#efe9df';
    ctx.beginPath(); ctx.roundRect(w * 0.36, h * 0.56, w * 0.28, h * 0.28, [60, 60, 0, 0]); ctx.fill();
  });

  // Bedroom-1 — serene slate-blue misty hills / coastal layers
  const bed1 = mk(512, 340, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dde6ed'); g.addColorStop(0.55, '#c2d0dc'); g.addColorStop(1, '#4c6278');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(242,235,220,0.85)';
    ctx.beginPath(); ctx.arc(w * 0.72, h * 0.28, 36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6c8296';
    ctx.beginPath(); ctx.moveTo(0, h * 0.62); ctx.quadraticCurveTo(w * 0.3, h * 0.42, w * 0.6, h * 0.58); ctx.quadraticCurveTo(w * 0.85, h * 0.68, w, h * 0.52); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#334657';
    ctx.beginPath(); ctx.moveTo(0, h * 0.78); ctx.quadraticCurveTo(w * 0.42, h * 0.58, w, h * 0.74); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  });

  // Bedroom-2 — warm sand, ochre & taupe Bauhaus balance
  const bed2 = mk(512, 340, (ctx, w, h) => {
    ctx.fillStyle = '#f0e8db'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c89b6e'; ctx.fillRect(w * 0.08, h * 0.14, w * 0.44, h * 0.72);
    ctx.fillStyle = '#8d6e58';
    ctx.beginPath(); ctx.arc(w * 0.66, h * 0.50, h * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3d332c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(w * 0.16, h * 0.72); ctx.quadraticCurveTo(w * 0.50, h * 0.18, w * 0.88, h * 0.64); ctx.stroke();
  });

  // Bedroom-3 — calming sage botanical minimalist composition
  const bed3 = mk(512, 340, (ctx, w, h) => {
    ctx.fillStyle = '#ebe8df'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6c8573';
    ctx.beginPath(); ctx.ellipse(w * 0.34, h * 0.52, 82, 118, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9bb09e';
    ctx.beginPath(); ctx.ellipse(w * 0.62, h * 0.46, 68, 108, 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2d3b32'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(w * 0.25, h * 0.90); ctx.quadraticCurveTo(w * 0.34, h * 0.50, w * 0.40, h * 0.14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.70, h * 0.88); ctx.quadraticCurveTo(w * 0.62, h * 0.48, w * 0.56, h * 0.16); ctx.stroke();
  });

  // Hallway O.T.S solid wall accent — crisp linen & indigo graphic lines
  const hallway = mk(512, 340, (ctx, w, h) => {
    ctx.fillStyle = '#f2ede4'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d8b780';
    ctx.beginPath(); ctx.roundRect(w * 0.10, h * 0.20, w * 0.36, h * 0.60, 14); ctx.fill();
    ctx.fillStyle = '#33424f';
    ctx.beginPath(); ctx.arc(w * 0.68, h * 0.50, h * 0.30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f2ede4'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(w * 0.48, h * 0.50); ctx.lineTo(w * 0.92, h * 0.50); ctx.stroke();
  });

  return { living1, living2, living3, dining, foyer, bed1, bed2, bed3, hallway };
}
