// Single Source of Truth — Architectural Plan, Section & Interior Planning Schema
// Sources:
//   - Architectural floor plan: AutoCAD vectors, scaled units = 1.000 m (±5 mm)
//   - Architectural section: Exact F2F = 2.95 m, Ground +0.00 m, 10F +29.50 m, LMR +50.70 m
//   - Architectural elevation: MS picket railings, louvered shafts, BW2/SD transoms
//   - Site ground plan: South Building (-3.90 m) vs North Building (-0.45 m) = 3.45 m drop
//   - Main Tower Brochure (3BHK · Typical Floors · ~1600 sqft) & Standard Finish Spec Phase 1 Specifications
//
// World coordinate mapping (1 Three.js unit = 1.000 meter):
//   planX (+X) = rightwards on floor plan (328° NNW, toward Adjacent Unit)
//   planY (-Z) = upwards on floor plan (238° WSW, toward Kitchen/Corridor)
//   main façade (+Z) = 60° ENE (labeled EAST SIDE ELEVATION on elevation drawing)

export const WALL_T = 0.16;     // 160 mm RCC / blockwork wall
export const THIN_T = 0.10;     // 100 mm utility / shaft partition
export const SLAB_T = 0.15;     // 150 mm RCC slab
export const FT_TO_M = 0.3048;

// Exact sanctioned levels from section drawing & site plan
export const SANCTIONED_SECTIONS = {
  floorToFloorM: 2.95,          // Exact typical floor-to-floor (9.68 ft)
  slabThicknessM: 0.15,         // 150 mm RCC slab
  clearCeilingM: 2.80,          // 2.95 - 0.15 = 2.80 m (9.186 ft ≈ 9.2 ft)
  clearCeilingFt: 2.80 / FT_TO_M,
  groundFFL: 0.00,            // North Building Ground Floor FFL (+0.00 m)
  drivewayFFL: -0.45,          // North Building Fire Driveway (-0.45 m)
  southBldgFFL: -3.90,            // South Building (Tower A/2/3) Ground FFL (-3.90 m)
  gradeDropM: 3.45,             // -0.45 - -3.90 = 3.45 m real site terrace step
  totalFloors: 16,
  terraceRL: 47.20,
  lmrRL: 50.70,
  lmrHeightM: 3.50,
  towerHeightM: 50.60,
  floorRL(floorNum) {
    return floorNum * 2.95; // 10F (10F Unit) = +29.50 m!
  },
};

export const UNIT_METADATA = {
  project: '3BHK Residence',
  location: 'Bengaluru, India',
  tower: 'Main Building (Main Tower)',
  unitType: '3BHK Layout — 3 Bed (Typical 3BHK Floors)',
  saleableSqFt: 1600,
  carpetSqFt: 1000,
  deckSqFt: 70,
  utilitySqFt: 30,
  externalWallSqFt: 130,
  commonShareSqFt: 380,
  discrepancyNote:
    'Bedroom-3 exterior opening is tagged SD (UPVC Sliding Door, 1800×2150) on sanctioned floor plan and labeled BAY WINDOW on the Sample 3BHK brochure.',
};

// Schedule of Openings (floor plan table, mm -> meters)
export const OPENINGS = {
  ED:    { w: 1.05, h: 2.15, sill: 0.00, desc: 'Main Entry Flush Door (1050×2150)' },
  D2:    { w: 0.90, h: 2.15, sill: 0.00, desc: 'Bedroom Flush Door (900×2150)' },
  D3:    { w: 0.80, h: 2.15, sill: 0.00, desc: 'Toilet Flush Door (800×2150)' },
  SD:    { w: 2.40, h: 2.15, sill: 0.00, desc: 'UPVC Sliding Door (2400×2150)' },
  SD_B3: { w: 1.80, h: 2.15, sill: 0.00, desc: 'Bedroom-3 UPVC Sliding Door (~1800×2150)' },
  BW2:   { w: 2.10, h: 1.95, sill: 0.20, bayW: 2.70, bayDepth: 0.55, desc: 'UPVC Bay Window (450+1800+450×1950)' },
  DW1:   { w: 0.90, h: 2.15, winW: 0.50, winH: 1.05, winSill: 1.10, desc: 'Kitchen-Utility Door/Window' },
  V:     { w: 0.80, h: 1.15, sill: 1.00, desc: 'UPVC Louvered Ventilator (800×1150)' },
  V1:    { w: 0.80, h: 1.15, sill: 1.00, desc: 'UPVC Louvered Ventilator (800×1150)' },
  DD1:   { w: 1.06, h: 2.35, sill: 0.00, desc: 'M.S. Utility Shaft Door (1060×2500)' },
};

// Exact room interiors in plan meters: [x1, y1, x2, y2]
// Default finish per Standard Finish Spec Phase 1 Spec: Vitrified tile across all rooms + ceramic in baths
export const ROOMS = [
  { id: 'bed3',      name: 'Bedroom-3',       short: 'Bedroom-3', dims: '3.65 × 4.30 m',  x1: 0.00,   y1: 3.23,   x2: 3.65,   y2: 8.11,   floor: 'vitrified', labelPos: [1.82, 5.75], cam: [1.85, 6.20], look: [1.20, 3.20] },
  { id: 'toi3',      name: 'TOI-3 (Ensuite)', short: 'TOI-3',     dims: '1.525 × 2.45 m', x1: 3.81,   y1: 4.97,   x2: 5.335,  y2: 7.42,   floor: 'bath',      labelPos: [4.57, 6.20], cam: [4.57, 5.35], look: [4.57, 7.20] },
  { id: 'ots',       name: 'O.T.S Court',     short: 'O.T.S',     dims: '3.03 × 2.45 m',  x1: 5.495,  y1: 4.97,   x2: 8.52,   y2: 7.42,   floor: 'ots',       labelPos: [7.01, 6.20], cam: [7.01, 4.35], look: [7.01, 6.60], openSky: true, hollowShaft: true },
  { id: 'toi1',      name: 'TOI-1 (Common)',  short: 'TOI-1',     dims: '1.525 × 2.45 m', x1: 8.68,   y1: 4.97,   x2: 10.205, y2: 7.42,   floor: 'bath',      labelPos: [9.44, 6.20], cam: [9.44, 5.30], look: [9.44, 7.20] },
  { id: 'hall',      name: 'Hallway',         short: 'Hallway',   dims: '1.00 m wide',    x1: 3.65,   y1: 3.81,   x2: 10.365, y2: 4.81,   floor: 'vitrified', labelPos: [7.01, 4.31], cam: [9.60, 4.31], look: [4.00, 4.31] },
  { id: 'toi2',      name: 'TOI-2 (Ensuite)', short: 'TOI-2',     dims: '1.525 × 2.45 m', x1: 1.955,  y1: 1.20,   x2: 3.485,  y2: 3.65,   floor: 'bath',      labelPos: [2.72, 2.42], cam: [3.20, 2.95], look: [2.25, 1.35] },
  { id: 'toi2_duct', name: 'Pipe Shaft',      short: '',          dims: 'Louvered duct',  x1: 1.955,  y1: 0.00,   x2: 3.485,  y2: 1.04,   floor: 'ots',       labelPos: [2.72, 0.52], hideLabel: true, openSky: true, hollowShaft: true },
  { id: 'bed2',      name: 'Bedroom-2',       short: 'Bedroom-2', dims: '3.35 × 3.65 m',  x1: 3.645,  y1: 0.00,   x2: 6.995,  y2: 3.65,   floor: 'vitrified', labelPos: [5.32, 1.85], cam: [5.32, 3.15], look: [5.32, -0.40] },
  { id: 'bed1',      name: 'Bedroom-1',       short: 'Bedroom-1', dims: '3.05 × 3.65 m',  x1: 7.155,  y1: 0.00,   x2: 10.205, y2: 3.65,   floor: 'vitrified', labelPos: [8.68, 1.85], cam: [8.68, 3.15], look: [8.68, -0.40] },
  { id: 'living',    name: 'Living / Dining', short: 'Living',    dims: '3.65 × 6.15 m',  x1: 10.365, y1: 1.27,   x2: 14.015, y2: 7.42,   floor: 'vitrified', labelPos: [12.19,4.35], cam: [12.19,6.65], look: [12.19, 0.40] },
  { id: 'sitout',    name: 'Sitout / Deck',   short: 'Sitout',    dims: '3.65 × 1.825 m', x1: 10.365, y1: -0.718, x2: 14.015, y2: 1.11,   floor: 'deck',      labelPos: [12.19,0.20], cam: [12.19,-0.25],look: [12.19, 4.20], exterior: true },
  { id: 'kitchen',   name: 'Kitchen',         short: 'Kitchen',   dims: '3.30 × 2.45 m',  x1: 9.005,  y1: 7.575,  x2: 12.305, y2: 10.025, floor: 'kitchen',   labelPos: [10.65,8.80], cam: [12.10,8.82], look: [9.35, 8.95] },
  { id: 'utility',   name: 'Utility',         short: 'Utility',   dims: '1.225 × 2.45 m', x1: 7.715,  y1: 7.575,  x2: 8.905,  y2: 10.025, floor: 'kitchen',   labelPos: [8.31, 8.80], cam: [8.31, 7.90], look: [8.31, 9.80] },
  { id: 'foyer',     name: 'Foyer',           short: 'Foyer',     dims: '1.55 × 1.505 m', x1: 12.465, y1: 7.42,   x2: 14.015, y2: 8.925,  floor: 'vitrified', labelPos: [13.24,8.17], cam: [13.24,8.45], look: [12.20, 4.50] },
  { id: 'bed3_vest', name: 'Vestibule',       short: '',          dims: '',               x1: 3.65,   y1: 3.81,   x2: 3.81,   y2: 4.81,   floor: 'vitrified', hideLabel: true },
];

// Provisioned services / interior planning anchors from Standard Finish Spec Phase 1 Specs
export const INTERIOR_POINTS = {
  electricalKVA: 5.0,
  acProvisions: ['living', 'bed1', 'bed2', 'bed3'],
  tvPoints: [
    { roomId: 'living', x: 10.42, y: 2.95, h: 1.15 },
    { roomId: 'bed1',   x: 7.22,  y: 1.85, h: 1.15 },
    { roomId: 'bed2',   x: 3.71,  y: 1.85, h: 1.15 },
    { roomId: 'bed3',   x: 3.58,  y: 6.20, h: 1.15 },
  ],
  gasPoint: { roomId: 'kitchen', x: 10.95, y: 9.95, note: 'Utility piped gas meter provision' },
  geyserPoints: ['toi1', 'toi2', 'toi3'],
  exhaustFans: ['toi1', 'toi2', 'toi3'],
};

export const CAMERA_PRESETS = [
  { id: 'overview', label: 'Dollhouse View' },
  { id: 'top',      label: 'Top View (Plan)' },
  { id: 'society',  label: 'Society View' },
  { id: 'living',   label: 'Living / Dining' },
  { id: 'sitout',   label: 'Sitout Balcony' },
  { id: 'bed1',     label: 'Bedroom-1' },
  { id: 'bed2',     label: 'Bedroom-2' },
  { id: 'bed3',     label: 'Bedroom-3' },
  { id: 'kitchen',  label: 'Kitchen & Util' },
  { id: 'foyer',    label: 'Foyer Entry' },
  { id: 'ots',      label: 'O.T.S Hallway' },
  { id: 'exterior', label: 'East Elevation' },
];

// Wall segments & openings in plan meters (used by BOTH 3D builder & FPS wall collision!)
export const WALL_RECTS = [
  // ---- BEDROOM-3 EXTERIOR (BW2 recessed bay — SOLID side walls, front view only!) ----
  { x1: -WALL_T, y1: 2.58, x2: 0.00, y2: 8.27, ext: true, party: true },
  { x1: 0.00, y1: 8.11, x2: 3.81, y2: 8.27, ext: true },
  // Bedroom-3 front exterior wall with BW2 bay window opening (matching Bed-1 & Bed-2!)
  {
    x1: 0.00, y1: 3.17, x2: 1.80, y2: 3.33, ext: true,
    openings: [{ start: 0.02, end: 1.78, sill: 0.20, top: 2.15, kind: 'bay_opening', tag: 'BW2' }],
  },
  { x1: 3.65, y1: 4.81, x2: 3.81, y2: 8.11 },
  { x1: 1.795, y1: -0.16, x2: 1.955, y2: 3.81, ext: true },
  { x1: 1.955, y1: 3.65, x2: 3.65, y2: 3.81 },
  // Note: Bedroom-3 D2 door sits ACROSS the Hallway at x=4.82..4.98 (per red arrow & Sample 3BHK plan)!
  // Opens INSIDE Bedroom-3 vestibule (-X = swing -1), hinged at bottom hallway wall (y=3.86)!
  {
    x1: 4.82, y1: 3.81, x2: 4.98, y2: 4.81,
    openings: [{ id: 'door_bed3', label: 'Bedroom-3 (D2)', start: 3.86, end: 4.76, sill: 0.0, top: 2.15, kind: 'door', tag: 'D2', hinge: 'min', swing: -1 }],
  },

  // ---- TOI-2 + VENT SHAFT ----
  {
    x1: 1.955, y1: 1.04, x2: 3.485, y2: 1.20, ext: true,
    openings: [{ start: 2.32, end: 3.12, sill: 1.00, top: 2.15, kind: 'vent', tag: 'V1' }],
  },
  {
    x1: 3.485, y1: -0.16, x2: 3.645, y2: 3.65,
    openings: [{ id: 'door_toi2', label: 'TOI-2 (D3)', start: 2.65, end: 3.45, sill: 0.0, top: 2.15, kind: 'door', tag: 'D3', hinge: 'max', swing: -1 }],
  },
  // Exterior duct parapet wall below louvered screen (TOI-2 shaft!)
  { x1: 1.955, y1: -0.16, x2: 3.485, y2: 0.00, heightOverride: 0.45, ext: true },

  // ---- BEDROOM-2 ----
  {
    x1: 3.645, y1: -0.16, x2: 6.995, y2: 0.00, ext: true,
    openings: [{ start: 4.33, end: 6.31, sill: 0.20, top: 2.15, kind: 'bay_opening', tag: 'BW2' }],
  },
  { x1: 6.995, y1: 0.00, x2: 7.155, y2: 3.81 },
  {
    x1: 3.65, y1: 3.65, x2: 6.995, y2: 3.81,
    // Opens INSIDE Bedroom-2 (-planY = +Z = swing +1), hinged against Bed-1/Bed-2 wall (x=6.90)!
    openings: [{ id: 'door_bed2', label: 'Bedroom-2 (D2)', start: 6.00, end: 6.90, sill: 0.0, top: 2.15, kind: 'door', tag: 'D2', hinge: 'max', swing: 1 }],
  },

  // ---- BEDROOM-1 ----
  {
    x1: 7.155, y1: -0.16, x2: 10.205, y2: 0.00, ext: true,
    openings: [{ start: 7.69, end: 9.67, sill: 0.20, top: 2.15, kind: 'bay_opening', tag: 'BW2' }],
  },
  {
    x1: 7.155, y1: 3.65, x2: 10.365, y2: 3.81,
    // Opens INSIDE Bedroom-1 (-planY = +Z = swing +1), hinged against Bed-1/Bed-2 wall (x=7.25)!
    openings: [{ id: 'door_bed1', label: 'Bedroom-1 (D2)', start: 7.25, end: 8, sill: 0.0, top: 2.15, kind: 'door', tag: 'D2', hinge: 'min', swing: 1 }],
  },
  { x1: 10.205, y1: -0.16, x2: 10.365, y2: 3.81 },

  // ---- TOI-3, O.T.S, TOI-1 ----
  {
    x1: 3.81, y1: 7.42, x2: 5.495, y2: 7.58, ext: true,
    openings: [{ start: 4.17, end: 4.97, sill: 1.00, top: 2.15, kind: 'vent', tag: 'V' }],
  },
  {
    x1: 3.81, y1: 4.81, x2: 5.335, y2: 4.97,
    // Opens INSIDE TOI-3 (+planY = -Z = swing -1), hinged at Bed-3 wall (x=3.91)!
    openings: [{ id: 'door_toi3', label: 'TOI-3 (D3)', start: 3.91, end: 4.71, sill: 0.0, top: 2.15, kind: 'door', tag: 'D3', hinge: 'min', swing: -1 }],
  },
  { x1: 5.335, y1: 4.81, x2: 5.495, y2: 7.58, ext: true },
  // O.T.S Hallway wall: SOLID wall (NO window per user instruction!)
  { x1: 5.495, y1: 4.81, x2: 8.52, y2: 4.97, ext: true },
  {
    x1: 8.52, y1: 4.81, x2: 8.68, y2: 7.58, ext: true,
    openings: [{ start: 5.65, end: 6.45, sill: 1.00, top: 2.15, kind: 'vent', tag: 'V1' }],
  },
  {
    x1: 8.68, y1: 4.81, x2: 10.365, y2: 4.97,
    // Opens INSIDE TOI-1 (+planY = -Z = swing -1), hinged at OTS wall (x=8.78)!
    openings: [{ id: 'door_toi1', label: 'TOI-1 (D3)', start: 8.78, end: 9.58, sill: 0.0, top: 2.15, kind: 'door', tag: 'D3', hinge: 'min', swing: -1 }],
  },
  { x1: 10.205, y1: 4.97, x2: 10.365, y2: 7.42 },

  // ---- LIVING / DINING & SITOUT ----
  {
    x1: 10.365, y1: 1.11, x2: 14.015, y2: 1.27, ext: true,
    openings: [{ start: 11.01, end: 13.37, sill: 0.0, top: 2.15, kind: 'sliding', tag: 'SD' }],
  },
  { x1: 14.015, y1: -1.27, x2: 14.175, y2: 9.08, ext: true, party: true },

  // ---- KITCHEN & UTILITY (exact floor plan + Sample 3BHK plan!) ----
  {
    x1: 7.615, y1: 10.025, x2: 12.465, y2: 10.185, ext: true,
    // DD1: Double-leaf louvered M.S. shaft door (1060×2350) opening INTO Utility (-planY = +Z = swing 1)!
    openings: [{ id: 'door_dd1', label: 'Utility Shaft (DD1)', start: 7.80, end: 8.86, sill: 0.0, top: 2.35, kind: 'double_shaft_door', tag: 'DD1', swing: 1 }],
  },
  // Open-air utility wet-area RCC curb (150 mm) — topped by full-span MS picket railing & safety bars!
  { x1: 7.615, y1: 7.575, x2: 7.715, y2: 10.025, heightOverride: 0.15, ext: true },
  // Top-left structural corner column beside DD1 shaft (floor plan black square pillar)
  { x1: 7.57, y1: 10.025, x2: 7.79, y2: 10.22, ext: true },
  // Kitchen-Utility dividing wall: 160mm thick nib beside B sink, DW1 door + window, stub beside TOI-1
  {
    x1: 8.905, y1: 7.42, x2: 9.005, y2: 9.38, ext: true,
    openings: [
      { id: 'door_dw1', label: 'Utility (DW1)', start: 8.45, end: 9.33, sill: 0.0, top: 2.15, kind: 'door', tag: 'DW1', hinge: 'max', swing: -1 },
      { start: 7.84, end: 8.34, sill: 1.10, top: 2.15, kind: 'window', tag: 'DW1w' },
    ],
  },
  { x1: 8.86, y1: 9.38, x2: 9.02, y2: 10.025, ext: true }, // thick 160mm blockwork stub behind sink B
  { x1: 7.615, y1: 7.42, x2: 11.11, y2: 7.58, ext: true },
  { x1: 12.305, y1: 7.42, x2: 12.465, y2: 10.185 },

  // ---- FOYER ----
  {
    x1: 12.465, y1: 8.925, x2: 14.015, y2: 9.085, ext: true,
    // Opens INSIDE Foyer (-planY = +Z = swing +1), hinged near Kitchen wall (x=12.71), clear of shoe console!
    openings: [{ id: 'door_ed', label: 'Main Entry (ED)', start: 12.71, end: 13.76, sill: 0.0, top: 2.15, kind: 'entry_door', tag: 'ED', hinge: 'min', swing: 1 }],
  },
];

// Exterior projecting Bay Windows (BW2 × 3 — Bed-1, Bed-2, AND Bed-3 per user correction!)
export const BAY_WINDOWS = [
  { id: 'bw2_bed2', x1: 4.44, x2: 6.20, outerX1: 4.27, outerX2: 6.37, yWall: -0.16, yOut: -0.71, sill: 0.20, top: 2.15 },
  { id: 'bw2_bed1', x1: 7.80, x2: 9.56, outerX1: 7.63, outerX2: 9.73, yWall: -0.16, yOut: -0.71, sill: 0.20, top: 2.15 },
  { id: 'bw2_bed3', x1: 0.15, x2: 1.65, outerX1: 0.00, outerX2: 1.80, frameX1: 0.04, frameX2: 1.76, mullions: [0.04, 0.42, 1.38, 1.76], yWall: 3.17, yOut: 2.62, sill: 0.20, top: 2.15, solidSides: true, sideLeftX1: -0.16, sideRightX2: 1.955 },
];

// Interactive Curtain Windows (inside-mounted rod + animated pleated fabric drapes that block sun when closed!)
export const CURTAIN_WINDOWS = [
  { id: 'living', label: 'Living (SD)',    x1: 10.82, x2: 13.56, y: 1.36, bottom: 0.02, top: 2.38 },
  { id: 'bed1',   label: 'Bedroom-1 (BW2)', x1: 7.52,  x2: 9.84,  y: 0.09, bottom: 0.05, top: 2.38 },
  { id: 'bed2',   label: 'Bedroom-2 (BW2)', x1: 4.16,  x2: 6.48,  y: 0.09, bottom: 0.05, top: 2.38 },
  { id: 'bed3',   label: 'Bedroom-3 (BW2)', x1: 0.04,  x2: 1.78,  y: 3.42, bottom: 0.05, top: 2.38 },
];

// Deck / Balcony Railings (default MS vertical picket per Standard Finish Spec & elevation!)
export const RAILINGS = [
  { x1: 10.205, y1: -0.718, x2: 14.015, y2: -0.718, h: 1.05, kind: 'deck' },
  { x1: 10.205, y1: -0.16,  x2: 10.205, y2: -0.718, h: 1.05, kind: 'deck' },
  { x1: 7.665,  y1: 7.575,  x2: 7.665,  y2: 10.025, h: 1.10, kind: 'utility' },
];

// Full-height horizontal louvered duct screens from elevation & section
// (Utility DD1 now uses a real recessed X-shaft cavity + double-leaf louvered doors!)
export const LOUVER_DUCTS = [
  { id: 'toi2_duct_screen', x1: 1.955, x2: 3.485, y: -0.14, sill: 0.45, topMargin: 0.08, slats: 14 },
];

// Recessed Utility DD1 service pipe shaft (X-marked box on floor plan!)
export const UTILITY_SHAFT = {
  x1: 7.77, x2: 8.86, y1: 10.17, y2: 10.66,
};

export const SHAFTS = [
  { x1: 10.365, y1: 0.72, x2: 10.74, y2: 1.11 }, // Sitout top-left RWP shaft
];

export const HEADERS = [
  { x1: 11.11, y1: 7.42, x2: 12.31, y2: 7.58, bottom: 2.25 },
  { x1: 12.465, y1: 7.42, x2: 14.015, y2: 7.58, bottom: 2.35 },
  { x1: 10.205, y1: 3.81, x2: 10.365, y2: 4.81, bottom: 2.30 },
];

// Exact hollow "Open Space" courtyard + adjacent wings (floor plan CAD coordinates)
export const CONTEXT_VOLUMES = [
  { name: 'Adjacent Unit Volume', x1: 14.175, y1: -1.10, x2: 24.40, y2: 9.08, isWing: true },
  { name: 'Adjacent Unit Fin', x1: 14.175, y1: -1.27, x2: 17.68, y2: 1.20, isBalconyStack: true },
  { name: 'Adjacent Wing Bed-3', x1: -4.23, y1: 3.10, x2: -0.26, y2: 8.27, isWing: true },
  { name: 'Adjacent Wing TOI-Row', x1: -8.04, y1: 4.81, x2: -4.23, y2: 7.58, isWing: true },
  { name: 'Adjacent Wing Main', x1: -14.30, y1: -0.71, x2: -2.05, y2: 4.81, isWing: true },
  { name: 'Adjacent Wing Kitchen/Core', x1: -14.30, y1: 4.81, x2: -8.04, y2: 15.41, isWing: true },
  { name: 'Adjacent Wing Side Unit', x1: -18.20, y1: -1.27, x2: -14.30, y2: 15.41, isWing: true },
  { name: 'Rear Unit Kitchen/Core', x1: 7.62, y1: 10.66, x2: 14.175, y2: 20.40, isWing: true },
  { name: 'Rear Unit TOI-Row', x1: 3.81, y1: 12.64, x2: 7.62, y2: 15.41, isWing: true },
  { name: 'Rear Unit Bed-3', x1: -0.26, y1: 11.95, x2: 3.81, y2: 17.12, isWing: true },
  { name: 'Rear Unit Front', x1: 1.80, y1: 15.41, x2: 14.175, y2: 21.00, isWing: true },
  { name: 'Adjacent Wing U03 Bed-3', x1: -4.23, y1: 11.95, x2: -0.26, y2: 17.12, isWing: true },
  { name: 'Adjacent Wing U03 TOI-Row', x1: -8.04, y1: 12.64, x2: -4.23, y2: 15.41, isWing: true },
  { name: 'Adjacent Wing U03 Front', x1: -14.30, y1: 15.41, x2: -1.80, y2: 21.00, isWing: true },
  { name: 'Main Wing Core', x1: 14.175, y1: 10.65, x2: 24.40, y2: 22.00, isWing: true },
];

// Build collision AABBs in Three.js world space (solid wall segments minus walkable doors!)
export function getWallColliders() {
  const boxes = [];
  for (const r of WALL_RECTS) {
    if (r.heightOverride && r.heightOverride < 0.6) continue;
    const dx = r.x2 - r.x1;
    const dy = r.y2 - r.y1;
    const isH = dx >= dy;
    const a0 = isH ? r.x1 : r.y1;
    const a1 = isH ? r.x2 : r.y2;
    const walkOps = (r.openings || [])
      .filter((o) => (o.sill ?? 0) < 0.25 && (o.top ?? 2.15) >= 1.8 && o.kind !== 'shaft_door' && o.kind !== 'double_shaft_door' && o.kind !== 'bay_opening' && o.kind !== 'sliding')
      .sort((a, b) => a.start - b.start);

    const pushSeg = (s0, s1) => {
      if (s1 - s0 < 0.04) return;
      if (isH) {
        boxes.push({ minX: s0, maxX: s1, minZ: -r.y2, maxZ: -r.y1 });
      } else {
        boxes.push({ minX: r.x1, maxX: r.x2, minZ: -s1, maxZ: -s0 });
      }
    };

    let cur = a0;
    for (const o of walkOps) {
      pushSeg(cur, o.start);
      cur = Math.max(cur, o.end);
    }
    pushSeg(cur, a1);
  }
  // Also block walking off the open Sitout / Utility balcony edge railings!
  for (const rl of RAILINGS) {
    const minX = Math.min(rl.x1, rl.x2) - 0.04;
    const maxX = Math.max(rl.x1, rl.x2) + 0.04;
    const minZ = -Math.max(rl.y1, rl.y2) - 0.04;
    const maxZ = -Math.min(rl.y1, rl.y2) + 0.04;
    boxes.push({ minX, maxX, minZ, maxZ });
  }
  return boxes;
}

// Export JSON-serializable specification bundle for interior planning workflows
export function buildUnitSpecExport(state, furnitureCatalog = []) {
  return {
    schemaVersion: '1.8.1',
    exportedAt: new Date().toISOString(),
    metadata: UNIT_METADATA,
    sections: {
      ...SANCTIONED_SECTIONS,
      activeClearCeilingFt: state.ceilingFt,
      activeClearCeilingM: +(state.ceilingFt * FT_TO_M).toFixed(3),
      activeFloorLevel: state.floorLevel,
      activeFloorRL_m: +SANCTIONED_SECTIONS.floorRL(state.floorLevel).toFixed(2),
      activeSlabThicknessM: SLAB_T,
    },
    orientation: {
      northPlanDegCW: state.northPlanDeg,
      facadeBearingDeg: +(((180 - state.northPlanDeg) % 360 + 360) % 360).toFixed(1),
      latitude: state.lat,
      longitude: state.lon,
    },
    finishes: {
      bedroomFlooring: state.woodFloor ? 'Laminated Wood (Upgrade)' : 'Vitrified Tile (Standard Finish Spec Std)',
      deckRailing: state.glassRail ? 'Tempered Glass (Upgrade)' : 'Powder-Coated MS Picket (Standard Finish Spec Std)',
    },
    rooms: ROOMS.filter((r) => !r.hideLabel).map((r) => ({
      id: r.id,
      name: r.name,
      widthM: +(r.x2 - r.x1).toFixed(3),
      depthM: +(r.y2 - r.y1).toFixed(3),
      areaSqM: +((r.x2 - r.x1) * (r.y2 - r.y1)).toFixed(2),
      areaSqFt: +((r.x2 - r.x1) * (r.y2 - r.y1) * 10.7639).toFixed(1),
      floorFinish: r.floor,
      boundsPlanM: { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 },
    })),
    openingsSchedule: OPENINGS,
    interiorServicePoints: INTERIOR_POINTS,
    modularAssets: furnitureCatalog,
  };
}
