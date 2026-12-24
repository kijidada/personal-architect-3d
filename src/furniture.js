import * as THREE from 'three';
import { createArtworkMaterials } from './textures.js';

/**
 * Modular, Interior-Planning-Ready Furniture & Fixtures
 * Aligned strictly to the official Sample 3BHK Brochure (`Typical Floors`, Floor 10 = `10F Unit`)
 * Every named group carries `userData = { assetId, category, roomId, label, widthM, depthM, heightM }`
 * and is registered in `FURNITURE_CATALOG` for JSON export & future interior planning customization.
 */

export const FURNITURE_CATALOG = [];

function register(obj, meta) {
  obj.name = meta.assetId;
  obj.userData = { ...meta };
  FURNITURE_CATALOG.push({ ...meta });
  return obj;
}

function addBox(parent, w, h, d, px, py, bottomY, mat, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(px, bottomY + h / 2, -py);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  parent.add(mesh);
  return mesh;
}

function addPlant(parent, px, py, scale, mats) {
  const g = new THREE.Group();
  g.position.set(px, 0, -py);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.12 * scale, 0.34 * scale, 12), mats.plantPot);
  pot.position.y = 0.17 * scale;
  pot.castShadow = true; pot.receiveShadow = true;
  g.add(pot);
  const offsets = [[0, 0.56, 0, 0.18], [-0.12, 0.48, 0.08, 0.14], [0.13, 0.5, -0.06, 0.13], [0.02, 0.72, 0.04, 0.14]];
  for (const [ox, oy, oz, r] of offsets) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), mats.plantLeaf);
    leaf.position.set(ox * scale, oy * scale, oz * scale);
    leaf.castShadow = true;
    g.add(leaf);
  }
  parent.add(g);
  return g;
}

function addBed(parent, assetId, roomId, px, py, w, len, rotY, accentMat, mats) {
  const g = new THREE.Group();
  g.position.set(px, 0, -py);
  g.rotation.y = rotY;
  // Frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.28, len + 0.08), mats.woodWalnut);
  frame.position.set(0, 0.14, 0); frame.castShadow = true; frame.receiveShadow = true; g.add(frame);
  // Headboard (local -Z edge)
  const hb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.96, 0.08), mats.woodWalnut);
  hb.position.set(0, 0.48, -len / 2 - 0.02); hb.castShadow = true; hb.receiveShadow = true; g.add(hb);
  // Mattress
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, len), mats.fabricLinen);
  matMesh.position.set(0, 0.39, 0); matMesh.castShadow = true; matMesh.receiveShadow = true; g.add(matMesh);
  // Duvet on lower 60%
  const duvet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.07, len * 0.6), accentMat);
  duvet.position.set(0, 0.51, len * 0.2); duvet.castShadow = true; duvet.receiveShadow = true; g.add(duvet);
  // Pillows
  for (const s of [-1, 1]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.36), mats.fabricLinen);
    pil.position.set(s * w * 0.24, 0.54, -len / 2 + 0.28); pil.castShadow = true; g.add(pil);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.36), mats.woodLight);
    st.position.set(s * (w / 2 + 0.25), 0.23, -len / 2 + 0.20); st.castShadow = true; st.receiveShadow = true; g.add(st);
  }
  parent.add(g);
  return register(g, { assetId, category: 'bed', roomId, label: w >= 1.75 ? 'King Bed' : 'Queen Bed', widthM: w, depthM: len, heightM: 0.96, xM: px, yM: py });
}

function addWardrobe(parent, assetId, roomId, px, py, w, d, h, mats) {
  const g = new THREE.Group();
  const body = addBox(g, w, h, d, px, py, 0.0, mats.wardrobeMat);
  void body;
  // Subtle recessed panel groove lines for sliding/hinged doors
  const isHoriz = w >= d;
  const doors = Math.max(2, Math.round((isHoriz ? w : d) / 0.58));
  for (let i = 1; i < doors; i++) {
    if (isHoriz) {
      const gx = px - w / 2 + (w * i) / doors;
      addBox(g, 0.015, h - 0.1, 0.02, gx, py - d / 2 - 0.005, 0.05, mats.woodWalnut, { castShadow: false });
    } else {
      const gy = py - d / 2 + (d * i) / doors;
      addBox(g, 0.02, h - 0.1, 0.015, px + w / 2 + 0.005, gy, 0.05, mats.woodWalnut, { castShadow: false });
    }
  }
  parent.add(g);
  return register(g, { assetId, category: 'wardrobe', roomId, label: 'Built-in Wardrobe', widthM: w, depthM: d, heightM: h, xM: px, yM: py });
}

function addToilet(parent, px, py, rotY, mats) {
  const g = new THREE.Group();
  g.position.set(px, 0, -py);
  g.rotation.y = rotY;
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.18), mats.ceramic);
  tank.position.set(0, 0.58, -0.22); tank.castShadow = true; g.add(tank);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.4, 14), mats.ceramic);
  base.position.set(0, 0.2, 0.04); base.castShadow = true; g.add(base);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.07, 16), mats.ceramic);
  rim.scale.set(0.95, 1, 1.2); rim.position.set(0, 0.41, 0.06); rim.castShadow = true; g.add(rim);
  parent.add(g);
}

function addVanity(parent, px, py, w, d, rotY, mats) {
  const g = new THREE.Group();
  g.position.set(px, 0, -py);
  g.rotation.y = rotY;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.78, d), mats.woodLight);
  cab.position.set(0, 0.39, 0); cab.castShadow = true; cab.receiveShadow = true; g.add(cab);
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.04, d + 0.03), mats.ceramic);
  top.position.set(0, 0.80, 0); g.add(top);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.08, 14), mats.ceramic);
  basin.position.set(0, 0.84, 0.02); g.add(basin);
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.72, 0.02), mats.glassRail);
  mirror.position.set(0, 1.48, -d / 2 + 0.02); g.add(mirror);
  parent.add(g);
}

function addWallArt(parent, assetId, roomId, label, px, py, bottomY, w, h, rotY, artMat, mats) {
  const g = new THREE.Group();
  g.position.set(px, bottomY + h / 2, -py);
  g.rotation.y = rotY;
  // Slim walnut outer frame (local +Z faces into the room!)
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.032), mats.artFrameMat);
  frame.castShadow = false; frame.receiveShadow = true; g.add(frame);
  // Warm cream gallery mat board
  const matBoard = new THREE.Mesh(new THREE.BoxGeometry(w - 0.055, h - 0.055, 0.008), mats.artMatBoard);
  matBoard.position.z = 0.014; g.add(matBoard);
  // Printed abstract canvas artwork
  const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.125, h - 0.125), artMat);
  artPlane.position.z = 0.020; g.add(artPlane);
  parent.add(g);
  return register(g, { assetId, category: 'decor', roomId, label, widthM: w, depthM: 0.035, heightM: h, xM: px, yM: py });
}

export function buildFurniture(mats) {
  FURNITURE_CATALOG.length = 0;
  const group = new THREE.Group();
  group.name = 'furniture_root';
  const artMats = createArtworkMaterials();

  // ---- LIVING / DINING (Sample 3BHK brochure exact layout — flipped vs v1.0!) ----
  const livRug = new THREE.Group();
  addBox(livRug, 2.25, 0.015, 2.60, 12.15, 2.95, 0.0, mats.rugLight, { castShadow: false });
  register(livRug, { assetId: 'furn_living_rug', category: 'rug', roomId: 'living', label: 'Area Rug', widthM: 2.25, depthM: 2.60, heightM: 0.015, xM: 12.15, yM: 2.95 });
  group.add(livRug);

  // L-Sofa on RIGHT (NNW, Adjacent Unit party wall) facing LEFT (SSE) toward TV!
  const sofa = new THREE.Group();
  addBox(sofa, 0.88, 0.40, 2.45, 13.48, 2.95, 0.0, mats.fabricSofa);      // seat
  addBox(sofa, 0.18, 0.78, 2.45, 13.84, 2.95, 0.0, mats.fabricSofa);      // backrest against NNW party wall
  addBox(sofa, 0.88, 0.62, 0.16, 13.48, 1.80, 0.0, mats.fabricSofa);      // deck-side arm
  addBox(sofa, 0.88, 0.62, 0.16, 13.48, 4.10, 0.0, mats.fabricSofa);      // foyer-side arm
  addBox(sofa, 0.78, 0.40, 0.86, 12.72, 3.74, 0.0, mats.fabricSofa);      // L-chaise projection
  register(sofa, { assetId: 'furn_living_sofa', category: 'seating', roomId: 'living', label: 'L-Shaped Sofa', widthM: 1.65, depthM: 2.45, heightM: 0.78, xM: 13.15, yM: 2.95 });
  group.add(sofa);

  // Coffee table centered between L-sofa and TV wall
  const coffee = new THREE.Group();
  addBox(coffee, 0.65, 0.34, 1.15, 12.22, 2.95, 0.0, mats.woodWalnut);
  register(coffee, { assetId: 'furn_living_coffee', category: 'table', roomId: 'living', label: 'Coffee Table', widthM: 0.65, depthM: 1.15, heightM: 0.34, xM: 12.22, yM: 2.95 });
  group.add(coffee);

  // TV unit on LEFT (SSE) wall shared with Bedroom-1 (per Sample 3BHK brochure!)
  const tv = new THREE.Group();
  addBox(tv, 0.36, 0.46, 2.00, 10.58, 2.90, 0.0, mats.woodWalnut);
  addBox(tv, 0.05, 0.84, 1.48, 10.44, 2.90, 0.92, mats.metalDark);
  register(tv, { assetId: 'furn_living_tv', category: 'media', roomId: 'living', label: 'TV Console & Panel', widthM: 0.36, depthM: 2.00, heightM: 1.76, xM: 10.58, yM: 2.90 });
  group.add(tv);

  // Dining Table (6-seater) tucked on LEFT (SSE) beside TOI-1 wall per Sample 3BHK brochure!
  const dining = new THREE.Group();
  addBox(dining, 1.55, 0.05, 0.95, 11.42, 5.75, 0.72, mats.woodWalnut);
  for (const lx of [-0.66, 0.66]) {
    for (const ly of [-0.38, 0.38]) {
      addBox(dining, 0.06, 0.72, 0.06, 11.42 + lx, 5.75 + ly, 0.0, mats.woodWalnut);
    }
  }
  for (const cx of [10.95, 11.42, 11.89]) {
    for (const s of [-1, 1]) {
      const cy = 5.75 + s * 0.62;
      addBox(dining, 0.38, 0.04, 0.38, cx, cy, 0.44, mats.woodLight);
      addBox(dining, 0.38, 0.40, 0.05, cx, cy + s * 0.17, 0.44, mats.woodLight);
      addBox(dining, 0.34, 0.44, 0.34, cx, cy, 0.0, mats.woodWalnut);
    }
  }
  register(dining, { assetId: 'furn_dining_set', category: 'dining', roomId: 'living', label: '6-Seater Dining Table', widthM: 1.55, depthM: 1.65, heightM: 0.86, xM: 11.42, yM: 5.75 });
  group.add(dining);

  // ---- SITOUT / DECK (6' wide, 72 sqft) ----
  const sitoutSet = new THREE.Group();
  const bTable = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 18), mats.woodLight);
  bTable.position.set(12.25, 0.70, -0.10); bTable.castShadow = true; sitoutSet.add(bTable);
  const bLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.22, 0.68, 12), mats.metalDark);
  bLeg.position.set(12.25, 0.34, -0.10); bLeg.castShadow = true; sitoutSet.add(bLeg);
  addBox(sitoutSet, 0.56, 0.40, 0.54, 11.45, 0.15, 0.0, mats.woodLight);
  addBox(sitoutSet, 0.56, 0.40, 0.54, 13.05, 0.15, 0.0, mats.woodLight);
  addPlant(sitoutSet, 13.68, -0.35, 1.0, mats);
  addPlant(sitoutSet, 10.68, -0.35, 0.88, mats);
  register(sitoutSet, { assetId: 'furn_sitout_set', category: 'outdoor', roomId: 'sitout', label: 'Balcony Bistro Set', widthM: 2.2, depthM: 1.0, heightM: 0.72, xM: 12.25, yM: 0.10 });
  group.add(sitoutSet);

  // ---- BEDROOM-1 (10' × 12', Sample 3BHK: headboard flush on RIGHT Living wall x=10.205, wardrobe clear of D2!) ----
  addBed(group, 'furn_bed1', 'bed1', 9.13, 1.24, 1.52, 1.98, -Math.PI / 2, mats.fabricBed1, mats);
  addWardrobe(group, 'furn_bed1_wardrobe', 'bed1', 9.20, 3.35, 1.95, 0.58, 2.15, mats);
  const bw1Cush = new THREE.Group();
  addBox(bw1Cush, 2.06, 0.06, 0.56, 8.68, -0.40, 0.35, mats.fabricLinen);
  register(bw1Cush, { assetId: 'furn_bed1_baycushion', category: 'seating', roomId: 'bed1', label: 'Bay Window Cushion', widthM: 2.06, depthM: 0.56, heightM: 0.06, xM: 8.68, yM: -0.40 });
  group.add(bw1Cush);

  // ---- BEDROOM-2 (11' × 12', Sample 3BHK: headboard flush on RIGHT wall x=6.995, wardrobe clear of TOI-2 & D2 doors!) ----
  addBed(group, 'furn_bed2', 'bed2', 5.92, 1.24, 1.52, 1.98, -Math.PI / 2, mats.fabricBed2, mats);
  addWardrobe(group, 'furn_bed2_wardrobe', 'bed2', 5.20, 3.35, 1.50, 0.58, 2.15, mats);
  const bw2Cush = new THREE.Group();
  addBox(bw2Cush, 2.06, 0.06, 0.56, 5.32, -0.40, 0.35, mats.fabricLinen);
  register(bw2Cush, { assetId: 'furn_bed2_baycushion', category: 'seating', roomId: 'bed2', label: 'Bay Window Cushion', widthM: 2.06, depthM: 0.56, heightM: 0.06, xM: 5.32, yM: -0.40 });
  group.add(bw2Cush);

  // ---- BEDROOM-3 / MASTER (12' × 14'1", Sample 3BHK: headboard flush on LEFT party wall x=0.00, wardrobe on WSW wall!) ----
  addBed(group, 'furn_bed3', 'bed3', 1.11, 5.55, 1.78, 2.02, Math.PI / 2, mats.fabricBed3, mats);
  addWardrobe(group, 'furn_bed3_wardrobe', 'bed3', 1.42, 7.80, 2.74, 0.58, 2.15, mats);
  const bw3Cush = new THREE.Group();
  addBox(bw3Cush, 1.70, 0.06, 0.56, 0.90, 2.92, 0.35, mats.fabricLinen);
  register(bw3Cush, { assetId: 'furn_bed3_baycushion', category: 'seating', roomId: 'bed3', label: 'Bedroom-3 Bay Cushion', widthM: 1.70, depthM: 0.56, heightM: 0.06, xM: 0.90, yM: 2.92 });
  group.add(bw3Cush);

  // ---- KITCHEN (10'10" × 8', EXACT user layout: B = Utensil Basin top-left, F = Fridge bottom-right!) ----
  const kitch = new THREE.Group();
  const brushedSteel = new THREE.MeshStandardMaterial({ color: 0xc8d0d6, roughness: 0.36, metalness: 0.25 });
  // Top counter (WSW wall, y = 9.42..10.02, FULL 3.25m width)
  addBox(kitch, 3.25, 0.84, 0.60, 10.65, 9.72, 0.0, mats.cabinetMat);
  addBox(kitch, 3.28, 0.04, 0.64, 10.65, 9.72, 0.84, mats.graniteDark);
  // B: Utensil Basin (SS sink w/ drainboard) — TOP-LEFT beside DW1 / Utility (per red 'B'!)
  addBox(kitch, 0.96, 0.02, 0.46, 9.54, 9.72, 0.88, brushedSteel);
  addBox(kitch, 0.46, 0.03, 0.40, 9.35, 9.72, 0.875, mats.metalDark); // basin bowl
  // Gooseneck faucet
  addBox(kitch, 0.035, 0.28, 0.035, 9.35, 9.94, 0.88, brushedSteel);
  addBox(kitch, 0.035, 0.035, 0.16, 9.35, 9.86, 1.14, brushedSteel);
  // Hob + Chimney Hood (center-right of top counter)
  addBox(kitch, 0.76, 0.02, 0.50, 11.12, 9.70, 0.88, mats.metalDark);
  addBox(kitch, 0.82, 0.08, 0.52, 11.12, 9.74, 1.62, brushedSteel);
  addBox(kitch, 0.28, 0.95, 0.28, 11.12, 9.86, 1.70, brushedSteel);
  // Bottom prep counter (along TOI-1 wall, LEFT side: x = 9.02..10.28)
  addBox(kitch, 1.26, 0.84, 0.60, 9.65, 7.88, 0.0, mats.cabinetMat);
  addBox(kitch, 1.29, 0.04, 0.64, 9.65, 7.88, 0.84, mats.graniteDark);
  // F: Refrigerator — BOTTOM-RIGHT directly beside Living/Dining pass-through (per red 'F'!)
  addBox(kitch, 0.76, 1.82, 0.68, 10.69, 7.93, 0.0, brushedSteel);
  addBox(kitch, 0.72, 0.02, 0.02, 10.69, 8.28, 1.10, mats.metalDark); // fridge door split line
  addBox(kitch, 0.03, 0.42, 0.04, 10.42, 8.29, 1.18, mats.metalDark); // upper handle
  addBox(kitch, 0.03, 0.36, 0.04, 10.42, 8.29, 0.68, mats.metalDark); // lower handle
  // Overhead modular wall cabinets along top wall (flanking chimney!)
  addBox(kitch, 1.48, 0.62, 0.36, 9.82, 9.84, 1.52, mats.cabinetMat);
  addBox(kitch, 0.68, 0.62, 0.36, 11.94, 9.84, 1.52, mats.cabinetMat);
  register(kitch, { assetId: 'furn_kitchen_modular', category: 'kitchen', roomId: 'kitchen', label: 'Kitchen (B: Basin top-left, F: Fridge bottom-right)', widthM: 3.28, depthM: 2.40, heightM: 2.15, xM: 10.65, yM: 8.80 });
  group.add(kitch);

  // ---- UTILITY (4' wide = 1.225 × 2.45 m, floor sunken -0.04 m) ----
  const util = new THREE.Group();
  const utilY = -0.04;
  addBox(util, 0.62, 0.85, 0.60, 8.20, 7.95, utilY, mats.ceramic);
  // WM control panel & front-loading drum door facing +planY (toward DD1!)
  addBox(util, 0.60, 0.12, 0.02, 8.20, 8.255, utilY + 0.72, mats.metalSteel, { castShadow: false });
  const wmDoor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 18), mats.metalDark);
  wmDoor.rotation.x = Math.PI / 2; wmDoor.position.set(8.20, utilY + 0.44, -8.26); util.add(wmDoor);
  // Chrome water inlet bib-tap, drain standpipe & switched socket behind WM on TOI-1 wall
  addBox(util, 0.03, 0.03, 0.11, 8.60, 7.63, utilY + 0.92, mats.metalSteel, { castShadow: false });
  addBox(util, 0.04, 0.56, 0.04, 8.68, 7.62, utilY, mats.metalDark, { castShadow: false });
  addBox(util, 0.10, 0.08, 0.02, 7.95, 7.59, utilY + 1.05, mats.upvcWhite, { castShadow: false });
  // Slim ceiling-mounted clothes-drying pulley rods (high at 2.48 m, out of headroom & door swing!)
  for (let i = 0; i < 4; i++) {
    const ry = 8.68 + i * 0.22;
    addBox(util, 0.92, 0.014, 0.014, 8.28, ry, 2.48, mats.metalSteel, { castShadow: false });
  }
  register(util, { assetId: 'furn_utility_wm', category: 'appliance', roomId: 'utility', label: 'Washing Machine, Plumbing & Drying Rack', widthM: 0.62, depthM: 0.60, heightM: 0.85, xM: 8.20, yM: 7.95 });
  group.add(util);

  // ---- FOYER ----
  const foyerCab = new THREE.Group();
  addBox(foyerCab, 0.32, 0.88, 0.95, 13.84, 8.10, 0.0, mats.woodWalnut);
  register(foyerCab, { assetId: 'furn_foyer_console', category: 'storage', roomId: 'foyer', label: 'Shoe Console', widthM: 0.32, depthM: 0.95, heightM: 0.88, xM: 13.84, yM: 8.10 });
  group.add(foyerCab);

  // ---- BATHROOMS (5' × 8' — exact brochure layout: vanity + EWC + shower glass!) ----
  const baths = new THREE.Group();
  // TOI-1
  addVanity(baths, 9.88, 5.45, 0.68, 0.42, -Math.PI / 2, mats);
  addToilet(baths, 9.86, 6.22, -Math.PI / 2, mats);
  addBox(baths, 1.48, 2.00, 0.02, 9.44, 6.62, 0.0, mats.glassRail, { castShadow: false });
  // TOI-2
  addVanity(baths, 2.24, 3.05, 0.64, 0.40, Math.PI / 2, mats);
  addToilet(baths, 2.28, 2.15, Math.PI / 2, mats);
  addBox(baths, 1.48, 2.00, 0.02, 2.72, 1.80, 0.0, mats.glassRail, { castShadow: false });
  // TOI-3
  addVanity(baths, 5.02, 5.45, 0.68, 0.42, -Math.PI / 2, mats);
  addToilet(baths, 5.00, 6.22, -Math.PI / 2, mats);
  addBox(baths, 1.48, 2.00, 0.02, 4.57, 6.62, 0.0, mats.glassRail, { castShadow: false });
  register(baths, { assetId: 'furn_bath_fixtures', category: 'sanitary', roomId: 'toi1', label: 'Sanitaryware & Showers (TOI-1/2/3)', widthM: 1.52, depthM: 2.45, heightM: 2.0, xM: 9.44, yM: 6.2 });
  group.add(baths);

  // ---- ABSTRACT GALLERY WALL ARTWORK (flush on verified solid wall zones!) ----
  addWallArt(group, 'art_living_1', 'living', 'Abstract Triptych I (Terracotta)', 13.997, 2.33, 1.20, 0.56, 0.78, -Math.PI / 2, artMats.living1, mats);
  addWallArt(group, 'art_living_2', 'living', 'Abstract Triptych II (Sage Arch)', 13.997, 2.95, 1.20, 0.56, 0.78, -Math.PI / 2, artMats.living2, mats);
  addWallArt(group, 'art_living_3', 'living', 'Abstract Triptych III (Ochre Hills)', 13.997, 3.57, 1.20, 0.56, 0.78, -Math.PI / 2, artMats.living3, mats);
  addWallArt(group, 'art_dining',   'living', 'Abstract Horizon (Dining Wall)',    10.383, 6.08, 1.24, 0.96, 0.68,  Math.PI / 2, artMats.dining,  mats);
  addWallArt(group, 'art_foyer',    'foyer',  'Minimalist Arch (Foyer)',           12.483, 8.18, 1.24, 0.58, 0.74,  Math.PI / 2, artMats.foyer,   mats);
  addWallArt(group, 'art_bed1',     'bed1',   'Coastal Mist Abstract (Bed-1)',     10.187, 1.24, 1.24, 1.12, 0.74, -Math.PI / 2, artMats.bed1,    mats);
  addWallArt(group, 'art_bed2',     'bed2',   'Warm Ochre Balance (Bed-2)',         6.977, 1.24, 1.24, 1.12, 0.74, -Math.PI / 2, artMats.bed2,    mats);
  addWallArt(group, 'art_bed3',     'bed3',   'Sage Botanical Abstract (Bed-3)',    0.018, 5.55, 1.26, 1.24, 0.78,  Math.PI / 2, artMats.bed3,    mats);
  addWallArt(group, 'art_hallway',  'hall',   'Geometric Linen Accent (Hallway)',   7.01,  4.792,1.26, 0.88, 0.56,  0,           artMats.hallway, mats);

  // O.T.S COURT is now completely HOLLOW down to Ground (no Floor-10 slab or plants!)

  return group;
}
