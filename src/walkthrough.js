import * as THREE from 'three';
import { getWallColliders, FT_TO_M } from './floorplan.js';

/**
 * First-Person Game Walkthrough Controller
 * - Single-click canvas engages true FPS Pointer Lock (mouse movement directly aims camera!)
 * - Drag-to-look fallback if pointer lock is unlocked/unavailable
 * - Smooth acceleration / damping, WASD / Arrows, Shift sprint, C crouch toggle
 * - E key toggles nearest interactive door!
 * - Circle-vs-AABB wall collision + smooth sliding along walls
 * - Person Height slider (4'6"–6'6" / 137–198 cm, eye height = personHeight - 0.11 m)
 */

const PLAYER_RADIUS = 0.25;
const EYE_OFFSET_FROM_TOP = 0.11;
const CROUCH_EYE_M = 0.96;

export function createFPSController(camera, domElement, getCeilingM, onInteractDoor) {
  const colliders = getWallColliders();
  const keys = new Set();
  const virtualInput = { fwd: false, back: false, left: false, right: false, sprint: false };
  const vel = new THREE.Vector3();
  const state = {
    active: false,
    locked: false,
    yaw: 0,
    pitch: 0,
    personHeightCm: 170,
    crouching: false,
    currentEyeM: 1.59,
    headBobEnabled: true,
    bobPhase: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    gyroEnabled: false,
    gyroSupported: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
    gyroAlphaOffset: null,
    gyroRawAlpha: 0,
    gyroTargetQuat: new THREE.Quaternion(),
    gyroHasSample: false,
  };

  // W3C DeviceOrientation (alpha, beta, gamma) -> Three.js camera quaternion
  const zee = new THREE.Vector3(0, 0, 1);
  const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90° around X (device upright)
  const q0 = new THREE.Quaternion();
  const eulerGyro = new THREE.Euler();

  function onDeviceOrientation(e) {
    if (!state.active || !state.gyroEnabled) return;
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    state.gyroHasSample = true;
    state.gyroRawAlpha = e.alpha;
    if (state.gyroAlphaOffset === null) {
      // Align initial phone heading with the camera's current horizontal yaw
      state.gyroAlphaOffset = THREE.MathUtils.degToRad(e.alpha) - state.yaw;
    }
    const alpha = THREE.MathUtils.degToRad(e.alpha) - state.gyroAlphaOffset;
    const beta = THREE.MathUtils.degToRad(e.beta);
    const gamma = THREE.MathUtils.degToRad(e.gamma);
    const orient = THREE.MathUtils.degToRad(window.screen?.orientation?.angle || window.orientation || 0);
    eulerGyro.set(beta, alpha, -gamma, 'YXZ');
    state.gyroTargetQuat.setFromEuler(eulerGyro);
    state.gyroTargetQuat.multiply(q1);
    state.gyroTargetQuat.multiply(q0.setFromAxisAngle(zee, -orient));
  }

  async function enableGyro() {
    if (!('DeviceOrientationEvent' in window)) {
      return { ok: false, reason: 'Gyroscope not supported on this device/browser.' };
    }
    try {
      if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
        const res = await window.DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          return { ok: false, reason: 'Motion & Orientation permission denied.' };
        }
      }
      state.gyroEnabled = true;
      state.gyroAlphaOffset = null;
      state.gyroHasSample = false;
      window.addEventListener('deviceorientation', onDeviceOrientation, true);
      return { ok: true };
    } catch {
      return { ok: false, reason: 'Unable to enable gyroscope (requires HTTPS on mobile).' };
    }
  }

  function disableGyro() {
    state.gyroEnabled = false;
    window.removeEventListener('deviceorientation', onDeviceOrientation, true);
    syncFromCamera();
  }

  function recenterGyro() {
    if (!state.gyroEnabled) return;
    state.gyroAlphaOffset = THREE.MathUtils.degToRad(state.gyroRawAlpha) - state.yaw;
  }

  function targetEyeHeight() {
    const maxEye = Math.max(1.05, getCeilingM() - 0.22);
    const standEye = Math.max(1.0, state.personHeightCm / 100 - EYE_OFFSET_FROM_TOP);
    return Math.min(maxEye, state.crouching ? Math.min(CROUCH_EYE_M, standEye) : standEye);
  }

  function applyRotation() {
    camera.quaternion.setFromEuler(new THREE.Euler(state.pitch, state.yaw, 0, 'YXZ'));
  }

  function syncFromCamera() {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    state.yaw = Math.atan2(-dir.x, -dir.z);
    state.pitch = Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));
    vel.set(0, 0, 0);
  }

  function collidesAt(nx, nz) {
    for (const b of colliders) {
      const cx = Math.max(b.minX, Math.min(nx, b.maxX));
      const cz = Math.max(b.minZ, Math.min(nz, b.maxZ));
      const dx = nx - cx;
      const dz = nz - cz;
      if (dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS) return true;
    }
    return false;
  }

  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === domElement;
    document.body.classList.toggle('fps-locked', state.active && state.locked);
  });

  // Single-click canvas inside Walkthrough mode engages true FPS mouse-look (unless measuring!)
  domElement.addEventListener('mousedown', (e) => {
    if (!state.active || e.button !== 0) return;
    if (document.body.classList.contains('measure-mode')) return;
    if (!state.locked) {
      try {
        domElement.requestPointerLock?.();
      } catch (_) {}
    }
    state.dragging = true;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
  });

  window.addEventListener('mouseup', () => { state.dragging = false; });

  window.addEventListener('mousemove', (e) => {
    if (!state.active) return;
    let dx = 0, dy = 0;
    if (document.pointerLockElement === domElement) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (state.dragging) {
      dx = e.clientX - state.lastX;
      dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
    } else {
      return;
    }
    state.yaw -= dx * 0.0023;
    state.pitch = Math.max(-1.42, Math.min(1.42, state.pitch - dy * 0.0021));
    applyRotation();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    keys.add(e.code);
    if (!state.active) return;
    if (e.code === 'KeyC') state.crouching = !state.crouching;
    if (e.code === 'KeyE' && onInteractDoor) onInteractDoor();
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  // Single-finger touch-drag look for mobile & iPad Walkthrough mode!
  let lookTouchId = null;
  let lastTouchX = 0;
  let lastTouchY = 0;
  domElement.addEventListener('touchstart', (e) => {
    if (!state.active) return;
    // When Measure Aim Mode is active, reserve single-finger drag for the thumb-offset crosshair!
    if (document.body.classList.contains('measure-mode') && document.getElementById('mbar-aim')?.classList.contains('active')) return;
    if (e.touches.length === 1 && lookTouchId === null) {
      const t = e.touches[0];
      lookTouchId = t.identifier;
      lastTouchX = t.clientX;
      lastTouchY = t.clientY;
    }
  }, { passive: true });
  domElement.addEventListener('touchmove', (e) => {
    if (!state.active || lookTouchId === null) return;
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lastTouchX;
        const dy = t.clientY - lastTouchY;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;
        state.yaw -= dx * 0.0052;
        state.pitch = Math.max(-1.42, Math.min(1.42, state.pitch - dy * 0.0046));
        applyRotation();
        e.preventDefault();
        break;
      }
    }
  }, { passive: false });
  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) lookTouchId = null;
    }
  };
  domElement.addEventListener('touchend', endTouch, { passive: true });
  domElement.addEventListener('touchcancel', endTouch, { passive: true });

  function update(dt) {
    if (!state.active) return;
    const isSprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || virtualInput.sprint;
    const maxSpeed = state.crouching ? 1.55 : (isSprint ? 4.4 : 2.55);

    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, state.yaw, 0));
    const right = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, state.yaw, 0));
    const wish = new THREE.Vector3();
    if (keys.has('KeyW') || keys.has('ArrowUp') || virtualInput.fwd) wish.add(fwd);
    if (keys.has('KeyS') || keys.has('ArrowDown') || virtualInput.back) wish.sub(fwd);
    if (keys.has('KeyD') || keys.has('ArrowRight') || virtualInput.right) wish.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft') || virtualInput.left) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(maxSpeed);

    const accel = wish.lengthSq() > 0 ? 12.0 : 10.0;
    const blend = 1 - Math.exp(-accel * dt);
    vel.x = THREE.MathUtils.lerp(vel.x, wish.x, blend);
    vel.z = THREE.MathUtils.lerp(vel.z, wish.z, blend);

    const nextX = THREE.MathUtils.clamp(camera.position.x + vel.x * dt, -0.5, 14.3);
    if (!collidesAt(nextX, camera.position.z)) camera.position.x = nextX;
    else vel.x = 0;

    const nextZ = THREE.MathUtils.clamp(camera.position.z + vel.z * dt, -10.5, 1.3);
    if (!collidesAt(camera.position.x, nextZ)) camera.position.z = nextZ;
    else vel.z = 0;

    const tEye = targetEyeHeight();
    state.currentEyeM = THREE.MathUtils.lerp(state.currentEyeM, tEye, 1 - Math.exp(-10 * dt));
    const horizSpeed = Math.hypot(vel.x, vel.z);
    let bob = 0;
    if (state.headBobEnabled && horizSpeed > 0.25) {
      state.bobPhase += dt * (isSprint ? 11.5 : 8.2);
      bob = Math.sin(state.bobPhase) * Math.min(0.028, horizSpeed * 0.0085);
    }
    camera.position.y = state.currentEyeM + bob;

    // Apply smooth low-pass gyroscope quaternion in AR mobile Walkthrough mode!
    if (state.gyroEnabled && state.gyroHasSample) {
      camera.quaternion.slerp(state.gyroTargetQuat, 1 - Math.exp(-14 * dt));
      const d = new THREE.Vector3();
      camera.getWorldDirection(d);
      state.yaw = Math.atan2(-d.x, -d.z);
      state.pitch = Math.asin(Math.max(-0.98, Math.min(0.98, d.y)));
    }
  }

  return {
    state,
    setActive(on) {
      state.active = on;
      vel.set(0, 0, 0);
      if (!on) {
        if (state.gyroEnabled) disableGyro();
        if (document.pointerLockElement === domElement) {
          document.exitPointerLock?.();
        }
      }
      if (on) {
        state.currentEyeM = targetEyeHeight();
        camera.position.y = state.currentEyeM;
      }
    },
    setPersonHeightCm(cm) {
      state.personHeightCm = THREE.MathUtils.clamp(Number(cm) || 170, 137, 198);
      state.currentEyeM = targetEyeHeight();
      if (state.active) camera.position.y = state.currentEyeM;
    },
    formatHeight() {
      const totalIn = Math.round(state.personHeightCm / 2.54);
      const ft = Math.floor(totalIn / 12);
      const inch = totalIn % 12;
      return { ftIn: `${ft}'${inch}"`, cm: `${Math.round(state.personHeightCm)} cm`, eyeM: targetEyeHeight().toFixed(2) };
    },
    syncFromCamera,
    update,
    setVirtualInput(dir, active) {
      if (dir in virtualInput) virtualInput[dir] = !!active;
    },
    turnYaw(deltaRad) {
      state.yaw += deltaRad;
      applyRotation();
    },
    toggleCrouch() {
      state.crouching = !state.crouching;
      return state.crouching;
    },
    resetVirtualInputs() {
      virtualInput.fwd = virtualInput.back = virtualInput.left = virtualInput.right = virtualInput.sprint = false;
    },
    enableGyro,
    disableGyro,
    recenterGyro,
    isMoving() {
      return vel.lengthSq() > 0.015 || virtualInput.fwd || virtualInput.back || virtualInput.left || virtualInput.right;
    },
  };
}

export function feetToMeters(ft) {
  return ft * FT_TO_M;
}
