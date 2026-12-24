import * as THREE from 'three';

/**
 * Interactive 3D Surface Measurement Tool
 * - Click Point A -> live rubber-band preview -> click Point B on any visible solid surface
 *   (walls, floors, ceilings, bay benches, counters, doors, furniture).
 * - Automatically skips invisible `shadowOnly` slabs, sky/horizon, and ultra-clear glass panes.
 * - Shows Total 3D Distance, Horizontal Length/Depth (ΔXZ), and Vertical Height (ΔY)
 *   with crisp orthogonal helper legs when diagonal.
 * - Hold Shift while picking Point B to snap strictly to Vertical (Y), X, or Z wall axis!
 */

const FT_PER_M = 3.280839895;

function isEffectivelyVisible(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function isMeasurableMesh(obj) {
  if (!obj.isMesh || obj.userData?.isMeasureHelper) return false;
  if (!isEffectivelyVisible(obj)) return false;
  const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  if (!mat) return false;
  if (mat.colorWrite === false) return false; // Ignore invisible Dollhouse shadow-only slabs!
  if (mat.transparent && mat.opacity < 0.28) return false; // Click through clear glass to frames/walls
  return true;
}

export function formatLength(meters, unit = 'm') {
  const m = Math.max(0, Number(meters) || 0);
  if (unit === 'cm') {
    return `${(m * 100).toFixed(m < 1 ? 1 : 0)} cm`;
  }
  if (unit === 'ftin') {
    const totalIn = m * FT_PER_M * 12;
    const ft = Math.floor(totalIn / 12);
    const inches = totalIn - ft * 12;
    if (inches >= 11.95) return `${ft + 1}'0.0"`;
    return `${ft}'${inches.toFixed(1)}"`;
  }
  return `${m.toFixed(2)} m`;
}

export function createMeasureTool({ scene, camera, domElement, getTargets, labelsLayer, onChange }) {
  const group = new THREE.Group();
  group.name = 'measureToolGroup';
  group.userData.isMeasureHelper = true;
  scene.add(group);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmpProj = new THREE.Vector3();

  // Shared materials (depthTest: false keeps pins/lines crisply legible on flush walls/floors)
  const pinMatDone = new THREE.MeshBasicMaterial({ color: 0x38e8b0, depthTest: false, transparent: true, opacity: 0.96 });
  const pinMatActive = new THREE.MeshBasicMaterial({ color: 0xf5b342, depthTest: false, transparent: true, opacity: 0.98 });
  const lineMatDone = new THREE.LineBasicMaterial({ color: 0x38e8b0, depthTest: false, transparent: true, opacity: 0.98 });
  const lineMatPreview = new THREE.LineBasicMaterial({ color: 0xf5b342, depthTest: false, transparent: true, opacity: 0.95 });
  const legHorizMat = new THREE.LineDashedMaterial({ color: 0x74c0fc, dashSize: 0.14, gapSize: 0.08, depthTest: false, transparent: true, opacity: 0.85 });
  const legVertMat = new THREE.LineDashedMaterial({ color: 0xffd43b, dashSize: 0.14, gapSize: 0.08, depthTest: false, transparent: true, opacity: 0.9 });
  const pinGeo = new THREE.SphereGeometry(0.052, 12, 12);

  // Live preview objects
  const previewGroup = new THREE.Group();
  previewGroup.userData.isMeasureHelper = true;
  const hoverDot = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 12), pinMatActive);
  hoverDot.renderOrder = 22;
  hoverDot.visible = false;
  hoverDot.userData.isMeasureHelper = true;
  previewGroup.add(hoverDot);

  const pendingPin = new THREE.Mesh(pinGeo, pinMatActive);
  pendingPin.renderOrder = 23;
  pendingPin.visible = false;
  pendingPin.userData.isMeasureHelper = true;
  previewGroup.add(pendingPin);

  const previewLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    lineMatPreview
  );
  previewLine.renderOrder = 21;
  previewLine.visible = false;
  previewLine.userData.isMeasureHelper = true;
  previewGroup.add(previewLine);

  const previewHoriz = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    legHorizMat
  );
  previewHoriz.renderOrder = 20;
  previewHoriz.visible = false;
  previewGroup.add(previewHoriz);

  const previewVert = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    legVertMat
  );
  previewVert.renderOrder = 20;
  previewVert.visible = false;
  previewGroup.add(previewVert);

  const previewLabel = document.createElement('div');
  previewLabel.className = 'measure-label preview hidden';
  labelsLayer.appendChild(previewLabel);

  group.add(previewGroup);

  const state = {
    active: false,
    unit: 'm', // 'm' | 'ftin' | 'cm'
    pendingA: null,
    hoverPt: null,
    snapMode: null, // null | 'V' | 'X' | 'Z'
    snapOverride: null, // null (Free) | 'V' | 'X' | 'Z' (touch replacement for Shift!)
    touchAimMode: false, // when true on mobile, 1-finger drag slides crosshair -42px above thumb
    nextId: 1,
    measurements: [], // { id, a, b, dist3D, horizDist, vertDist, mid, obj, labelEl }
  };

  function collectMeasurableMeshes() {
    const out = [];
    const roots = getTargets();
    for (const root of roots) {
      if (!root) continue;
      root.traverse((o) => {
        if (isMeasurableMesh(o)) out.push(o);
      });
    }
    return out;
  }

  function applyAxisSnap(a, rawB, shiftKey) {
    if (!a) return { point: rawB.clone(), snap: null };
    if (state.snapOverride === 'V') return { point: new THREE.Vector3(a.x, rawB.y, a.z), snap: 'V' };
    if (state.snapOverride === 'X') return { point: new THREE.Vector3(rawB.x, a.y, a.z), snap: 'X' };
    if (state.snapOverride === 'Z') return { point: new THREE.Vector3(a.x, a.y, rawB.z), snap: 'Z' };
    if (!shiftKey) return { point: rawB.clone(), snap: null };
    const dx = Math.abs(rawB.x - a.x);
    const dy = Math.abs(rawB.y - a.y);
    const dz = Math.abs(rawB.z - a.z);
    if (dy >= dx && dy >= dz) {
      return { point: new THREE.Vector3(a.x, rawB.y, a.z), snap: 'V' };
    }
    if (dx >= dz) {
      return { point: new THREE.Vector3(rawB.x, a.y, a.z), snap: 'X' };
    }
    return { point: new THREE.Vector3(a.x, a.y, rawB.z), snap: 'Z' };
  }

  function raycastSurface(clientX, clientY, isPointerLocked) {
    if (isPointerLocked) {
      ndc.set(0, 0);
    } else {
      const rect = domElement.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    }
    raycaster.setFromCamera(ndc, camera);
    const targets = collectMeasurableMeshes();
    const hits = raycaster.intersectObjects(targets, false);
    if (!hits.length) return null;
    return hits[0].point.clone();
  }

  function setLinePts(line, p0, p1, computeDash = false) {
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints([p0, p1]);
    if (computeDash) line.computeLineDistances();
  }

  function formatLabelHTML(dist3D, horizDist, vertDist, prefix = '', snap = null) {
    const isDiag = horizDist > 0.08 && vertDist > 0.08;
    const snapBadge = snap ? ` <span class="msnap">${snap}</span>` : '';
    const main = `${prefix}${formatLength(dist3D, state.unit)}${snapBadge}`;
    if (!isDiag) return `<strong>${main}</strong>`;
    return `<strong>${main}</strong><small>L ${formatLength(horizDist, state.unit)} · H ${formatLength(vertDist, state.unit)}</small>`;
  }

  function refreshAllLabels() {
    for (const m of state.measurements) {
      m.labelEl.innerHTML = formatLabelHTML(m.dist3D, m.horizDist, m.vertDist, `#${m.id} `);
    }
  }

  function buildSegmentVisual(id, a, b) {
    const dist3D = a.distanceTo(b);
    const horizDist = Math.hypot(b.x - a.x, b.z - a.z);
    const vertDist = Math.abs(b.y - a.y);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);

    const seg = new THREE.Group();
    seg.userData.isMeasureHelper = true;

    const pA = new THREE.Mesh(pinGeo, pinMatDone);
    pA.position.copy(a);
    pA.renderOrder = 22;
    pA.userData.isMeasureHelper = true;
    seg.add(pA);

    const pB = new THREE.Mesh(pinGeo, pinMatDone);
    pB.position.copy(b);
    pB.renderOrder = 22;
    pB.userData.isMeasureHelper = true;
    seg.add(pB);

    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), lineMatDone);
    line.renderOrder = 21;
    line.userData.isMeasureHelper = true;
    seg.add(line);

    if (horizDist > 0.08 && vertDist > 0.08) {
      const corner = new THREE.Vector3(b.x, a.y, b.z);
      const hLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, corner]), legHorizMat);
      hLine.computeLineDistances();
      hLine.renderOrder = 20;
      seg.add(hLine);
      const vLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([corner, b]), legVertMat);
      vLine.computeLineDistances();
      vLine.renderOrder = 20;
      seg.add(vLine);
    }

    const labelEl = document.createElement('div');
    labelEl.className = 'measure-label';
    labelEl.innerHTML = formatLabelHTML(dist3D, horizDist, vertDist, `#${id} `);
    labelsLayer.appendChild(labelEl);

    group.add(seg);
    return { id, a: a.clone(), b: b.clone(), dist3D, horizDist, vertDist, mid, obj: seg, labelEl };
  }

  function addMeasurement(a, b) {
    const id = state.nextId++;
    const entry = buildSegmentVisual(id, a, b);
    state.measurements.push(entry);
    onChange?.();
    return entry;
  }

  function hidePreview() {
    hoverDot.visible = false;
    previewLine.visible = false;
    previewHoriz.visible = false;
    previewVert.visible = false;
    previewLabel.classList.add('hidden');
  }

  function updatePreview(clientX, clientY, isPointerLocked, shiftKey = false) {
    if (!state.active) {
      hidePreview();
      pendingPin.visible = false;
      return;
    }
    const rawPt = raycastSurface(clientX, clientY, isPointerLocked);
    if (!rawPt) {
      hoverDot.visible = false;
      previewLine.visible = false;
      previewHoriz.visible = false;
      previewVert.visible = false;
      previewLabel.classList.add('hidden');
      return;
    }

    const { point, snap } = state.pendingA ? applyAxisSnap(state.pendingA, rawPt, shiftKey) : { point: rawPt, snap: null };
    state.hoverPt = point;
    state.snapMode = snap;

    hoverDot.position.copy(point);
    hoverDot.visible = true;

    if (state.pendingA) {
      pendingPin.position.copy(state.pendingA);
      pendingPin.visible = true;
      setLinePts(previewLine, state.pendingA, point);
      previewLine.visible = true;

      const d3 = state.pendingA.distanceTo(point);
      const dh = Math.hypot(point.x - state.pendingA.x, point.z - state.pendingA.z);
      const dv = Math.abs(point.y - state.pendingA.y);
      if (dh > 0.08 && dv > 0.08) {
        const corner = new THREE.Vector3(point.x, state.pendingA.y, point.z);
        setLinePts(previewHoriz, state.pendingA, corner, true);
        setLinePts(previewVert, corner, point, true);
        previewHoriz.visible = true;
        previewVert.visible = true;
      } else {
        previewHoriz.visible = false;
        previewVert.visible = false;
      }
      previewLabel.innerHTML = formatLabelHTML(d3, dh, dv, '', snap);
      previewLabel.classList.remove('hidden');
    } else {
      pendingPin.visible = false;
      previewLine.visible = false;
      previewHoriz.visible = false;
      previewVert.visible = false;
      previewLabel.classList.add('hidden');
    }
  }

  function handleClick(clientX, clientY, isPointerLocked, shiftKey = false) {
    if (!state.active) return false;
    const rawPt = raycastSurface(clientX, clientY, isPointerLocked);
    if (!rawPt) return false;

    if (!state.pendingA) {
      state.pendingA = rawPt;
      pendingPin.position.copy(rawPt);
      pendingPin.visible = true;
      onChange?.();
      return true;
    }

    const { point } = applyAxisSnap(state.pendingA, rawPt, shiftKey);
    if (point.distanceTo(state.pendingA) < 0.02) return true;
    addMeasurement(state.pendingA, point);
    state.pendingA = null;
    pendingPin.visible = false;
    previewLine.visible = false;
    previewHoriz.visible = false;
    previewVert.visible = false;
    previewLabel.classList.add('hidden');
    return true;
  }

  function cancelPending() {
    state.pendingA = null;
    pendingPin.visible = false;
    previewLine.visible = false;
    previewHoriz.visible = false;
    previewVert.visible = false;
    previewLabel.classList.add('hidden');
    onChange?.();
  }

  function setSnapOverride(mode) {
    state.snapOverride = ['V', 'X', 'Z'].includes(mode) ? mode : null;
    if (state.pendingA && state.hoverPt) {
      const { point, snap } = applyAxisSnap(state.pendingA, state.hoverPt, false);
      state.snapMode = snap;
      setLinePts(previewLine, state.pendingA, point);
    }
    onChange?.();
  }

  function setTouchAimMode(on) {
    state.touchAimMode = !!on;
    onChange?.();
  }

  function setActive(on) {
    state.active = !!on;
    document.body.classList.toggle('measure-mode', state.active);
    if (!state.active) {
      state.pendingA = null;
      state.touchAimMode = false;
      pendingPin.visible = false;
      hidePreview();
    }
    onChange?.();
  }

  function setUnit(u) {
    if (!['m', 'ftin', 'cm'].includes(u)) return;
    state.unit = u;
    refreshAllLabels();
    onChange?.();
  }

  function removeById(id) {
    const idx = state.measurements.findIndex((m) => m.id === id);
    if (idx === -1) return;
    const [m] = state.measurements.splice(idx, 1);
    group.remove(m.obj);
    m.obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    m.labelEl.remove();
    onChange?.();
  }

  function undoLast() {
    if (state.pendingA) {
      cancelPending();
      return;
    }
    if (state.measurements.length > 0) {
      removeById(state.measurements[state.measurements.length - 1].id);
    }
  }

  function clearAll() {
    cancelPending();
    while (state.measurements.length > 0) {
      const m = state.measurements.pop();
      group.remove(m.obj);
      m.obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      m.labelEl.remove();
    }
    state.nextId = 1;
    onChange?.();
  }

  function updateLabels(cam, width, height) {
    const project = (pt, el) => {
      tmpProj.copy(pt).project(cam);
      const inFront = tmpProj.z > -1 && tmpProj.z < 1;
      if (!inFront) {
        el.style.opacity = '0';
        return;
      }
      el.style.opacity = '1';
      el.style.left = `${(tmpProj.x * 0.5 + 0.5) * width}px`;
      el.style.top = `${(-tmpProj.y * 0.5 + 0.5) * height}px`;
    };
    for (const m of state.measurements) {
      project(m.mid, m.labelEl);
    }
    if (state.active && state.pendingA && state.hoverPt && !previewLabel.classList.contains('hidden')) {
      const mid = new THREE.Vector3().addVectors(state.pendingA, state.hoverPt).multiplyScalar(0.5);
      project(mid, previewLabel);
    }
  }

  function exportText() {
    return state.measurements
      .map((m) => {
        const d = formatLength(m.dist3D, state.unit);
        const h = formatLength(m.horizDist, state.unit);
        const v = formatLength(m.vertDist, state.unit);
        return `#${m.id}: Total ${d} (Length ${h}, Height ${v}) | A(${m.a.x.toFixed(2)}, ${m.a.y.toFixed(2)}, ${(-m.a.z).toFixed(2)}) -> B(${m.b.x.toFixed(2)}, ${m.b.y.toFixed(2)}, ${(-m.b.z).toFixed(2)})`;
      })
      .join('\n');
  }

  return {
    state,
    setActive,
    toggleActive: () => setActive(!state.active),
    setUnit,
    setSnapOverride,
    setTouchAimMode,
    cancelPending,
    undoLast,
    clearAll,
    removeById,
    addMeasurement,
    updatePreview,
    handleClick,
    updateLabels,
    exportText,
    formatLength: (m) => formatLength(m, state.unit),
  };
}
