import { ROOMS } from './floorplan.js';
import { sunToWorldDir, compassLabel, facadeAzimuth } from './solar.js';

// Interactive 2D plan minimap (bottom-left) + rotating True North compass (top-right)
const PLAN_BOUNDS = { x1: -0.6, x2: 14.7, y1: -1.35, y2: 10.65 };

export function createMinimap(canvas, onPickRoom) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const pad = 10;
  const scale = Math.min((w - pad * 2) / (PLAN_BOUNDS.x2 - PLAN_BOUNDS.x1), (h - pad * 2) / (PLAN_BOUNDS.y2 - PLAN_BOUNDS.y1));
  const offX = (w - (PLAN_BOUNDS.x2 - PLAN_BOUNDS.x1) * scale) / 2;
  const offY = (h - (PLAN_BOUNDS.y2 - PLAN_BOUNDS.y1) * scale) / 2;

  const toCanvas = (px, py) => [
    offX + (px - PLAN_BOUNDS.x1) * scale,
    h - (offY + (py - PLAN_BOUNDS.y1) * scale),
  ];

  const fromCanvas = (cx, cy) => [
    PLAN_BOUNDS.x1 + (cx - offX) / scale,
    PLAN_BOUNDS.y1 + (h - cy - offY) / scale,
  ];

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (w / rect.width);
    const cy = (e.clientY - rect.top) * (h / rect.height);
    const [px, py] = fromCanvas(cx, cy);
    for (const r of ROOMS) {
      if (r.hideLabel) continue;
      if (px >= r.x1 && px <= r.x2 && py >= r.y1 && py <= r.y2) {
        onPickRoom(r.id);
        return;
      }
    }
  });

  function render({ camPos, camLookDir, sunPos, northPlanDeg }) {
    ctx.clearRect(0, 0, w, h);

    // Subtle rooms
    for (const r of ROOMS) {
      if (r.hideLabel && r.id !== 'toi2_duct') continue;
      const [x1, y1] = toCanvas(r.x1, r.y2);
      const [x2, y2] = toCanvas(r.x2, r.y1);
      ctx.fillStyle =
        r.id === 'ots' ? 'rgba(95, 176, 255, 0.22)' :
        r.exterior ? 'rgba(205, 165, 115, 0.28)' :
        r.floor === 'bath' ? 'rgba(130, 155, 175, 0.22)' :
        r.floor === 'wood' ? 'rgba(182, 148, 108, 0.22)' :
        'rgba(235, 228, 214, 0.16)';
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

      // Tiny room short label
      if (!r.hideLabel && (x2 - x1) > 22 && (y2 - y1) > 16) {
        ctx.fillStyle = 'rgba(245,247,250,0.85)';
        ctx.font = '600 8px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const short = r.name.replace(' (Ensuite)', '').replace(' (Common)', '').replace(' Court', '').replace('Bedroom-', 'B').replace('Living / Dining', 'Living');
        ctx.fillText(short, (x1 + x2) / 2, (y1 + y2) / 2);
      }
    }

    // Live sun ray direction arrow entering the unit
    if (sunPos && sunPos.altitude > 0) {
      const sd = sunToWorldDir(sunPos.altitude, sunPos.azimuth, northPlanDeg);
      // In canvas coords: +X right = +sd.x, +Y down = +sd.z (since world +Z = plan DOWN = canvas DOWN!)
      const len = Math.hypot(sd.x, sd.z) || 1;
      const ux = sd.x / len;
      const uy = sd.z / len;
      const cx = w / 2, cy = h / 2;
      const sx = cx + ux * 74;
      const sy = cy + uy * 74;
      const ex = cx + ux * 42;
      const ey = cy + uy * 42;

      ctx.save();
      ctx.strokeStyle = '#ffcb47';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Arrowhead pointing INTO apartment
      const ang = Math.atan2(ey - sy, ex - sx);
      ctx.fillStyle = '#ffcb47';
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - 0.45) * 7, ey - Math.sin(ang - 0.45) * 7);
      ctx.lineTo(ex - Math.cos(ang + 0.45) * 7, ey - Math.sin(ang + 0.45) * 7);
      ctx.closePath();
      ctx.fill();

      // Sun dot outside
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Camera position + view cone
    const [kx, ky] = toCanvas(camPos.x, -camPos.z);
    if (kx >= -10 && kx <= w + 10 && ky >= -10 && ky <= h + 10) {
      const heading = Math.atan2(camLookDir.z, camLookDir.x);
      ctx.save();
      ctx.fillStyle = 'rgba(95, 176, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.arc(kx, ky, 18, heading - 0.48, heading + 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5fb0ff';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(kx, ky, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Mini N arrow in top-left corner of minimap
    const nRad = (northPlanDeg - 90) * Math.PI / 180; // canvas: 0=right, -90=up
    const nx = 18, ny = 18, nr = 9;
    ctx.save();
    ctx.translate(nx, ny);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.rotate(nRad);
    ctx.fillStyle = '#ff6b57';
    ctx.beginPath(); ctx.moveTo(nr, 0); ctx.lineTo(-4, -3.5); ctx.lineTo(-4, 3.5); ctx.closePath(); ctx.fill();
    ctx.restore();

    const facAz = facadeAzimuth(northPlanDeg);
    const floorEl = document.getElementById('minimap-floor');
    if (floorEl) floorEl.textContent = `Façade ${Math.round(facAz)}° ${compassLabel(facAz)}`;
  }

  return { render };
}

export function createCompass(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const cx = w / 2, cy = h / 2, R = 44;

  function render({ camForwardXZ, northPlanDeg, sunPos }) {
    ctx.clearRect(0, 0, w, h);

    // Subtle outer dial
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(10, 14, 22, 0.55)';
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, R + 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Rotate dial so compass North stays aligned relative to camera's view!
    // Camera forward azimuth in plan space (CW from Plan UP -Z)
    const camPlanDeg = (Math.atan2(camForwardXZ.x, -camForwardXZ.z) * 180 / Math.PI + 360) % 360;
    const northRelRad = ((northPlanDeg - camPlanDeg) * Math.PI) / 180;

    ctx.save();
    ctx.rotate(northRelRad);
    // Cardinal ticks
    const labels = [['N', 0, '#ff6557'], ['E', 90, '#f5c76b'], ['S', 180, '#aab3c2'], ['W', 270, '#aab3c2']];
    for (const [txt, deg, col] of labels) {
      const a = (deg - 90) * Math.PI / 180;
      const tx = Math.cos(a) * (R - 5);
      const ty = Math.sin(a) * (R - 5);
      ctx.fillStyle = col;
      ctx.font = txt === 'N' ? '800 12px "Segoe UI", sans-serif' : '700 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, tx, ty);
    }

    // North needle
    ctx.fillStyle = '#ff6557';
    ctx.beginPath(); ctx.moveTo(0, -R + 16); ctx.lineTo(-5, 0); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.moveTo(0, R - 16); ctx.lineTo(-5, 0); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill();

    // Sun indicator dot on compass rim
    if (sunPos && sunPos.altitude > -2) {
      const sAng = (sunPos.azimuth - 90) * Math.PI / 180;
      ctx.fillStyle = sunPos.altitude > 0 ? '#ffd34e' : '#64748b';
      ctx.beginPath();
      ctx.arc(Math.cos(sAng) * (R + 2), Math.sin(sAng) * (R + 2), 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // Center cap
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  return { render };
}
