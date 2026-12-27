/**
 * ASTRA — MUSEUM OF ETERNITY
 * Continuous Metric Architectural Collision & Multi-Level Floor Elevation Solver (`collision.js`)
 *
 * Coordinate System (1 unit = 1.00 meter, Visitor Eye Height = 1.65m):
 *   - Zone A: The Threshold Star-Bridge (z: +48.0 -> +26.1, y = -0.90m),
 *             Monumental Steps (z: +26.1 -> +24.0, y: -0.90 -> 0.00m),
 *             Hexastyle Portico (z: +24.0 -> +18.0, y = 0.00m)
 *   - South Bronze Portal: z: +18.2 -> +17.2, clear width 4.4m
 *   - Zone B: The Celestial Atrium (Center (0,0), R_outer = 17.65m, y = 0.00m)
 *             + SE & SW Curved Imperial Marble Staircases (theta in ±[22°, 74°], r in [14.70m, 17.45m], y: 0.00 -> +8.80m)
 *             + Walkable 360° Second-Floor Mezzanine Gallery (r in [14.22m, 17.50m], y = +8.80m)
 *   - Zone C: Gallery of Memories (z: -17.2 -> -66.0, x in [-6.15m, +6.15m], y = 0.00m)
 *   - Zone D: Archive of Time (East Wing: x: +17.2 -> +30.5, circular reading room centered at (+24.4, 0), R = 6.1m)
 *   - Zone E: Celestial Cinema (West Wing: x: -17.2 -> -30.2, z in [-5.7m, +5.7m])
 *   - Zone F: Observatory Terrace (North Cantilever: semicircular stone deck centered at (0, -66.0), R = 9.65m)
 */

export const EYE_HEIGHT = 1.65;
export const CAPSULE_RADIUS = 0.48;

export const HALL_ZONES = {
  threshold: {
    id: 'threshold',
    zh: '永恒之门',
    en: 'The Threshold',
    roman: 'A',
    spawn: { x: 0, y: -0.90, z: 44.8, yaw: 0, pitch: 0.245 }
  },
  atrium: {
    id: 'atrium',
    zh: '星穹大厅',
    en: 'The Celestial Atrium',
    roman: 'B',
    spawn: { x: 0, y: 0.0, z: 13.55, yaw: 0, pitch: 0.29 }
  },
  mezzanine: {
    id: 'mezzanine',
    zh: '星穹二层回廊',
    en: 'Celestial Mezzanine',
    roman: 'B·II',
    spawn: { x: 0, y: 8.80, z: 15.6, yaw: 0, pitch: 0.20 }
  },
  gallery: {
    id: 'gallery',
    zh: '记忆长廊',
    en: 'Gallery of Memories',
    roman: 'C',
    spawn: { x: 0, y: 0.0, z: -20.2, yaw: 0, pitch: 0.02 }
  },
  archive: {
    id: 'archive',
    zh: '时间档案馆',
    en: 'Archive of Time',
    roman: 'D',
    spawn: { x: 20.2, y: 0.0, z: 0, yaw: -Math.PI / 2, pitch: 0.03 }
  },
  cinema: {
    id: 'cinema',
    zh: '星海剧场',
    en: 'Celestial Cinema',
    roman: 'E',
    spawn: { x: -20.0, y: 0.0, z: 0, yaw: Math.PI / 2, pitch: 0.02 }
  },
  terrace: {
    id: 'terrace',
    zh: '观星露台',
    en: 'Observatory Terrace',
    roman: 'F',
    spawn: { x: 0, y: 0.0, z: -69.5, yaw: 0, pitch: 0.18 }
  }
};

// Precompute 16 Atrium Corinthian column centers (R = 14.2m, angles (k+0.5)*22.5 deg)
// and 6 Portico column centers (z = 23.2m, x = -8.75, -5.25, -1.75, +1.75, +5.25, +8.75)
const COLUMN_OBSTACLES = [];
for (let k = 0; k < 16; k++) {
  const ang = ((k + 0.5) * Math.PI) / 8;
  COLUMN_OBSTACLES.push({ x: Math.sin(ang) * 14.2, z: Math.cos(ang) * 14.2, r: 0.72, maxFloorY: 9.5 });
}
for (const px of [-8.75, -5.25, -1.75, 1.75, 5.25, 8.75]) {
  COLUMN_OBSTACLES.push({ x: px, z: 23.2, r: 0.78, maxFloorY: 1.5 });
}

// Gallery benches & Terrace telescope & Library table obstacles (ground floor only)
const AABB_OBSTACLES = [
  { minX: -0.65, maxX: 0.65, minZ: -28.75, maxZ: -25.75, maxY: 1.0 },
  { minX: -0.65, maxX: 0.65, minZ: -43.75, maxZ: -40.75, maxY: 1.0 },
  { minX: -0.65, maxX: 0.65, minZ: -58.75, maxZ: -55.75, maxY: 1.0 }
];

const CIRCLE_OBSTACLES_GROUND = [
  { x: 0, z: 0, r: 2.35 },          // Central Eternal Armillary Sphere Plinth
  { x: 24.5, z: 0, r: 1.55 },       // Archive of Time Central Reading Table
  { x: 27.4, z: -3.5, r: 1.32 },    // Library Spiral Staircase Footprint
  { x: 0, z: -72.8, r: 0.95 }       // Observatory Brass Refractor Telescope Pier
];

/**
 * Curved Staircase Geometry Constants (SE & SW Ambulatory Quadrants):
 * Angle measured from +Z South axis: `theta = atan2(|x|, z)` in radians!
 * Stair starts at `STAIR_THETA_START = 22 deg` (y = 0.00m) and reaches `STAIR_THETA_END = 76 deg` (y = +8.80m),
 * occupying radial band `r in [14.78m, 17.52m]`.
 */
export const STAIR_THETA_START = (22 * Math.PI) / 180;
export const STAIR_THETA_END = (76 * Math.PI) / 180;
export const STAIR_R_INNER = 14.78;
export const STAIR_R_OUTER = 17.52;
export const MEZZANINE_Y = 8.80;

function isInsideWalkableFootprint(x, z, currentFloorY) {
  const r = Math.hypot(x, z);

  // Upper Mezzanine Level (currentFloorY > 2.2m)
  if (currentFloorY > 2.2) {
    // On the 360° Mezzanine Gallery ring (r in [14.28, 17.48])
    if (r >= 14.28 && r <= 17.48) {
      // Check if standing over the stairwell cutout without being on the stair ramp:
      const absTheta = Math.atan2(Math.abs(x), z);
      if (r >= STAIR_R_INNER && absTheta >= STAIR_THETA_START && absTheta <= STAIR_THETA_END) {
        // Allowed! That IS the curved staircase ramp leading back down!
        return true;
      }
      return true;
    }
    return false;
  }

  // Ground Level & Staircase Entry:
  // 1. Star-Bridge (z: 26.0 .. 47.4, |x| <= 3.72)
  if (z >= 25.8 && z <= 47.4 && Math.abs(x) <= 3.72) return true;

  // 2. Monumental Portico Steps (z: 23.8 .. 26.2, |x| <= 6.8)
  if (z >= 23.8 && z <= 26.2 && Math.abs(x) <= 6.8) return true;

  // 3. Hexastyle Portico Deck (z: 18.25 .. 24.0, |x| <= 9.6)
  if (z >= 18.25 && z <= 24.0 && Math.abs(x) <= 9.6) return true;

  // 4. South Bronze Portal Throat (z: 17.0 .. 18.5, |x| <= 2.05)
  if (z >= 17.0 && z <= 18.5 && Math.abs(x) <= 2.05) return true;

  // 5. Celestial Atrium Circular Rotunda (r <= 17.48)
  if (r <= 17.48) {
    // Prevent walking underneath the low side of the curved staircase from behind (theta > 34 deg) when at y=0
    const absTheta = Math.atan2(Math.abs(x), z);
    if (currentFloorY < 0.8 && r >= STAIR_R_INNER - 0.25 && absTheta > STAIR_THETA_START + 0.22 && absTheta <= STAIR_THETA_END + 0.06) {
      return false;
    }
    return true;
  }

  // 6. North Triumphal Vestibule & Gallery of Memories (z: -65.8 .. -17.0, |x| <= 6.02)
  if (z >= -65.8 && z <= -17.0 && Math.abs(x) <= 6.02) return true;

  // 7. North Terrace French Door Throat (z: -66.6 .. -65.4, |x| <= 1.65)
  if (z >= -66.6 && z <= -65.4 && Math.abs(x) <= 1.65) return true;

  // 8. North Observatory Semicircular Terrace (z <= -66.0, centered at (0, -66.0), R <= 9.48)
  if (z <= -66.0) {
    const tr = Math.hypot(x, z + 66.0);
    if (tr <= 9.48) return true;
  }

  // 9. East Portal & Archive of Time (throat x: 17.0..18.8, |z|<=1.95; circular library centered at (24.5, 0), R <= 5.95)
  if (x >= 17.0 && x <= 19.2 && Math.abs(z) <= 1.95) return true;
  if (Math.hypot(x - 24.5, z) <= 5.95) return true;

  // 10. West Portal & Celestial Cinema (throat x: -19.2..-17.0, |z|<=1.95; cinema room x: -30.0..-18.5, |z|<=5.55)
  if (x <= -17.0 && x >= -19.2 && Math.abs(z) <= 1.95) return true;
  if (x <= -18.5 && x >= -29.8 && Math.abs(z) <= 5.55) return true;

  return false;
}

/**
 * Computes exact floor Y elevation at (x, z) given visitor's currentFloorY.
 */
export function computeFloorElevation(x, z, currentFloorY = 0) {
  const r = Math.hypot(x, z);
  const absTheta = Math.atan2(Math.abs(x), z);

  // Curved Imperial Staircase Ramp (SE & SW quadrants)
  if (r >= STAIR_R_INNER - 0.12 && r <= STAIR_R_OUTER + 0.12 &&
      absTheta >= STAIR_THETA_START && absTheta <= STAIR_THETA_END) {
    const t = (absTheta - STAIR_THETA_START) / (STAIR_THETA_END - STAIR_THETA_START);
    const stairY = t * MEZZANINE_Y;
    // Engage staircase if visitor is reasonably close in height (either walking up from 0 or down from 8.8)
    if (Math.abs(stairY - currentFloorY) < 2.2) {
      return stairY;
    }
  }

  // Remain on Mezzanine if elevated and inside Mezzanine annular deck
  if (currentFloorY > 6.6 && r >= 14.15 && r <= 17.60) {
    return MEZZANINE_Y;
  }

  // Star-Bridge & Portico Steps
  if (z > 26.1) return -0.90;
  if (z > 24.0) {
    const t = 1.0 - (z - 24.0) / 2.1; // 0 at 26.1 -> 1 at 24.0
    return -0.90 + 0.90 * Math.max(0, Math.min(1, t));
  }

  return 0.0;
}

function pushOutFromObstacles(pos, floorY) {
  // Columns (apply on both ground and mezzanine where columns pass through)
  for (const col of COLUMN_OBSTACLES) {
    if (floorY <= col.maxFloorY) {
      const dx = pos.x - col.x;
      const dz = pos.z - col.z;
      const dist = Math.hypot(dx, dz);
      if (dist < col.r && dist > 1e-5) {
        pos.x = col.x + (dx / dist) * col.r;
        pos.z = col.z + (dz / dist) * col.r;
      }
    }
  }

  if (floorY < 1.5) {
    for (const c of CIRCLE_OBSTACLES_GROUND) {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dist = Math.hypot(dx, dz);
      if (dist < c.r && dist > 1e-5) {
        pos.x = c.x + (dx / dist) * c.r;
        pos.z = c.z + (dz / dist) * c.r;
      }
    }
    for (const b of AABB_OBSTACLES) {
      if (pos.x > b.minX && pos.x < b.maxX && pos.z > b.minZ && pos.z < b.maxZ) {
        const dl = Math.abs(pos.x - b.minX);
        const dr = Math.abs(b.maxX - pos.x);
        const dn = Math.abs(pos.z - b.minZ);
        const ds = Math.abs(b.maxZ - pos.z);
        const m = Math.min(dl, dr, dn, ds);
        if (m === dl) pos.x = b.minX;
        else if (m === dr) pos.x = b.maxX;
        else if (m === dn) pos.z = b.minZ;
        else pos.z = b.maxZ;
      }
    }
  }
}

/**
 * Resolves sliding movement from `(curX, curZ, curFloorY)` to `(targetX, targetZ)`
 * without wall clipping, tunneling, or sudden snagging.
 */
export function resolveMovement(curX, curZ, curFloorY, targetX, targetZ) {
  const candidate = { x: targetX, z: targetZ };
  pushOutFromObstacles(candidate, curFloorY);

  if (!isInsideWalkableFootprint(candidate.x, candidate.z, curFloorY)) {
    // Axis-separated sliding fallback (try X-only, then Z-only)
    const tryX = { x: targetX, z: curZ };
    pushOutFromObstacles(tryX, curFloorY);
    if (isInsideWalkableFootprint(tryX.x, tryX.z, curFloorY)) {
      candidate.x = tryX.x;
      candidate.z = tryX.z;
    } else {
      const tryZ = { x: curX, z: targetZ };
      pushOutFromObstacles(tryZ, curFloorY);
      if (isInsideWalkableFootprint(tryZ.x, tryZ.z, curFloorY)) {
        candidate.x = tryZ.x;
        candidate.z = tryZ.z;
      } else {
        // Radial tangent sliding along circular Atrium / Mezzanine / Terrace walls!
        const rTarget = Math.hypot(targetX, targetZ);
        if (rTarget > 1e-3 && (curFloorY > 2.2 || (Math.abs(curZ) < 18.0 && Math.abs(curX) < 18.0))) {
          const clampR = curFloorY > 2.2
            ? Math.max(14.32, Math.min(17.44, rTarget))
            : Math.min(17.44, rTarget);
          const radSlide = { x: (targetX / rTarget) * clampR, z: (targetZ / rTarget) * clampR };
          pushOutFromObstacles(radSlide, curFloorY);
          if (isInsideWalkableFootprint(radSlide.x, radSlide.z, curFloorY)) {
            candidate.x = radSlide.x;
            candidate.z = radSlide.z;
          } else {
            candidate.x = curX;
            candidate.z = curZ;
          }
        } else {
          candidate.x = curX;
          candidate.z = curZ;
        }
      }
    }
  }

  const nextFloorY = computeFloorElevation(candidate.x, candidate.z, curFloorY);
  return { x: candidate.x, z: candidate.z, floorY: nextFloorY };
}

/**
 * Classifies which museum hall the visitor is currently standing in.
 */
export function detectCurrentHall(x, z, floorY) {
  if (floorY > 4.2) return HALL_ZONES.mezzanine;
  if (z > 18.1) return HALL_ZONES.threshold;
  if (z < -65.9) return HALL_ZONES.terrace;
  if (z < -17.6) return HALL_ZONES.gallery;
  if (x > 17.6) return HALL_ZONES.archive;
  if (x < -17.6) return HALL_ZONES.cinema;
  return HALL_ZONES.atrium;
}
