// High-accuracy astronomical solar calculator (NOAA / Spencer equations)
// Default location: Bengaluru, India (IST = UTC+5:30)

export const DEFAULT_LOCATION = {
  name: 'Bengaluru, India',
  lat: 12.97,
  lon: 77.59,
  tzOffsetHours: 5.5, // IST (82.5° E meridian)
  // Verified from BOTH floor plan North Arrow (120.0° CW from Plan UP)
  // and site plan (~32° CW from portrait UP + 90° rotation = 120°).
  northPlanDeg: 120.0,
};

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function dayOfYearToDate(doy, year = 2026) {
  const d = new Date(Date.UTC(year, 0, 1));
  d.setUTCDate(doy);
  return d;
}

export function dateToDayOfYear(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const start = new Date(Date.UTC(y, 0, 1));
  return Math.max(1, Math.min(365, Math.floor((dt - start) / 86400000) + 1));
}

export function formatShortDate(doy, year = 2026) {
  const dt = dayOfYearToDate(doy, year);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatISO(doy, year = 2026) {
  return dayOfYearToDate(doy, year).toISOString().slice(0, 10);
}

export function formatClock(hoursFloat) {
  let mins = Math.round(hoursFloat * 60);
  mins = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function compassLabel(azDeg) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round((((azDeg % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

// Compute solar declination (rad) & Equation of Time (minutes) for fractional day of year
function solarEphemeris(doy, hourIST = 12) {
  const gamma = (2 * Math.PI / 365) * (doy - 1 + (hourIST - 12) / 24);
  const eqtime = 229.18 * (
    0.000075 +
    0.001868 * Math.cos(gamma) -
    0.032077 * Math.sin(gamma) -
    0.014615 * Math.cos(2 * gamma) -
    0.040849 * Math.sin(2 * gamma)
  );
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  return { eqtime, decl };
}

/**
 * Returns solar altitude (deg), azimuth (deg CW from true North: 0=N,90=E,180=S,270=W),
 * and declination for given day-of-year, local clock hour (IST), and lat/lon.
 */
export function getSunPosition(doy, hourLocal, lat = DEFAULT_LOCATION.lat, lon = DEFAULT_LOCATION.lon, tzHours = DEFAULT_LOCATION.tzOffsetHours) {
  const { eqtime, decl } = solarEphemeris(doy, hourLocal);
  const timeOffset = eqtime + 4 * lon - 60 * tzHours; // minutes
  const trueSolarTime = hourLocal * 60 + timeOffset;
  const hourAngleDeg = trueSolarTime / 4 - 180;
  const ha = hourAngleDeg * DEG2RAD;
  const latR = lat * DEG2RAD;

  const sinAlt = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
  const clampedSin = Math.max(-1, Math.min(1, sinAlt));
  const altR = Math.asin(clampedSin);
  const cosAlt = Math.cos(altR);

  let azDeg = 180;
  if (Math.abs(cosAlt) > 1e-6) {
    const cosAz = (Math.sin(decl) - Math.sin(latR) * clampedSin) / (Math.cos(latR) * cosAlt);
    const baseAz = Math.acos(Math.max(-1, Math.min(1, cosAz))) * RAD2DEG;
    azDeg = Math.sin(ha) > 0 ? 360 - baseAz : baseAz;
  }

  return {
    altitude: altR * RAD2DEG,
    azimuth: ((azDeg % 360) + 360) % 360,
    declination: decl * RAD2DEG,
  };
}

/** Sunrise, solar noon, and sunset in local clock hours (IST) */
export function getSunTimes(doy, lat = DEFAULT_LOCATION.lat, lon = DEFAULT_LOCATION.lon, tzHours = DEFAULT_LOCATION.tzOffsetHours) {
  const { eqtime, decl } = solarEphemeris(doy, 12);
  const latR = lat * DEG2RAD;
  const zenithR = 90.833 * DEG2RAD; // atmospheric refraction
  const cosH = (Math.cos(zenithR) / (Math.cos(latR) * Math.cos(decl))) - Math.tan(latR) * Math.tan(decl);
  const timeOffset = eqtime + 4 * lon - 60 * tzHours;
  const noon = (720 - timeOffset) / 60;
  if (cosH >= 1) return { sunrise: null, noon, sunset: null };
  if (cosH <= -1) return { sunrise: 0, noon, sunset: 24 };
  const haDeg = Math.acos(cosH) * RAD2DEG;
  return {
    sunrise: (720 - 4 * haDeg - timeOffset) / 60,
    noon,
    sunset: (720 + 4 * haDeg - timeOffset) / 60,
  };
}

/**
 * Convert true compass azimuth (0=N, 90=E, 180=S, 270=W) and altitude (deg)
 * into a unit vector in Three.js world space:
 *   Plan UP    = -Z (0° on sheet)
 *   Plan RIGHT = +X (90° on sheet)
 *   Plan DOWN  = +Z (180° on sheet -> Sitout / Bed-1 / Bed-2 / Bed-3 main façade!)
 *   Plan LEFT  = -X (270° on sheet -> Adjacent Wing side)
 *
 * Since True North on the sheet points `northPlanDeg` CW from Plan UP:
 *   theta_plan = azimuth + northPlanDeg
 *   x =  sin(theta_plan) * cos(alt)
 *   y =  sin(alt)
 *   z = -cos(theta_plan) * cos(alt)
 */
export function sunToWorldDir(altitudeDeg, azimuthDeg, northPlanDeg = DEFAULT_LOCATION.northPlanDeg) {
  const altR = altitudeDeg * DEG2RAD;
  const planR = (azimuthDeg + northPlanDeg) * DEG2RAD;
  const cAlt = Math.cos(altR);
  return {
    x: Math.sin(planR) * cAlt,
    y: Math.sin(altR),
    z: -Math.cos(planR) * cAlt,
  };
}

/** Compass bearing of Plan DOWN (+Z, main façade outward normal) */
export function facadeAzimuth(northPlanDeg = DEFAULT_LOCATION.northPlanDeg) {
  return ((180 - northPlanDeg) % 360 + 360) % 360;
}

/**
 * Analytical estimate of when direct sun rays strike each room's window opening
 * accounting for:
 *   - opening normal bearing & wall azimuth
 *   - upper floor slab overhang depth
 *   - neighboring wing side obstructions (Adjacent Wing SSE & Adjacent Unit NNW)
 *   - recessed pocket walls around Bedroom-3 SD
 */
export function computeRoomSunlightWindows(doy, lat, lon, northPlanDeg, ceilingHeightM, floorLevel = 10) {
  const facadeAz = facadeAzimuth(northPlanDeg); // ~60° ENE
  const slabH = ceilingHeightM; // underside of balcony slab above
  const floorH = ceilingHeightM + 0.15;
  const overheadH = Math.max(0.5, (16 - floorLevel) * floorH);
  const openings = [
    {
      id: 'living',
      label: 'Living / Sitout',
      normalAz: facadeAz,
      overhangDepth: 1.825,
      dropFromCeiling: 0.25,
      minAzOffset: -64,
      maxAzOffset: 66,
      sillRatio: 0.0,
      windowTop: Math.min(2.15, slabH - 0.15),
    },
    {
      id: 'bed1',
      label: 'Bedroom-1 (BW2)',
      normalAz: facadeAz,
      overhangDepth: 0.72,
      dropFromCeiling: 0.2,
      minAzOffset: -74,
      maxAzOffset: 82,
      sillRatio: 0.15,
      windowTop: Math.min(2.15, slabH - 0.15),
    },
    {
      id: 'bed2',
      label: 'Bedroom-2 (BW2)',
      normalAz: facadeAz,
      overhangDepth: 0.72,
      dropFromCeiling: 0.2,
      minAzOffset: -82,
      maxAzOffset: 82,
      sillRatio: 0.15,
      windowTop: Math.min(2.15, slabH - 0.15),
    },
    {
      id: 'bed3',
      label: 'Bedroom-3 (BW2)',
      normalAz: facadeAz,
      overhangDepth: 0.72, // matches BW2 bay window of Bed-1 & Bed-2!
      dropFromCeiling: 0.2,
      minAzOffset: -34,
      maxAzOffset: 42,
      sillRatio: 0.15,
      windowTop: Math.min(2.15, slabH - 0.15),
    },
    {
      id: 'kitchen',
      label: 'Kitchen / Utility (Court)',
      isCourt: true,
      // Hollow open-to-sky canyon: 15.66 m long (along 148°↔328° axis) × 5.06 m wide!
      courtLongAz: (facadeAz + 90) % 360,
      courtHalfLen: 15.66,
      courtHalfWid: 2.53,
      overheadH,
    },
    {
      id: 'ots',
      label: 'O.T.S Court (3.03×2.45)',
      isOts: true,
      otsW: 3.03,
      otsD: 2.45,
      xAz: ((90 - northPlanDeg) + 360) % 360,
      yAz: ((0 - northPlanDeg) + 360) % 360,
      // Ray drops from top of upper shaft all the way to the O.T.S floor
      dropH: overheadH + floorH,
    },
  ];

  const times = getSunTimes(doy, lat, lon);
  const startH = times.sunrise ?? 6;
  const endH = times.sunset ?? 18;
  const step = 0.0833; // 5 min

  return openings.map((op) => {
    let firstHit = null;
    let lastHit = null;
    let totalMin = 0;
    for (let h = startH; h <= endH; h += step) {
      const sun = getSunPosition(doy, h, lat, lon);
      if (sun.altitude <= 2.5) continue;

      let lit = false;
      if (op.isOts) {
        if (sun.altitude > 10) {
          const shift = op.dropH / Math.tan(sun.altitude * DEG2RAD);
          const dx = shift * Math.cos((sun.azimuth - op.xAz) * DEG2RAD);
          const dy = shift * Math.cos((sun.azimuth - op.yAz) * DEG2RAD);
          lit = Math.abs(dx) < op.otsW && Math.abs(dy) < op.otsD;
        }
      } else if (op.isCourt) {
        // Compute minimum altitude needed to clear the overhead hollow canyon walls
        const angFromLong = ((sun.azimuth - op.courtLongAz + 540) % 360) - 180;
        const along = Math.abs(Math.cos(angFromLong * DEG2RAD));
        const across = Math.abs(Math.sin(angFromLong * DEG2RAD));
        // Distance to nearest sky rim edge along ray direction (SSE side toward Adjacent Wing = full 15.66m!)
        const distLong = Math.cos(angFromLong * DEG2RAD) > 0 ? op.courtHalfLen / Math.max(0.05, along) : 0.4;
        const distAcross = op.courtHalfWid / Math.max(0.05, across);
        const horizDist = Math.min(distLong, distAcross);
        const minAlt = Math.atan2(op.overheadH, horizDist) * RAD2DEG;
        lit = sun.altitude >= minAlt;
      } else {
        const deltaAz = ((sun.azimuth - op.normalAz + 540) % 360) - 180;
        if (deltaAz >= op.minAzOffset && deltaAz <= op.maxAzOffset) {
          const cosD = Math.cos(deltaAz * DEG2RAD);
          const effectiveDepth = op.overhangDepth / Math.max(0.25, cosD);
          const maxAltDeg = Math.atan2(slabH - 0.3, effectiveDepth * 0.85) * RAD2DEG;
          lit = sun.altitude <= maxAltDeg;
        }
      }

      if (lit) {
        if (firstHit === null) firstHit = h;
        lastHit = h;
        totalMin += step * 60;
      }
    }
    return {
      ...op,
      firstHit,
      lastHit,
      hours: totalMin / 60,
    };
  });
}
