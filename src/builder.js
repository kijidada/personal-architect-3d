import * as THREE from 'three';
import {
  ROOMS, WALL_RECTS, BAY_WINDOWS, CURTAIN_WINDOWS, RAILINGS, LOUVER_DUCTS, UTILITY_SHAFT, SHAFTS, HEADERS,
  CONTEXT_VOLUMES, SLAB_T,
} from './floorplan.js';

function boxMesh(w, h, d, cx, bottomY, cz, mat, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(cx, bottomY + h / 2, cz);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? true;
  return m;
}

/** Build a single wall segment (in plan coords) with crisp openings punched out */
function buildWallWithOpenings(rect, ceilingH, mats, group, doorGroup, doorRegistry, doorOpenMap) {
  const wallH = rect.heightOverride ? Math.min(rect.heightOverride, ceilingH) : ceilingH;
  const mat = rect.party ? mats.wallParty : (rect.ext ? mats.wallExt : mats.wallInt);
  const dx = rect.x2 - rect.x1;
  const dy = rect.y2 - rect.y1;
  const isHoriz = dx >= dy; // horizontal in plan = along Three.js X
  const t = isHoriz ? dy : dx;
  const aMin = isHoriz ? rect.x1 : rect.y1;
  const aMax = isHoriz ? rect.x2 : rect.y2;
  const perpCenter = isHoriz ? -((rect.y1 + rect.y2) / 2) : (rect.x1 + rect.x2) / 2;

  const addSeg = (s0, s1, y0, y1, m = mat) => {
    const len = s1 - s0;
    const h = y1 - y0;
    if (len < 0.005 || h < 0.005) return;
    const mid = (s0 + s1) / 2;
    if (isHoriz) {
      group.add(boxMesh(len, h, t, mid, y0, perpCenter, m));
    } else {
      group.add(boxMesh(t, h, len, perpCenter, y0, -mid, m));
    }
  };

  const ops = (rect.openings || []).slice().sort((a, b) => a.start - b.start);
  let cursor = aMin;

  for (const op of ops) {
    const s0 = Math.max(aMin, op.start);
    const s1 = Math.min(aMax, op.end);
    const sill = Math.max(0, Math.min(op.sill, wallH));
    const top = Math.max(sill, Math.min(op.top, wallH));

    // Left solid pier
    addSeg(cursor, s0, 0, wallH);
    // Sill wall below opening
    if (sill > 0.005) addSeg(s0, s1, 0, sill);
    // Lintel wall above opening (crucial for accurate sunlight cutoff!)
    if (top < wallH - 0.005) addSeg(s0, s1, top, wallH);

    // Build detailed frame / glazing / animated door leaf inside the opening!
    buildOpeningDetail(op, s0, s1, sill, top, isHoriz, t, perpCenter, mats, doorGroup, doorRegistry, doorOpenMap);

    cursor = s1;
  }

  // Final trailing wall pier
  addSeg(cursor, aMax, 0, wallH);
}

function buildOpeningDetail(op, s0, s1, sill, top, isHoriz, t, perpCenter, mats, parent, doorRegistry, doorOpenMap) {
  const len = s1 - s0;
  const h = top - sill;
  const mid = (s0 + s1) / 2;
  const g = new THREE.Group();
  if (isHoriz) {
    g.position.set(mid, sill, perpCenter);
  } else {
    g.position.set(perpCenter, sill, -mid);
    g.rotation.y = Math.PI / 2;
  }
  // Now inside `g`, local X runs along the opening [-len/2 .. +len/2], local Z is thickness [-t/2 .. +t/2], local Y is [0 .. h].

  if (op.kind === 'sliding') {
    const fm = mats.upvcFrame;
    const fW = 0.045;
    // Perimeter frame
    g.add(boxMesh(len, fW, t * 0.72, 0, 0, 0, fm, { castShadow: false }));
    g.add(boxMesh(len, fW, t * 0.72, 0, h - fW, 0, fm, { castShadow: false }));
    g.add(boxMesh(fW, h, t * 0.72, -len / 2 + fW / 2, 0, 0, fm, { castShadow: false }));
    g.add(boxMesh(fW, h, t * 0.72, len / 2 - fW / 2, 0, 0, fm, { castShadow: false }));

    // 2 sliding glass panels (staggered track, slightly open feel)
    const pW = len / 2 + 0.04;
    const pH = h - fW * 2;
    const offsets = [[-len / 4 + 0.02, -0.025], [len / 4 - 0.02, 0.025]];
    for (const [ox, oz] of offsets) {
      g.add(boxMesh(pW, 0.04, 0.032, ox, fW, oz, fm, { castShadow: false }));
      g.add(boxMesh(pW, 0.04, 0.032, ox, fW + pH - 0.04, oz, fm, { castShadow: false }));
      g.add(boxMesh(0.04, pH, 0.032, ox - pW / 2 + 0.02, fW, oz, fm, { castShadow: false }));
      g.add(boxMesh(0.04, pH, 0.032, ox + pW / 2 - 0.02, fW, oz, fm, { castShadow: false }));
      // Horizontal mid-transom bar matching elevation drawing (lower ~35% / upper ~65%)
      g.add(boxMesh(pW - 0.04, 0.028, 0.032, ox, fW + pH * 0.36, oz, fm, { castShadow: false }));
      // Ultra-clear glass pane (castShadow: false so real solar rays illuminate floor!)
      g.add(boxMesh(pW - 0.07, pH - 0.08, 0.01, ox, fW + 0.04, oz, mats.glassClear, { castShadow: false, receiveShadow: false }));
    }
  } else if (op.kind === 'window') {
    const fm = mats.upvcWhite;
    g.add(boxMesh(len, 0.045, t * 0.7, 0, 0, 0, fm, { castShadow: false }));
    g.add(boxMesh(len, 0.045, t * 0.7, 0, h - 0.045, 0, fm, { castShadow: false }));
    g.add(boxMesh(0.045, h, t * 0.7, -len / 2 + 0.0225, 0, 0, fm, { castShadow: false }));
    g.add(boxMesh(0.045, h, t * 0.7, len / 2 - 0.0225, 0, 0, fm, { castShadow: false }));
    // Center mullion(s)
    const divs = len > 1.8 ? 3 : (len > 0.8 ? 2 : 1);
    for (let i = 1; i < divs; i++) {
      g.add(boxMesh(0.035, h - 0.08, t * 0.5, -len / 2 + (len * i) / divs, 0.04, 0, fm, { castShadow: false }));
    }
    g.add(boxMesh(len - 0.08, h - 0.09, 0.012, 0, 0.045, 0, mats.glassClear, { castShadow: false, receiveShadow: false }));
  } else if (op.kind === 'vent') {
    const fm = mats.upvcWhite;
    g.add(boxMesh(len, 0.04, t * 0.7, 0, 0, 0, fm, { castShadow: false }));
    g.add(boxMesh(len, 0.04, t * 0.7, 0, h - 0.04, 0, fm, { castShadow: false }));
    g.add(boxMesh(0.04, h, t * 0.7, -len / 2 + 0.02, 0, 0, fm, { castShadow: false }));
    g.add(boxMesh(0.04, h, t * 0.7, len / 2 - 0.02, 0, 0, fm, { castShadow: false }));
    // Louvers (soft frosted glass + slim slats)
    const slatCount = 5;
    for (let i = 1; i <= slatCount; i++) {
      const slat = boxMesh(len - 0.08, 0.018, 0.09, 0, (h * i) / (slatCount + 1), 0, fm, { castShadow: false });
      slat.rotation.x = 0.5;
      g.add(slat);
    }
    g.add(boxMesh(len - 0.08, h - 0.08, 0.01, 0, 0.04, 0, mats.glassClear, { castShadow: false, receiveShadow: false }));
  } else if (op.kind === 'double_shaft_door') {
    // DD1: Double-leaf louvered M.S. shaft door (1060 × 2350 mm) opening INTO Utility!
    const frameMat = mats.metalDark;
    const leafMat = mats.msMetal;
    g.add(boxMesh(0.05, h, t + 0.025, -len / 2 + 0.025, 0, 0, frameMat));
    g.add(boxMesh(0.05, h, t + 0.025, len / 2 - 0.025, 0, 0, frameMat));
    g.add(boxMesh(len, 0.055, t + 0.025, 0, h - 0.055, 0, frameMat));

    const dId = op.id || 'door_dd1';
    const leafW = (len - 0.11) / 2;
    const leafH = h - 0.06;
    const openAngle = 1.05;
    const swing = op.swing ?? 1;
    const isOpen = doorOpenMap && dId in doorOpenMap ? !!doorOpenMap[dId] : false;

    const pivots = [];
    for (const hSign of [-1, 1]) {
      const p = new THREE.Group();
      p.position.set(hSign * (len / 2 - 0.05), 0, 0);
      const signedOpen = swing * hSign * openAngle;
      p.rotation.y = isOpen ? signedOpen : 0;

      // Perimeter stiles & rails of each louvered M.S. leaf
      const lx = -hSign * (leafW / 2);
      const lf = boxMesh(leafW, leafH, 0.036, lx, 0.005, 0, leafMat);
      lf.userData.doorId = dId;
      p.add(lf);
      // Recessed louver slats for realistic ventilated service duct look
      const slats = 11;
      for (let i = 1; i <= slats; i++) {
        const sy = 0.22 + ((leafH - 0.44) * i) / (slats + 1);
        const slat = boxMesh(leafW - 0.09, 0.022, 0.052, lx, sy, 0, mats.metalSteel, { castShadow: false });
        slat.rotation.x = 0.35;
        slat.userData.doorId = dId;
        p.add(slat);
      }
      // Slim vertical pull handle near center meeting stile
      const handle = boxMesh(0.018, 0.18, 0.065, -hSign * (leafW - 0.055), 0.96, 0.025 * swing, mats.metalBrass, { castShadow: false });
      handle.userData.doorId = dId;
      p.add(handle);
      g.add(p);
      pivots.push({ pivot: p, openRot: signedOpen });
    }

    if (doorRegistry) {
      const worldX = isHoriz ? mid : perpCenter;
      const worldZ = isHoriz ? perpCenter : -mid;
      doorRegistry.push({
        id: dId,
        tag: op.tag || 'DD1',
        label: op.label || 'Utility Shaft (DD1)',
        pivot: pivots[0].pivot,
        extraPivots: pivots.slice(1),
        closedRot: 0,
        openRot: pivots[0].openRot,
        isOpen,
        currentRot: isOpen ? pivots[0].openRot : 0,
        pos: new THREE.Vector3(worldX, 1.0, worldZ),
      });
    }
  } else if (op.kind === 'door' || op.kind === 'entry_door' || op.kind === 'shaft_door') {
    const isEntry = op.kind === 'entry_door';
    const isShaft = op.kind === 'shaft_door';
    const frameMat = isShaft ? mats.metalDark : mats.woodWalnut;
    const leafMat = isShaft ? mats.metalSteel : (isEntry ? mats.woodWalnut : mats.woodDoor);

    // Door architrave / frame
    g.add(boxMesh(0.05, h, t + 0.025, -len / 2 + 0.025, 0, 0, frameMat));
    g.add(boxMesh(0.05, h, t + 0.025, len / 2 - 0.025, 0, 0, frameMat));
    g.add(boxMesh(len, 0.055, t + 0.025, 0, h - 0.055, 0, frameMat));

    // Interactive animated door leaf (click in 3D, press E in walkthrough, or use panel buttons!)
    const leafW = len - 0.10;
    const leafH = h - 0.06;
    const pivot = new THREE.Group();
    const hingeSign = op.hinge === 'max' ? 1 : -1;
    pivot.position.set(hingeSign * (len / 2 - 0.05), 0, 0);
    const openAngle = isShaft ? 0.92 : (isEntry ? 1.25 : 1.32);
    const signedOpen = (op.swing ?? 1) * hingeSign * openAngle;
    const dId = op.id || `${op.tag}_${Math.round(mid * 10)}`;
    const isOpen = doorOpenMap && dId in doorOpenMap ? !!doorOpenMap[dId] : !isShaft;
    pivot.rotation.y = isOpen ? signedOpen : 0;

    const leaf = boxMesh(leafW, leafH, 0.042, -hingeSign * (leafW / 2), 0.005, 0, leafMat);
    leaf.userData.doorId = dId;
    pivot.add(leaf);
    // Brass handle
    const handle = boxMesh(0.11, 0.022, 0.09, -hingeSign * (leafW - 0.09), 0.98, 0, mats.metalBrass, { castShadow: false });
    handle.userData.doorId = dId;
    pivot.add(handle);
    g.add(pivot);

    if (doorRegistry) {
      const worldX = isHoriz ? mid : perpCenter;
      const worldZ = isHoriz ? perpCenter : -mid;
      doorRegistry.push({
        id: dId,
        tag: op.tag || 'Door',
        label: op.label || op.tag || 'Door',
        pivot,
        closedRot: 0,
        openRot: signedOpen,
        isOpen,
        currentRot: pivot.rotation.y,
        pos: new THREE.Vector3(worldX, 1.0, worldZ),
      });
    }
  }
  // bay_opening leaves hole open so projecting BW2 assembly fits seamlessly!
  parent.add(g);
}

/** Build detailed BW2 projecting bay windows (450 + 1800 + 450 × 1950 mm) */
function buildBayWindows(ceilingH, mats, group) {
  for (const bw of BAY_WINDOWS) {
    const cx = (bw.x1 + bw.x2) / 2;
    const innerW = bw.x2 - bw.x1;
    const depth = bw.yWall - bw.yOut; // ~0.55m outward (+Z!)
    const sill = Math.min(bw.sill, ceilingH - 0.5);
    const top = Math.min(bw.top, ceilingH - 0.08);
    const winH = top - sill;
    const zIn = -bw.yWall;
    const zOut = -bw.yOut;
    const zMid = (zIn + zOut) / 2;

    const fx1 = bw.frameX1 ?? (bw.x1 - 0.11);
    const fx2 = bw.frameX2 ?? (bw.x2 + 0.11);
    const frameW = fx2 - fx1;
    const fcx = (fx1 + fx2) / 2;
    const outerW = bw.outerX2 - bw.outerX1;
    const outerCX = (bw.outerX1 + bw.outerX2) / 2;

    // Exterior bottom concrete ledge / interior bay bench slab (marble-topped!)
    group.add(boxMesh(outerW + (bw.frameX1 != null ? 0.02 : 0.08), 0.16, depth + 0.34, outerCX, sill - 0.06, zMid - 0.06, mats.wallExt));
    group.add(boxMesh(frameW + 0.04, 0.05, depth + 0.24, fcx, sill + 0.10, zMid - 0.04, mats.floorMarble));

    // Exterior top concrete canopy hood (sealed cleanly into lintel wall with zero hairline gap!)
    group.add(boxMesh(outerW + (bw.frameX1 != null ? 0.02 : 0.14), Math.max(0.22, ceilingH - top + 0.02), depth + 0.38, outerCX, top - 0.02, zMid - 0.02, mats.wallExt));

    // Slim UPVC dark-grey front window frame + mullions (450 + 1800 + 450 mm)
    const f = 0.045;
    const glassBot = sill + 0.15;
    const glassH = winH - 0.15;
    // Front horizontal rails
    group.add(boxMesh(frameW + f, f, f, fcx, glassBot, zOut, mats.upvcFrame, { castShadow: false }));
    group.add(boxMesh(frameW + f, f, f, fcx, top - f, zOut, mats.upvcFrame, { castShadow: false }));
    // Front corner & intermediate slim vertical mullions (all 45mm x 45mm!)
    const mullionXs = bw.mullions ?? [fx1, bw.x1 + 0.42, bw.x2 - 0.42, fx2];
    for (const mx of mullionXs) {
      group.add(boxMesh(f, glassH, f, mx, glassBot, zOut, mats.upvcFrame, { castShadow: false }));
    }
    // Front clear transparent glass + horizontal transom bar (elevation drawing!)
    group.add(boxMesh(frameW + 0.02, 0.03, f, fcx, glassBot + glassH * 0.36, zOut, mats.upvcFrame, { castShadow: false }));
    group.add(boxMesh(frameW - f, glassH - 0.07, 0.012, fcx, glassBot + 0.035, zOut, mats.glassClear, { castShadow: false, receiveShadow: false }));

    // Side return panels: SOLID full-height exterior walls when `bw.solidSides` is true (Bedroom-3!),
    // otherwise fully transparent glass with slim 45mm rails (Bedrooms 1 & 2!).
    if (bw.solidSides) {
      const sL1 = bw.sideLeftX1 ?? (bw.outerX1 - 0.16);
      const sLW = fx1 - sL1 + 0.02;
      const sR2 = bw.sideRightX2 ?? (bw.outerX2 + 0.16);
      const sRW = sR2 - fx2 + 0.02;
      // Full-height solid left & right bay walls sealing into front frame & exterior wall
      group.add(boxMesh(sLW, ceilingH, depth + 0.08, sL1 + sLW / 2, 0.0, zMid - 0.02, mats.wallExt));
      group.add(boxMesh(sRW, ceilingH, depth + 0.08, fx2 - 0.02 + sRW / 2, 0.0, zMid - 0.02, mats.wallExt));
      // Solid masonry apron below front sill so bay alcove is sealed bottom-to-top except the front glass!
      group.add(boxMesh(frameW + 0.08, Math.max(0.05, glassBot), 0.16, fcx, 0.0, zOut + 0.06, mats.wallExt));
    } else {
      for (const sx of [fx1, fx2]) {
        // Bottom & top slim horizontal rails + transom bar along the side return
        group.add(boxMesh(f, f, depth, sx, glassBot, zMid, mats.upvcFrame, { castShadow: false }));
        group.add(boxMesh(f, f, depth, sx, top - f, zMid, mats.upvcFrame, { castShadow: false }));
        group.add(boxMesh(f, 0.028, depth, sx, glassBot + glassH * 0.36, zMid, mats.upvcFrame, { castShadow: false }));
        // Slim vertical rear jamb mullion against the exterior wall (45mm x 45mm, NOT full depth!)
        group.add(boxMesh(f, glassH, f, sx, glassBot, zIn + f / 2, mats.upvcFrame, { castShadow: false }));
        // Crystal-clear transparent side return glass!
        group.add(boxMesh(0.012, glassH - 0.07, Math.max(0.05, depth - f * 2), sx, glassBot + 0.035, zMid, mats.glassClear, { castShadow: false, receiveShadow: false }));
      }
    }
  }
}

/** Build interactive pleated fabric window curtains that ACTUALLY block sunlight when closed! */
function buildCurtains(ceilingH, mats, group, curtainStateMap = {}) {
  const registry = [];
  const fabricMat = new THREE.MeshStandardMaterial({
    color: 0xeae3d6,
    roughness: 0.95,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const pleatShadowMat = new THREE.MeshStandardMaterial({
    color: 0xd9d0c0,
    roughness: 0.96,
    side: THREE.DoubleSide,
  });

  for (const cw of CURTAIN_WINDOWS) {
    const span = cw.x2 - cw.x1;
    const cx = (cw.x1 + cw.x2) / 2;
    const cz = -cw.y;
    const rodY = Math.min(cw.top, ceilingH - 0.08);
    const h = Math.max(0.6, rodY - cw.bottom);

    // Matte-black curtain rod + finials
    group.add(boxMesh(span + 0.16, 0.028, 0.028, cx, rodY, cz, mats.metalDark, { castShadow: false }));

    const makePanel = (side) => {
      const pGroup = new THREE.Group();
      const halfSpan = span / 2;
      // 4 subtle vertical folds for rich architectural drape look
      const pleats = 4;
      for (let i = 0; i < pleats; i++) {
        const frac = (i + 0.5) / pleats;
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(halfSpan / pleats + 0.015, h, i % 2 === 0 ? 0.045 : 0.025),
          i % 2 === 0 ? fabricMat : pleatShadowMat
        );
        // Local X runs [0 .. halfSpan] for left panel, [-halfSpan .. 0] for right panel
        m.position.set(side * frac * halfSpan, -h / 2, i % 2 === 0 ? 0.012 : -0.012);
        m.castShadow = true;
        m.receiveShadow = true;
        pGroup.add(m);
      }
      // Anchor at outer edge so scaling X smoothly opens/closes toward the center!
      pGroup.position.set(side > 0 ? cw.x1 : cw.x2, rodY - 0.02, cz);
      group.add(pGroup);
      return pGroup;
    };

    const leftPanel = makePanel(1);
    const rightPanel = makePanel(-1);
    const initialClosed = cw.id in curtainStateMap ? curtainStateMap[cw.id] : 0;

    const entry = {
      id: cw.id,
      label: cw.label,
      leftPanel,
      rightPanel,
      closed: initialClosed, // 0 = wide open stack, 1 = fully closed blocking sun
      apply(val) {
        const c = Math.max(0, Math.min(1, Number(val)));
        entry.closed = c;
        // At 0 (open): tucked neatly at ~14% width stack flanking the window edges
        const sx = 0.14 + 0.86 * c;
        leftPanel.scale.x = sx;
        rightPanel.scale.x = sx;
        // When open (< 0.25), keep light unobstructed; when closing/closed, cast crisp shadow!
        const cast = c >= 0.22;
        leftPanel.children.forEach((m) => { m.castShadow = cast; });
        rightPanel.children.forEach((m) => { m.castShadow = cast; });
      },
    };
    entry.apply(initialClosed);
    registry.push(entry);
  }
  return registry;
}

/** Build the entire Main Unit + Upper Slab + Neighboring Context Volumes */
export function buildUnit({ ceilingHeightM, floorLevel, showRoof, upperSlabShadow, showContext, showFurniture, glassRail = false, woodFloor = false, doorOpenMap = {}, curtainStateMap = {} }, mats, furnitureGroup) {
  const root = new THREE.Group();
  const unitGroup = new THREE.Group();
  const openingsGroup = new THREE.Group();
  const roofGroup = new THREE.Group();
  const contextGroup = new THREE.Group();
  const doorRegistry = [];
  const floorH = ceilingHeightM + SLAB_T;

  // 1) Room floor slabs (Standard Finish Spec default: Vitrified Tile; skip HOLLOW O.T.S & Pipe Shaft!)
  const matForFloor = (r) => {
    if (r.floor === 'deck') return mats.floorDeck;
    if (r.floor === 'kitchen') return mats.floorKitchen;
    if (r.floor === 'bath') return mats.floorBath;
    if (r.floor === 'ots') return mats.floorOts;
    if (woodFloor && (r.id === 'bed1' || r.id === 'bed2' || r.id === 'bed3')) return mats.floorWood;
    return mats.floorMarble;
  };
  for (const r of ROOMS) {
    if (r.hollowShaft) continue; // Completely HOLLOW straight down to Ground Level!
    const w = r.x2 - r.x1;
    const d = r.y2 - r.y1;
    const cx = (r.x1 + r.x2) / 2;
    const cz = -((r.y1 + r.y2) / 2);
    const fDrop = r.floor === 'deck' ? -0.02 : (r.id === 'utility' ? -0.04 : 0);
    unitGroup.add(boxMesh(w + 0.04, SLAB_T + 0.06, d + 0.04, cx, -(SLAB_T + 0.06) + fDrop, cz, matForFloor(r), { castShadow: true, receiveShadow: true }));
  }

  // Utility realistic wet-area details: granite DW1 threshold step + stainless floor drain grate!
  unitGroup.add(boxMesh(0.16, 0.045, 0.88, 8.955, -0.04, -8.89, mats.graniteDark, { castShadow: false }));
  unitGroup.add(boxMesh(0.13, 0.008, 0.13, 7.90, -0.038, -8.62, mats.metalSteel, { castShadow: false }));
  for (let i = -2; i <= 2; i++) {
    unitGroup.add(boxMesh(0.095, 0.01, 0.009, 7.90, -0.036, -8.62 + i * 0.02, mats.metalDark, { castShadow: false }));
  }

  // Utility DD1 recessed X-marked service pipe shaft cavity (with twin vertical PVC soil/waste stacks!)
  if (UTILITY_SHAFT) {
    const sh = UTILITY_SHAFT;
    const sw = sh.x2 - sh.x1;
    const sd = sh.y2 - sh.y1;
    const scx = (sh.x1 + sh.x2) / 2;
    const scz = -((sh.y1 + sh.y2) / 2);
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.95 });
    const pvcMat = new THREE.MeshStandardMaterial({ color: 0x9fa6ac, roughness: 0.52 });
    const pvcGrey = new THREE.MeshStandardMaterial({ color: 0x7c848c, roughness: 0.58 });
    // Solid shaft side & back walls
    unitGroup.add(boxMesh(0.12, ceilingHeightM, sd, sh.x1 - 0.04, 0, scz, mats.wallExt));
    unitGroup.add(boxMesh(0.12, ceilingHeightM, sd, sh.x2 + 0.04, 0, scz, mats.wallExt));
    unitGroup.add(boxMesh(sw + 0.20, ceilingHeightM, 0.12, scx, 0, -sh.y2, darkMat));
    // Solid filler wall behind Kitchen east of shaft so Rear Unit setback shows zero gap!
    unitGroup.add(boxMesh(14.175 - sh.x2, ceilingHeightM, sd + 0.04, (sh.x2 + 14.175) / 2, 0, scz, mats.contextWall));
    // Twin vertical PVC plumbing stacks inside the shaft behind DD1!
    const pipe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, ceilingHeightM, 12), pvcMat);
    pipe1.position.set(sh.x1 + 0.26, ceilingHeightM / 2, -(sh.y1 + 0.22));
    unitGroup.add(pipe1);
    const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, ceilingHeightM, 12), pvcGrey);
    pipe2.position.set(sh.x1 + 0.56, ceilingHeightM / 2, -(sh.y1 + 0.24));
    unitGroup.add(pipe2);
    const pipe3 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, ceilingHeightM, 10), pvcMat);
    pipe3.position.set(sh.x1 + 0.80, ceilingHeightM / 2, -(sh.y1 + 0.26));
    unitGroup.add(pipe3);
    // Horizontal collar clamps on stacks
    for (const cy of [0.85, 1.85]) {
      unitGroup.add(boxMesh(sw - 0.06, 0.035, 0.04, scx, cy, -(sh.y1 + 0.24), mats.metalDark, { castShadow: false }));
    }
  }

  // 2) Exterior & interior walls with punched openings
  for (const rect of WALL_RECTS) {
    buildWallWithOpenings(rect, ceilingHeightM, mats, unitGroup, openingsGroup, doorRegistry, doorOpenMap);
  }

  // 3) Overhead beam headers (Kitchen, Foyer, Hallway open arches)
  for (const hd of HEADERS) {
    const w = hd.x2 - hd.x1;
    const d = hd.y2 - hd.y1;
    const btm = Math.min(hd.bottom, ceilingHeightM - 0.15);
    unitGroup.add(boxMesh(w, ceilingHeightM - btm, d, (hd.x1 + hd.x2) / 2, btm, -((hd.y1 + hd.y2) / 2), mats.wallInt));
  }

  // 4) Bay Windows (BW2 × 2)
  buildBayWindows(ceilingHeightM, mats, unitGroup);

  // 5) Plumbing / RWP shafts
  for (const sh of SHAFTS) {
    unitGroup.add(boxMesh(sh.x2 - sh.x1, ceilingHeightM, sh.y2 - sh.y1, (sh.x1 + sh.x2) / 2, 0, -((sh.y1 + sh.y2) / 2), mats.wallExt));
  }

  // 5b) Standard Finish Spec Ceramic Wall Dado Tiles (Bathrooms up to false ceiling + Kitchen backsplash!)
  const bathDadoH = Math.min(2.40, ceilingHeightM - 0.15);
  // TOI-1 (x: 8.68..10.205, y: 4.97..7.42)
  unitGroup.add(boxMesh(0.012, bathDadoH, 2.40, 10.195, 0.0, -6.20, mats.wallDadoBath, { castShadow: false }));
  unitGroup.add(boxMesh(1.48, bathDadoH, 0.012, 9.44, 0.0, -7.41, mats.wallDadoBath, { castShadow: false }));
  // TOI-2 (x: 1.955..3.485, y: 1.20..3.65)
  unitGroup.add(boxMesh(0.012, bathDadoH, 2.40, 1.965, 0.0, -2.42, mats.wallDadoBath, { castShadow: false }));
  unitGroup.add(boxMesh(1.48, bathDadoH, 0.012, 2.72, 0.0, -3.64, mats.wallDadoBath, { castShadow: false }));
  // TOI-3 (x: 3.81..5.335, y: 4.97..7.42)
  unitGroup.add(boxMesh(0.012, bathDadoH, 2.40, 5.325, 0.0, -6.20, mats.wallDadoBath, { castShadow: false }));
  unitGroup.add(boxMesh(0.012, bathDadoH, 2.40, 3.82, 0.0, -6.20, mats.wallDadoBath, { castShadow: false }));
  // Kitchen ceramic dado backsplash matching updated Basin (top-left) + Fridge (bottom-right)!
  unitGroup.add(boxMesh(3.26, 0.67, 0.014, 10.65, 0.88, -10.015, mats.wallDadoKitchen, { castShadow: false }));
  unitGroup.add(boxMesh(1.30, 0.67, 0.014, 9.65, 0.88, -7.585, mats.wallDadoKitchen, { castShadow: false }));

  // 5c) Full-height Horizontal Louvered Duct Screens (TOI-2 shaft & Kitchen Utility Duct per elevation / section!)
  for (const ld of LOUVER_DUCTS) {
    const w = ld.x2 - ld.x1;
    const cx = (ld.x1 + ld.x2) / 2;
    const cz = -ld.y;
    const hTop = ceilingHeightM - ld.topMargin;
    const spanH = Math.max(0.4, hTop - ld.sill);
    // Side framing stiles
    unitGroup.add(boxMesh(0.05, spanH, 0.06, ld.x1 + 0.025, ld.sill, cz, mats.msMetal, { castShadow: false }));
    unitGroup.add(boxMesh(0.05, spanH, 0.06, ld.x2 - 0.025, ld.sill, cz, mats.msMetal, { castShadow: false }));
    // Horizontal powder-coated louvers
    const step = spanH / ld.slats;
    for (let i = 0; i <= ld.slats; i++) {
      const slat = boxMesh(w - 0.06, 0.022, 0.09, cx, ld.sill + i * step, cz, mats.msMetal, { castShadow: false });
      slat.rotation.x = 0.45;
      unitGroup.add(slat);
    }
  }

  // 6) Balcony & Utility Railings (Standard Finish Spec & elevation default = MS vertical picket railing!)
  for (const rl of RAILINGS) {
    const isH = Math.abs(rl.y2 - rl.y1) < 0.01;
    const len = isH ? Math.abs(rl.x2 - rl.x1) : Math.abs(rl.y2 - rl.y1);
    const cx = (rl.x1 + rl.x2) / 2;
    const cz = -((rl.y1 + rl.y2) / 2);
    const useGlass = glassRail && rl.kind === 'deck';
    const isUtil = rl.kind === 'utility';
    const baseY = isUtil ? 0.14 : 0.02;
    const rTop = isUtil ? 1.10 : rl.h;
    const rH = Math.max(0.3, rTop - baseY);

    if (isH) {
      unitGroup.add(boxMesh(len, 0.08, 0.10, cx, -0.02, cz, mats.wallExt));
      unitGroup.add(boxMesh(len, 0.045, 0.055, cx, rTop, cz, mats.msMetal));
      if (useGlass) {
        unitGroup.add(boxMesh(len, rH - 0.06, 0.02, cx, baseY + 0.04, cz, mats.glassRail, { castShadow: false }));
      } else {
        // Bottom & mid rails + powder-coated MS vertical pickets (~120mm spacing!)
        unitGroup.add(boxMesh(len, 0.03, 0.035, cx, baseY + 0.06, cz, mats.msMetal, { castShadow: false }));
        const count = Math.max(2, Math.round(len / 0.125));
        for (let i = 0; i <= count; i++) {
          const px = Math.min(rl.x1, rl.x2) + (len * i) / count;
          const thick = (i === 0 || i === count) ? 0.04 : 0.018;
          unitGroup.add(boxMesh(thick, rH, thick, px, baseY, cz, mats.msMetal, { castShadow: false }));
        }
      }
    } else {
      if (rl.kind === 'deck') unitGroup.add(boxMesh(0.10, 0.08, len, cx, -0.02, cz, mats.wallExt));
      unitGroup.add(boxMesh(0.055, 0.045, len, cx, rTop, cz, mats.msMetal));
      if (useGlass) {
        unitGroup.add(boxMesh(0.02, rH - 0.06, len, cx, baseY + 0.04, cz, mats.glassRail, { castShadow: false }));
      } else {
        unitGroup.add(boxMesh(0.035, 0.03, len, cx, baseY + 0.06, cz, mats.msMetal, { castShadow: false }));
        const stepSz = isUtil ? 0.13 : 0.125;
        const count = Math.max(2, Math.round(len / stepSz));
        for (let i = 0; i <= count; i++) {
          const pz = -Math.min(rl.y1, rl.y2) - (len * i) / count;
          const thick = (i === 0 || i === count) ? 0.04 : 0.018;
          unitGroup.add(boxMesh(thick, rH, thick, cx, baseY, pz, mats.msMetal, { castShadow: false }));
        }
        // Utility courtyard side: slim airy overhead MS safety bars (1.10 m -> ceiling) so light floods in!
        if (isUtil) {
          const barTop = Math.max(1.8, ceilingHeightM - 0.12);
          const barH = barTop - rTop;
          unitGroup.add(boxMesh(0.035, 0.035, len, cx, barTop, cz, mats.msMetal, { castShadow: false }));
          const gCount = Math.max(3, Math.round(len / 0.22));
          for (let i = 0; i <= gCount; i++) {
            const pz = -Math.min(rl.y1, rl.y2) - (len * i) / gCount;
            unitGroup.add(boxMesh(0.012, barH, 0.012, cx, rTop, pz, mats.msMetal, { castShadow: false }));
          }
        }
      }
    }
  }

  // 7) Subtle exterior soffit/slab ceiling above the unit (EXCLUDING O.T.S & Pipe Shaft so real sunlight enters O.T.S!)
  // Even when "Show Ceiling" is OFF (Dollhouse mode), `shadowOnly` material still casts the TRUE shadow of the floor above!
  const roofMat = showRoof ? mats.ceiling : (upperSlabShadow ? mats.shadowOnly : null);
  if (roofMat) {
    for (const r of ROOMS) {
      if (r.openSky) continue; // O.T.S and Pipe Shaft are OPEN TO SKY!
      const w = r.x2 - r.x1 + 0.18;
      const d = r.y2 - r.y1 + 0.18;
      const cx = (r.x1 + r.x2) / 2;
      const cz = -((r.y1 + r.y2) / 2);
      const slab = boxMesh(w, SLAB_T, d, cx, ceilingHeightM, cz, roofMat, {
        castShadow: upperSlabShadow || showRoof,
        receiveShadow: showRoof,
      });
      roofGroup.add(slab);
    }
    // Overhanging drop beam along Sitout front edge for realistic balcony sun cutoff
    roofGroup.add(boxMesh(3.85, 0.24, 0.16, 12.19, ceilingHeightM - 0.12, 0.64, roofMat, {
      castShadow: upperSlabShadow || showRoof,
      receiveShadow: showRoof,
    }));
  }

  // 8) Neighboring Context Volumes (Adjacent Wing SSE, Adjacent Unit NNW + projecting sitout, Rear Main Wing corridor/Rear Unit)
  // Full 16-floor tower body is now grounded by `buildSocietyContext`!
  const totalFloors = 16;
  const aboveH = Math.max(0.5, (totalFloors - floorLevel + 1) * floorH);
  const belowH = Math.max(floorH * 1.5, (floorLevel - 1) * floorH);

  // Subtle floor slab bands on neighboring facades so the tower reads as real architecture
  if (showContext) {
    // In Dollhouse mode (!showRoof), keep neighbor walls above floor level as invisible shadow casters
    // so you have an unobstructed view of every room (including Foyer & Living) while keeping 100% TRUE shadows!
    for (const cv of CONTEXT_VOLUMES) {
      const w = cv.x2 - cv.x1;
      const d = cv.y2 - cv.y1;
      const cx = (cv.x1 + cv.x2) / 2;
      const cz = -((cv.y1 + cv.y2) / 2);

      if (cv.isBalconyStack) {
        // Adjacent Unit protruding balcony fin/slab stack (+0.55m past Main Unit!)
        contextGroup.add(boxMesh(0.16, ceilingHeightM + 2.5 * floorH, d, 14.175, -floorH, cz, showRoof ? mats.contextAccent : mats.shadowOnly));
        for (let f = -1; f <= 3; f++) {
          const sy = f * floorH + ceilingHeightM;
          const m = (f < 0 || showRoof) ? mats.contextWall : mats.shadowOnly;
          contextGroup.add(boxMesh(w, SLAB_T + 0.08, d, cx, sy, cz, m, { castShadow: true, receiveShadow: showRoof }));
        }
      } else {
        const visAbove = Math.min(aboveH, 6.2 * floorH);
        const visBelow = Math.min(belowH, 2.5 * floorH);
        const baseMat = cv.name.includes('Rear Unit') || cv.name.includes('Core') ? mats.contextAccent : mats.contextWall;
        // Stop below-floor context cleanly 0.08 m under Main Unit floor so Top View reads crisp & bright!
        contextGroup.add(boxMesh(w, Math.max(0.2, visBelow - 0.08), d, cx, -visBelow, cz, baseMat, { castShadow: false, receiveShadow: true }));
        contextGroup.add(boxMesh(w, visAbove, d, cx, 0, cz, showRoof ? baseMat : mats.shadowOnly, { castShadow: true, receiveShadow: showRoof }));

        for (let f = -2; f <= (showRoof ? 5 : -1); f++) {
          const fy = f * floorH;
          if (fy < -visBelow || fy > visAbove) continue;
          contextGroup.add(boxMesh(w + 0.14, 0.16, d + 0.14, cx, fy + ceilingHeightM, cz, mats.contextAccent, { castShadow: false }));
        }
      }
    }

    // O.T.S Upper Lightwell Shaft walls (on 10/16 floor = 6 full floors ~18.3 m above!)
    const otsLevelsAbove = Math.max(0.25, totalFloors - floorLevel);
    const otsRise = otsLevelsAbove * floorH;
    const otsWalls = [
      [3.03 + 0.32, otsRise, 0.16, 7.01, ceilingHeightM + SLAB_T, -7.50], // top rear wall
      [3.03 + 0.32, otsRise, 0.16, 7.01, ceilingHeightM + SLAB_T, -4.89], // bottom hall wall
      [0.16, otsRise, 2.45 + 0.32, 5.415, ceilingHeightM + SLAB_T, -6.195], // left wall
      [0.16, otsRise, 2.45 + 0.32, 8.60, ceilingHeightM + SLAB_T, -6.195],  // right wall
    ];
    for (const [w, h, d, cx, by, cz] of otsWalls) {
      contextGroup.add(boxMesh(w, h, d, cx, by, cz, showRoof ? mats.contextWall : mats.shadowOnly, { castShadow: true, receiveShadow: showRoof }));
    }
    if (showRoof) {
      for (let f = 1; f <= Math.floor(otsLevelsAbove); f++) {
        contextGroup.add(boxMesh(3.45, 0.14, 2.86, 7.01, ceilingHeightM + SLAB_T + f * floorH, -6.195, mats.contextAccent, { castShadow: false }));
      }
    }
  }

  // Interactive pleated curtains across SD & all 3 BW2 bay windows!
  const curtainRegistry = buildCurtains(ceilingHeightM, mats, openingsGroup, curtainStateMap);

  // Furniture visibility
  furnitureGroup.visible = showFurniture;

  root.add(unitGroup);
  root.add(openingsGroup);
  root.add(roofGroup);
  root.add(contextGroup);
  root.userData.doorRegistry = doorRegistry;
  root.userData.curtainRegistry = curtainRegistry;
  return root;
}

function makeClockBadgeSprite(text, bg = 'rgba(20, 22, 28, 0.88)', fg = '#ffe082', border = '#f5b342') {
  const cv = document.createElement('canvas');
  cv.width = 96; cv.height = 52;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(6, 6, 84, 40, 18); ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = 'bold 28px Segoe UI, system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 48, 27);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
  sp.scale.set(1.32, 0.72, 1);
  sp.renderOrder = 8;
  return sp;
}

/** Build a high-clarity 3D Sun Path Arc + Labeled Hour Badges + Solar Ray + Plumb Line + Solstice Ghosts */
export function buildSunPathArc(getSunPosFn, sunToWorldDirFn, radius = 19, getSolsticePosFns = null) {
  const group = new THREE.Group();
  const center = new THREE.Vector3(7.0, 1.5, -4.2);

  // Helper to build a bold TubeGeometry solar arc (replaces faint 1px WebGL line!)
  const addArcTube = (sampleFn, tubeR, colorFnOrHex, opacity) => {
    const pts = [];
    const hours = [];
    for (let h = 5.0; h <= 19.5; h += 0.16) {
      const s = sampleFn(h);
      if (s.altitude >= 0) {
        const d = sunToWorldDirFn(s.altitude, s.azimuth);
        pts.push(new THREE.Vector3(center.x + d.x * radius, center.y + d.y * radius, center.z + d.z * radius));
        hours.push(h);
      }
    }
    if (pts.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, tubeR, 8, false);
    if (typeof colorFnOrHex === 'function') {
      const posAttr = tubeGeo.attributes.position;
      const colors = new Float32Array(posAttr.count * 3);
      const col = new THREE.Color();
      const segs = 64, radSegs = 9;
      for (let i = 0; i <= segs; i++) {
        const frac = i / segs;
        col.copy(colorFnOrHex(frac));
        for (let j = 0; j < radSegs; j++) {
          const idx = i * radSegs + j;
          if (idx < posAttr.count) {
            colors[idx * 3] = col.r;
            colors[idx * 3 + 1] = col.g;
            colors[idx * 3 + 2] = col.b;
          }
        }
      }
      tubeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      group.add(new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity })));
    } else {
      group.add(new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({ color: colorFnOrHex, transparent: true, opacity })));
    }
  };

  // Faint Summer (Jun 21) & Winter (Dec 21) reference arcs for instant seasonal comparison
  if (getSolsticePosFns?.summer) addArcTube(getSolsticePosFns.summer, 0.036, 0x8ecae6, 0.30);
  if (getSolsticePosFns?.winter) addArcTube(getSolsticePosFns.winter, 0.036, 0xf28482, 0.30);

  // Active-day bold gradient TubeGeometry arc (warm orange dawn -> bright gold noon -> deep amber dusk!)
  addArcTube(getSunPosFn, 0.095, (frac) => {
    const cDawn = new THREE.Color(0xff7b29);
    const cNoon = new THREE.Color(0xffe169);
    const cDusk = new THREE.Color(0xff6b35);
    if (frac < 0.5) return cDawn.lerp(cNoon, frac * 2);
    return cNoon.lerp(cDusk, (frac - 0.5) * 2);
  }, 0.92);

  // Hourly tick beads + crisp labeled clock badges (6a, 8a, 10a, 12p, 2p, 4p, 6p)
  const beadGeo = new THREE.SphereGeometry(0.22, 12, 12);
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });
  const fmtHr = (h) => (h === 12 ? '12p' : (h < 12 ? `${h}a` : `${h - 12}p`));
  for (let h = 6; h <= 18; h += 1) {
    const s = getSunPosFn(h);
    if (s.altitude > 1) {
      const d = sunToWorldDirFn(s.altitude, s.azimuth);
      const bx = center.x + d.x * radius;
      const by = center.y + d.y * radius;
      const bz = center.z + d.z * radius;
      const m = new THREE.Mesh(beadGeo, beadMat);
      m.position.set(bx, by, bz);
      group.add(m);
      if (h % 2 === 0) {
        const badge = makeClockBadgeSprite(fmtHr(h));
        badge.position.set(bx, by + 1.15, bz);
        group.add(badge);
      }
    }
  }

  // Horizon compass ring around the unit (crisper & thicker!)
  const ringGeo = new THREE.RingGeometry(radius - 0.14, radius + 0.14, 96);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.36, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(center.x, 0.03, center.z);
  group.add(ring);

  // Cardinal ticks + subtle E / S / W labels (N has bold red 3D arrow!)
  for (const [az, col, len, lbl] of [[0, 0xff5a4f, 2.2, null], [90, 0xffe08a, 1.4, 'E'], [180, 0xa0b4cc, 1.4, 'S'], [270, 0xa0b4cc, 1.4, 'W']]) {
    const d = sunToWorldDirFn(0, az);
    const tickPts = [
      new THREE.Vector3(center.x + d.x * (radius - len * 0.4), 0.06, center.z + d.z * (radius - len * 0.4)),
      new THREE.Vector3(center.x + d.x * (radius + len * 0.8), 0.06, center.z + d.z * (radius + len * 0.8)),
    ];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(tickPts), new THREE.LineBasicMaterial({ color: col })));
    if (lbl) {
      const sp = makeClockBadgeSprite(lbl, 'rgba(18,22,30,0.75)', '#e5edf7', 'rgba(255,255,255,0.45)');
      sp.scale.set(1.25, 0.72, 1);
      sp.position.set(center.x + d.x * (radius + 1.9), 0.3, center.z + d.z * (radius + 1.9));
      group.add(sp);
    }
  }

  // Glowing Sun Orb + Halo Sprite
  const sunOrb = new THREE.Group();
  sunOrb.name = 'sunOrb';
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff0a8 })
  );
  sunOrb.add(core);

  const haloCv = document.createElement('canvas');
  haloCv.width = 128; haloCv.height = 128;
  const hctx = haloCv.getContext('2d');
  const hg = hctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  hg.addColorStop(0.0, 'rgba(255, 240, 160, 0.95)');
  hg.addColorStop(0.35, 'rgba(255, 185, 65, 0.55)');
  hg.addColorStop(1.0, 'rgba(255, 160, 40, 0.0)');
  hctx.fillStyle = hg;
  hctx.fillRect(0, 0, 128, 128);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(haloCv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(3.8, 3.8, 1);
  sunOrb.add(halo);
  group.add(sunOrb);

  // Live dashed incoming solar ray (Sun Orb -> Main Unit center)
  const rayLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([center.clone(), center.clone()]),
    new THREE.LineDashedMaterial({ color: 0xffcf56, dashSize: 0.55, gapSize: 0.35, transparent: true, opacity: 0.85 })
  );
  rayLine.name = 'sunRayLine';
  group.add(rayLine);

  // Live vertical dashed plumb line (Sun Orb -> Ground compass ring) + ground azimuth dot!
  const plumbLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([center.clone(), center.clone()]),
    new THREE.LineDashedMaterial({ color: 0xffe08a, dashSize: 0.4, gapSize: 0.35, transparent: true, opacity: 0.65 })
  );
  plumbLine.name = 'sunPlumbLine';
  group.add(plumbLine);

  const groundDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffb703 })
  );
  groundDot.name = 'sunGroundDot';
  group.add(groundDot);

  return { group, sunOrb, rayLine, plumbLine, groundDot, center, radius };
}

/**
 * Sky-Scale Sun Orb, Corona & Translucent Path Arc for Walkthrough / Window Views
 * Placed at r = 410 m (strictly INSIDE the 457..623 m horizonDome cylinder) with depthTest: true
 * so solid interior walls naturally occlude it while Sitout/windows reveal the glowing moving sun!
 */
export function buildWalkthroughSkySun(getSunPosFn, sunToWorldDirFn, radius = 410) {
  const group = new THREE.Group();
  group.name = 'walkthroughSkySun';
  const center = new THREE.Vector3(7.0, 1.5, -4.2);

  // Subtle translucent daily arc across the sky (depthTest: true so walls block it!)
  const pts = [];
  for (let h = 5.2; h <= 19.2; h += 0.25) {
    const s = getSunPosFn(h);
    if (s.altitude >= 2.0) {
      const d = sunToWorldDirFn(s.altitude, s.azimuth);
      pts.push(new THREE.Vector3(center.x + d.x * radius, center.y + d.y * radius, center.z + d.z * radius));
    }
  }
  const arcGroup = new THREE.Group();
  arcGroup.name = 'walkSkyArc';
  if (pts.length >= 2) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.68, 6, false);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xffe69c,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      fog: false,
    });
    const arcMesh = new THREE.Mesh(tubeGeo, arcMat);
    arcMesh.renderOrder = 2;
    arcGroup.add(arcMesh);
  }

  // Tiny sky hour ticks (6a..6p) on the sky dome arc
  const fmtHr = (h) => (h === 12 ? '12p' : (h < 12 ? `${h}a` : `${h - 12}p`));
  for (let h = 6; h <= 18; h += 2) {
    const s = getSunPosFn(h);
    if (s.altitude > 1.0) {
      const d = sunToWorldDirFn(s.altitude, s.azimuth);
      const bx = center.x + d.x * radius;
      const by = center.y + d.y * radius;
      const bz = center.z + d.z * radius;
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffe89e, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, fog: false })
      );
      bead.position.set(bx, by, bz);
      bead.renderOrder = 3;
      arcGroup.add(bead);

      const cv = document.createElement('canvas');
      cv.width = 96; cv.height = 52;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = 'rgba(18, 22, 28, 0.78)';
      ctx.beginPath(); ctx.roundRect(6, 6, 84, 40, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 210, 100, 0.9)'; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.fillStyle = '#ffe599';
      ctx.font = 'bold 28px Segoe UI, system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(fmtHr(h), 48, 27);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(cv),
        transparent: true,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
        fog: false,
      }));
      sp.scale.set(28, 15, 1);
      sp.position.set(bx, by + 18, bz);
      sp.renderOrder = 4;
      arcGroup.add(sp);
    }
  }
  group.add(arcGroup);

  // Blazing Sun Orb + double-layered additive Corona (radiant white-hot core > golden halo!)
  const orb = new THREE.Group();
  orb.name = 'walkSkySunOrb';
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0, depthWrite: false, depthTest: true, toneMapped: false, fog: false });
  const core = new THREE.Mesh(new THREE.SphereGeometry(7.6, 20, 20), coreMat);
  core.renderOrder = 4;
  orb.add(core);

  const haloCv = document.createElement('canvas');
  haloCv.width = 256; haloCv.height = 256;
  const hctx = haloCv.getContext('2d');
  const hg = hctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  hg.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
  hg.addColorStop(0.14, 'rgba(255, 232, 155, 0.90)');
  hg.addColorStop(0.38, 'rgba(255, 185, 78, 0.34)');
  hg.addColorStop(1.0, 'rgba(255, 145, 45, 0.0)');
  hctx.fillStyle = hg;
  hctx.fillRect(0, 0, 256, 256);
  const haloMat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(haloCv),
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(118, 118, 1);
  halo.renderOrder = 3;
  orb.add(halo);
  group.add(orb);

  return { group, arcGroup, orb, coreMat, haloMat, center, radius };
}

/**
 * Dynamic Volumetric Sunbeam Shafts inside Living, Bed-1, Bed-2 & Bed-3
 * Projects physically clipped light shafts from each sunlit aperture along the exact solar vector,
 * automatically responding to sun elevation, overhang cutoff, ceiling height & curtain sliders!
 */
export function createSunbeamShafts() {
  const group = new THREE.Group();
  group.name = 'sunbeamShafts';
  group.renderOrder = 6;

  const apertures = [
    { id: 'living', x1: 11.01, x2: 13.37, sill: 0.02, top: 2.15, z: -1.27, overhang: 1.98, roomMinX: 10.42, roomMaxX: 13.96, roomMinZ: -7.35 },
    { id: 'bed1',   x1: 7.72,  x2: 9.64,  sill: 0.36, top: 2.15, z: 0.70,  overhang: 0.16, roomMinX: 7.22,  roomMaxX: 10.14, roomMinZ: -3.58 },
    { id: 'bed2',   x1: 4.36,  x2: 6.28,  sill: 0.36, top: 2.15, z: 0.70,  overhang: 0.16, roomMinX: 3.72,  roomMaxX: 6.92,  roomMinZ: -3.58 },
    { id: 'bed3',   x1: 0.08,  x2: 1.72,  sill: 0.36, top: 2.15, z: -2.62, overhang: 0.16, roomMinX: 0.08,  roomMaxX: 3.55,  roomMinZ: -8.02 },
  ];

  const shaftVert = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const shaftFrag = /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    void main() {
      // Silky volumetric fade from window entrance (vUv.y = 0) down to floor landing (vUv.y = 1)
      float along = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - smoothstep(0.18, 1.0, vUv.y), 1.35);
      float edge = smoothstep(0.0, 0.28, vUv.x) * (1.0 - smoothstep(0.72, 1.0, vUv.x));
      float a = uOpacity * along * edge;
      if (a < 0.002) discard;
      gl_FragColor = vec4(uColor, a);
    }
  `;

  const entries = apertures.map((ap) => {
    const geo = new THREE.BufferGeometry();
    // 4-sided light frustum + 2 inner volumetric slices = 6 quads = 12 triangles = 36 verts
    const pos = new Float32Array(36 * 3);
    const uv = new Float32Array(36 * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffdf96) },
        uOpacity: { value: 0.0 },
      },
      vertexShader: shaftVert,
      fragmentShader: shaftFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { ap, mesh, geo, mat };
  });

  function writeQuad(posArr, uvArr, qIdx, p0, p1, p2, p3) {
    const baseP = qIdx * 18;
    const baseU = qIdx * 12;
    const verts = [p0, p1, p2, p0, p2, p3];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
    for (let i = 0; i < 6; i++) {
      posArr[baseP + i * 3] = verts[i].x;
      posArr[baseP + i * 3 + 1] = verts[i].y;
      posArr[baseP + i * 3 + 2] = verts[i].z;
      uvArr[baseU + i * 2] = uvs[i][0];
      uvArr[baseU + i * 2 + 1] = uvs[i][1];
    }
  }

  function projectToRoom(start, dirIn, ap) {
    let t = 5.4;
    if (dirIn.y < -0.005) t = Math.min(t, Math.max(0, -start.y / dirIn.y));
    if (dirIn.z < -0.005) t = Math.min(t, Math.max(0, (ap.roomMinZ - start.z) / dirIn.z));
    if (dirIn.x < -0.005) t = Math.min(t, Math.max(0, (ap.roomMinX - start.x) / dirIn.x));
    if (dirIn.x > 0.005) t = Math.min(t, Math.max(0, (ap.roomMaxX - start.x) / dirIn.x));
    return new THREE.Vector3(start.x + dirIn.x * t, Math.max(0.01, start.y + dirIn.y * t), start.z + dirIn.z * t);
  }

  function update({ sunDir, sunAlt, ceilingH, curtainStateMap = {}, visible = true }) {
    group.visible = visible;
    if (!visible) return;
    // Incoming sunlight travels opposite sunDir (from sky into +Z-facing rooms when sunDir.z > 0)
    const dirIn = new THREE.Vector3(-sunDir.x, -sunDir.y, -sunDir.z);
    const lowWarm = new THREE.Color(0xffa94d);
    const brightDay = new THREE.Color(0xfff0c2);
    const colT = Math.min(1, Math.max(0, sunAlt / 32));
    const shaftCol = lowWarm.lerp(brightDay, Math.pow(colT, 0.7));

    for (const { ap, mesh, geo, mat } of entries) {
      const openFactor = 1.0 - Math.max(0, Math.min(1, curtainStateMap[ap.id] ?? 0));
      if (sunAlt <= 1.2 || sunDir.z <= 0.08 || openFactor <= 0.08) {
        mesh.visible = false;
        continue;
      }
      // Overhang shadow cutoff from balcony slab above (crucial for realistic Living/Sitout rays!)
      const drop = (ap.overhang * sunDir.y) / Math.max(0.12, sunDir.z);
      const effTop = Math.min(ap.top, ceilingH - drop);
      const effBot = ap.sill;
      if (effTop <= effBot + 0.08) {
        mesh.visible = false;
        continue;
      }
      // Keep rays clear when curtains partially closed by narrowing aperture symmetrically
      const halfOpenW = ((ap.x2 - ap.x1) * Math.max(0.16, openFactor)) / 2;
      const cx = (ap.x1 + ap.x2) / 2;
      const sx1 = cx - halfOpenW;
      const sx2 = cx + halfOpenW;

      const bl = new THREE.Vector3(sx1, effBot, ap.z);
      const br = new THREE.Vector3(sx2, effBot, ap.z);
      const tr = new THREE.Vector3(sx2, effTop, ap.z);
      const tl = new THREE.Vector3(sx1, effTop, ap.z);
      const ebl = projectToRoom(bl, dirIn, ap);
      const ebr = projectToRoom(br, dirIn, ap);
      const etr = projectToRoom(tr, dirIn, ap);
      const etl = projectToRoom(tl, dirIn, ap);

      const ml = new THREE.Vector3(sx1, (effBot + effTop) * 0.5, ap.z);
      const mr = new THREE.Vector3(sx2, (effBot + effTop) * 0.5, ap.z);
      const mb = new THREE.Vector3(cx, effBot, ap.z);
      const mt = new THREE.Vector3(cx, effTop, ap.z);
      const eml = projectToRoom(ml, dirIn, ap);
      const emr = projectToRoom(mr, dirIn, ap);
      const emb = projectToRoom(mb, dirIn, ap);
      const emt = projectToRoom(mt, dirIn, ap);

      const posArr = geo.attributes.position.array;
      const uvArr = geo.attributes.uv.array;
      writeQuad(posArr, uvArr, 0, tl, tr, etr, etl);
      writeQuad(posArr, uvArr, 1, bl, br, ebr, ebl);
      writeQuad(posArr, uvArr, 2, bl, tl, etl, ebl);
      writeQuad(posArr, uvArr, 3, br, tr, etr, ebr);
      writeQuad(posArr, uvArr, 4, ml, mr, emr, eml);
      writeQuad(posArr, uvArr, 5, mb, mt, emt, emb);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.uv.needsUpdate = true;

      const incidence = Math.min(1, sunDir.z * 1.15);
      const alpha = (0.042 + 0.072 * incidence) * Math.min(1, sunAlt / 10) * openFactor;
      mat.uniforms.uColor.value.copy(shaftCol);
      mat.uniforms.uOpacity.value = alpha;
      mesh.visible = alpha > 0.004;
    }
  }

  return { group, update };
}
