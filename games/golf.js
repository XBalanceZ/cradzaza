(() => {
  const DT = 1 / 60;
  const GRAVITY = 32;
  const CUP_RADIUS = 1.35;
  const MAX_STEPS = 720;
  const BALL_RADIUS = 0.48;

  const themes = {
    beginner: {
      name: 'Morning Meadow',
      skyTop: [0.64, 0.84, 0.98],
      skyBottom: [1.0, 0.95, 0.88],
      sunColor: [1.0, 0.97, 0.89],
      ambientSky: [0.68, 0.82, 0.96],
      ambientGround: [0.58, 0.56, 0.48],
      waterShallow: [0.46, 0.83, 0.87],
      waterDeep: [0.27, 0.67, 0.76],
      cliffTop: [0.89, 0.83, 0.74],
      cliffBottom: [0.76, 0.63, 0.51],
      rough: [0.50, 0.72, 0.49],
      fairwayA: [0.61, 0.84, 0.54],
      fairwayB: [0.66, 0.87, 0.58],
      greenA: [0.46, 0.80, 0.52],
      greenB: [0.50, 0.83, 0.56],
      tee: [0.54, 0.82, 0.52],
      bunker: [0.96, 0.90, 0.74],
      mud: [0.47, 0.34, 0.24],
      bridge: [0.78, 0.62, 0.45],
      wall: [0.82, 0.80, 0.76],
      treeA: [0.31, 0.56, 0.43],
      treeB: [0.40, 0.66, 0.49],
      trunk: [0.59, 0.45, 0.34],
      flag: [0.98, 0.37, 0.35],
      shadowTint: [0.48, 0.58, 0.70]
    },
    classic: {
      name: 'Golden Afternoon',
      skyTop: [0.56, 0.76, 0.92],
      skyBottom: [1.0, 0.84, 0.68],
      sunColor: [1.0, 0.91, 0.76],
      ambientSky: [0.74, 0.78, 0.90],
      ambientGround: [0.62, 0.52, 0.42],
      waterShallow: [0.36, 0.75, 0.80],
      waterDeep: [0.20, 0.56, 0.66],
      cliffTop: [0.85, 0.71, 0.56],
      cliffBottom: [0.69, 0.52, 0.39],
      rough: [0.47, 0.65, 0.42],
      fairwayA: [0.59, 0.78, 0.46],
      fairwayB: [0.64, 0.81, 0.51],
      greenA: [0.45, 0.74, 0.46],
      greenB: [0.49, 0.77, 0.50],
      tee: [0.52, 0.75, 0.44],
      bunker: [0.95, 0.85, 0.64],
      mud: [0.44, 0.30, 0.21],
      bridge: [0.72, 0.54, 0.37],
      wall: [0.77, 0.72, 0.66],
      treeA: [0.25, 0.46, 0.34],
      treeB: [0.34, 0.56, 0.40],
      trunk: [0.52, 0.38, 0.28],
      flag: [0.98, 0.42, 0.29],
      shadowTint: [0.52, 0.48, 0.60]
    },
    pro: {
      name: 'Twilight Coast',
      skyTop: [0.29, 0.38, 0.58],
      skyBottom: [0.92, 0.72, 0.66],
      sunColor: [1.0, 0.86, 0.75],
      ambientSky: [0.52, 0.62, 0.82],
      ambientGround: [0.40, 0.44, 0.52],
      waterShallow: [0.28, 0.66, 0.74],
      waterDeep: [0.16, 0.42, 0.55],
      cliffTop: [0.62, 0.64, 0.70],
      cliffBottom: [0.43, 0.46, 0.54],
      rough: [0.31, 0.52, 0.46],
      fairwayA: [0.40, 0.67, 0.54],
      fairwayB: [0.45, 0.71, 0.58],
      greenA: [0.35, 0.76, 0.59],
      greenB: [0.39, 0.80, 0.63],
      tee: [0.38, 0.66, 0.52],
      bunker: [0.92, 0.86, 0.72],
      mud: [0.36, 0.27, 0.24],
      bridge: [0.66, 0.53, 0.42],
      wall: [0.68, 0.70, 0.75],
      treeA: [0.20, 0.39, 0.38],
      treeB: [0.29, 0.50, 0.46],
      trunk: [0.45, 0.36, 0.32],
      flag: [1.0, 0.50, 0.34],
      shadowTint: [0.32, 0.38, 0.54]
    },
    master: {
      name: 'Sakura Mist',
      skyTop: [0.62, 0.76, 0.90],
      skyBottom: [0.99, 0.89, 0.89],
      sunColor: [1.0, 0.94, 0.90],
      ambientSky: [0.80, 0.79, 0.90],
      ambientGround: [0.62, 0.56, 0.54],
      waterShallow: [0.45, 0.80, 0.84],
      waterDeep: [0.25, 0.57, 0.68],
      cliffTop: [0.88, 0.84, 0.79],
      cliffBottom: [0.71, 0.64, 0.61],
      rough: [0.44, 0.67, 0.52],
      fairwayA: [0.54, 0.79, 0.60],
      fairwayB: [0.59, 0.83, 0.64],
      greenA: [0.42, 0.77, 0.58],
      greenB: [0.47, 0.81, 0.62],
      tee: [0.49, 0.78, 0.57],
      bunker: [0.97, 0.92, 0.82],
      mud: [0.45, 0.32, 0.26],
      bridge: [0.79, 0.48, 0.42],
      wall: [0.86, 0.84, 0.82],
      treeA: [0.95, 0.66, 0.75],
      treeB: [0.99, 0.78, 0.84],
      trunk: [0.48, 0.37, 0.34],
      flag: [0.94, 0.32, 0.38],
      shadowTint: [0.52, 0.52, 0.64]
    }
  };

  const holes = [
    // --- COURSE 1: BEGINNER (Morning Meadow · Par 10) ---
    {
      id: 'h1',
      number: 1,
      course: 'beginner',
      name: 'แฟร์เวย์รับลม',
      inspiration: 'Wii Sports #1',
      realYards: 320,
      gameYards: 105,
      par: 3,
      maxStrokes: 6,
      bounds: {minX: -40, maxX: 40, minZ: -68, maxZ: 68},
      waterLevel: -1.1,
      tee: {x: 0, z: 52},
      cup: {x: 0, z: -53},
      teeBox: {type: 'rect', x: 0, z: 52, w: 12, d: 8, rot: 0},
      fairways: [
        {type: 'capsule', x1: 0, z1: 52, x2: 0, z2: -42, r: 14.5}
      ],
      green: {type: 'ellipse', x: 0, z: -53, rx: 12.5, rz: 10, rot: 0},
      bunkers: [
        {type: 'ellipse', x: -13.5, z: -38, rx: 6.2, rz: 5.2, rot: 0.25},
        {type: 'ellipse', x: 13, z: -48, rx: 5.2, rz: 4.5, rot: -0.2}
      ],
      waters: [
        {type: 'ellipse', x: 26, z: 4, rx: 9.5, rz: 18, rot: -0.1}
      ],
      bridges: [],
      walls: [],
      bumpers: [
        {x: -6.5, z: 4, r: 2.3, bounce: 1.42},
        {x: 6.5, z: -12, r: 2.3, bounce: 1.42}
      ],
      mudPatches: [],
      boostPads: [],
      fans: [],
      portals: [],
      windmills: [],
      movingWalls: [],
      hills: [
        {x: 0, z: 52, rx: 24, rz: 18, h: 1.5},
        {x: -24, z: 8, rx: 18, rz: 26, h: 2.3},
        {x: 0, z: -53, rx: 16, rz: 14, h: 0.8}
      ],
      trees: [
        {x: -28, z: 36, r: 2.4, h: 6.4, style: 'pine'},
        {x: -30, z: 10, r: 2.7, h: 7.2, style: 'round'},
        {x: -27, z: -18, r: 2.4, h: 6.2, style: 'pine'},
        {x: -25, z: -52, r: 2.5, h: 6.6, style: 'round'},
        {x: 28, z: 40, r: 2.6, h: 6.8, style: 'round'},
        {x: 27, z: -26, r: 2.4, h: 6.2, style: 'pine'},
        {x: 24, z: -55, r: 2.3, h: 5.8, style: 'pine'}
      ],
      defaultWind: {speed: 1.2, angle: 0.5}
    },
    {
      id: 'h2',
      number: 2,
      course: 'beginner',
      name: 'ผาริมทะเล',
      inspiration: 'Pebble Beach #7',
      realYards: 106,
      gameYards: 98,
      par: 3,
      maxStrokes: 6,
      bounds: {minX: -42, maxX: 42, minZ: -66, maxZ: 64},
      waterLevel: -1.1,
      tee: {x: -2, z: 48},
      cup: {x: 1, z: -50},
      teeBox: {type: 'rect', x: -2, z: 48, w: 11, d: 8, rot: 0},
      fairways: [
        {type: 'capsule', x1: -2, z1: 48, x2: 0, z2: -36, r: 12.2}
      ],
      green: {type: 'ellipse', x: 0, z: -50, rx: 10.5, rz: 9.2, rot: 0},
      bunkers: [
        {type: 'ellipse', x: -13.5, z: -48, rx: 5.4, rz: 6.2, rot: -0.2},
        {type: 'ellipse', x: 12.5, z: -42, rx: 5.2, rz: 4.8, rot: 0.3},
        {type: 'ellipse', x: -3, z: -60.5, rx: 6.8, rz: 3.6, rot: 0.1}
      ],
      waters: [
        {type: 'ellipse', x: 30, z: -34, rx: 16, rz: 26, rot: 0.18},
        {type: 'ellipse', x: 0, z: -67, rx: 46, rz: 8, rot: 0}
      ],
      bridges: [],
      walls: [],
      bumpers: [],
      mudPatches: [
        {type: 'ellipse', x: -4.5, z: -24, rx: 5.8, rz: 4.4, rot: 0.2}
      ],
      boostPads: [
        {type: 'rect', x: 8.5, z: 2, w: 5.6, d: 11.5, rot: 0.35, dirAngle: 0.35, power: 25}
      ],
      fans: [],
      portals: [],
      windmills: [],
      movingWalls: [],
      hills: [
        {x: -2, z: 48, rx: 24, rz: 22, h: 3.6},
        {x: -20, z: 12, rx: 18, rz: 24, h: 2.5},
        {x: 0, z: -50, rx: 14, rz: 12, h: 0.6}
      ],
      trees: [
        {x: -29, z: 36, r: 2.6, h: 6.6, style: 'round'},
        {x: -31, z: 10, r: 2.8, h: 7.4, style: 'pine'},
        {x: -28, z: -20, r: 2.4, h: 6.0, style: 'round'},
        {x: 26, z: 36, r: 2.5, h: 6.4, style: 'round'},
        {x: 24, z: 10, r: 2.2, h: 5.6, style: 'pine'}
      ],
      defaultWind: {speed: 2.8, angle: -0.95}
    },
    {
      id: 'h3',
      number: 3,
      course: 'beginner',
      name: 'โค้งทรายคลาสสิก',
      inspiration: 'Wii Sports #3',
      realYards: 485,
      gameYards: 168,
      par: 4,
      maxStrokes: 8,
      bounds: {minX: -62, maxX: 64, minZ: -94, maxZ: 90},
      waterLevel: -1.1,
      tee: {x: -28, z: 72},
      cup: {x: 30, z: -72},
      teeBox: {type: 'rect', x: -28, z: 72, w: 12, d: 8, rot: -0.14},
      fairways: [
        {type: 'capsule', x1: -28, z1: 72, x2: -14, z2: -6, r: 14},
        {type: 'capsule', x1: -14, z1: -6, x2: 26, z2: -66, r: 13.5}
      ],
      green: {type: 'ellipse', x: 30, z: -72, rx: 13, rz: 10.5, rot: -0.35},
      bunkers: [
        {type: 'ellipse', x: 8, z: -6, rx: 7.0, rz: 6.0, rot: 0.25},
        {type: 'ellipse', x: -30, z: -22, rx: 7.2, rz: 5.5, rot: -0.2},
        {type: 'ellipse', x: 14, z: -76, rx: 6.4, rz: 4.8, rot: 0.15}
      ],
      waters: [],
      bridges: [],
      walls: [],
      bumpers: [
        {x: 2, z: -36, r: 2.3, bounce: 1.45},
        {x: 13, z: -42, r: 2.3, bounce: 1.45},
        {x: 8, z: -54, r: 2.2, bounce: 1.45}
      ],
      mudPatches: [],
      boostPads: [
        {type: 'rect', x: -13, z: -4, w: 6.2, d: 13, rot: 0.58, dirAngle: 0.58, power: 24}
      ],
      fans: [],
      portals: [],
      windmills: [],
      movingWalls: [],
      hills: [
        {x: -28, z: 72, rx: 22, rz: 20, h: 1.6},
        {x: -12, z: -6, rx: 26, rz: 24, h: 2.1},
        {x: 34, z: 28, rx: 26, rz: 30, h: 3.6},
        {x: 30, z: -72, rx: 18, rz: 16, h: 1.1}
      ],
      trees: [
        {x: 14, z: 36, r: 2.8, h: 7.6, style: 'pine'},
        {x: 26, z: 22, r: 3.0, h: 8.2, style: 'round'},
        {x: 36, z: 38, r: 2.6, h: 7.0, style: 'pine'},
        {x: 18, z: 54, r: 2.5, h: 6.6, style: 'round'},
        {x: -48, z: 38, r: 2.7, h: 7.2, style: 'pine'},
        {x: -46, z: -6, r: 2.8, h: 7.4, style: 'round'},
        {x: -36, z: -50, r: 2.6, h: 6.6, style: 'pine'},
        {x: 48, z: -46, r: 2.8, h: 7.4, style: 'round'},
        {x: 48, z: -78, r: 2.5, h: 6.4, style: 'pine'}
      ],
      defaultWind: {speed: 2.4, angle: 0.6}
    },

    // --- COURSE 2: CLASSIC (Golden Afternoon · Par 11) ---
    {
      id: 'h4',
      number: 4,
      course: 'classic',
      name: 'ลำธารทอง',
      inspiration: 'Augusta National #12',
      realYards: 155,
      gameYards: 110,
      par: 3,
      maxStrokes: 6,
      bounds: {minX: -46, maxX: 46, minZ: -74, maxZ: 70},
      waterLevel: -1.0,
      tee: {x: 0, z: 52},
      cup: {x: 6, z: -56},
      teeBox: {type: 'rect', x: 0, z: 52, w: 12, d: 8, rot: 0},
      fairways: [
        {type: 'capsule', x1: 0, z1: 52, x2: -4, z2: 4, r: 14.5},
        {type: 'ellipse', x: 0, z: -52, rx: 24, rz: 16, rot: -0.24}
      ],
      green: {type: 'ellipse', x: 2, z: -55, rx: 15.5, rz: 9.2, rot: -0.24},
      bunkers: [
        {type: 'ellipse', x: -2, z: -38, rx: 6.2, rz: 3.8, rot: -0.24},
        {type: 'ellipse', x: -14, z: -64, rx: 6.8, rz: 4.2, rot: -0.2},
        {type: 'ellipse', x: 16, z: -62, rx: 6.2, rz: 4.0, rot: -0.35}
      ],
      waters: [
        {type: 'capsule', x1: -50, z1: -10, x2: 50, z2: -22, r: 8.5}
      ],
      bridges: [
        {type: 'rect', x: -16, z: -14, w: 6.8, d: 24, rot: -0.12, archH: 1.5}
      ],
      walls: [],
      bumpers: [],
      mudPatches: [
        {type: 'ellipse', x: 18, z: -44, rx: 5.5, rz: 4.2, rot: -0.3}
      ],
      boostPads: [],
      fans: [],
      portals: [],
      windmills: [
        {x: -14.5, z: 2, rot: -0.12, width: 10.2, depth: 3.4, passWidth: 3.8, h: 7.4, period: 3.8, phase: 0.15}
      ],
      movingWalls: [],
      hills: [
        {x: 0, z: 54, rx: 26, rz: 22, h: 2.3},
        {x: 0, z: -56, rx: 28, rz: 22, h: 1.5},
        {x: -30, z: -60, rx: 16, rz: 16, h: 3.2},
        {x: 30, z: -62, rx: 16, rz: 16, h: 3.0}
      ],
      trees: [
        {x: -32, z: 36, r: 2.8, h: 8.0, style: 'pine'},
        {x: -34, z: 10, r: 2.6, h: 7.2, style: 'round'},
        {x: 30, z: 34, r: 2.7, h: 7.6, style: 'pine'},
        {x: 32, z: 8, r: 2.5, h: 7.0, style: 'round'},
        {x: -30, z: -58, r: 2.9, h: 8.4, style: 'pine'},
        {x: -10, z: -68, r: 2.5, h: 7.2, style: 'pine'},
        {x: 28, z: -62, r: 2.8, h: 8.0, style: 'pine'},
        {x: 34, z: -44, r: 2.6, h: 7.4, style: 'round'}
      ],
      defaultWind: {speed: 3.8, angle: 1.15}
    },
    {
      id: 'h5',
      number: 5,
      course: 'classic',
      name: 'โค้งถนนหิน',
      inspiration: 'St. Andrews #17',
      realYards: 495,
      gameYards: 182,
      par: 4,
      maxStrokes: 8,
      bounds: {minX: -66, maxX: 68, minZ: -98, maxZ: 94},
      waterLevel: -1.1,
      tee: {x: -32, z: 74},
      cup: {x: 34, z: -72},
      teeBox: {type: 'rect', x: -32, z: 74, w: 12, d: 8, rot: -0.1},
      fairways: [
        {type: 'capsule', x1: -32, z1: 74, x2: -14, z2: -6, r: 13.5},
        {type: 'capsule', x1: -14, z1: -6, x2: 28, z2: -66, r: 12.5}
      ],
      green: {type: 'ellipse', x: 34, z: -72, rx: 13, rz: 9.2, rot: -0.45},
      bunkers: [
        {type: 'ellipse', x: 20, z: -64, rx: 5.2, rz: 4.8, rot: 0},
        {type: 'ellipse', x: -32, z: -20, rx: 6.4, rz: 5.4, rot: -0.2}
      ],
      waters: [],
      bridges: [],
      walls: [
        {x1: 18, z1: -86, x2: 56, z2: -68, h: 2.8, kind: 'stone'},
        {x1: 4, z1: 18, x2: 34, z2: 52, h: 3.6, kind: 'stone'}
      ],
      bumpers: [],
      mudPatches: [],
      boostPads: [],
      fans: [
        {x: -35, z: 24, angle: Math.PI * 0.5, range: 36, width: 18, strength: 16.5}
      ],
      portals: [],
      windmills: [],
      movingWalls: [
        {x1: 4, z1: -44, x2: 24, z2: -58, halfLen: 4.8, thickness: 1.0, h: 3.2, period: 3.4, phase: 0}
      ],
      hills: [
        {x: -32, z: 74, rx: 22, rz: 20, h: 1.5},
        {x: -14, z: -6, rx: 24, rz: 24, h: 1.8},
        {x: 34, z: -72, rx: 18, rz: 14, h: 1.4},
        {x: 40, z: 32, rx: 24, rz: 26, h: 3.2}
      ],
      trees: [
        {x: 16, z: 20, r: 2.8, h: 7.6, style: 'pine'},
        {x: 28, z: 34, r: 3.0, h: 8.2, style: 'round'},
        {x: 40, z: 48, r: 2.7, h: 7.2, style: 'pine'},
        {x: -50, z: 42, r: 2.6, h: 6.8, style: 'round'},
        {x: -48, z: -14, r: 2.8, h: 7.4, style: 'pine'},
        {x: -28, z: -56, r: 2.5, h: 6.4, style: 'round'}
      ],
      defaultWind: {speed: 4.4, angle: -1.3}
    },
    {
      id: 'h6',
      number: 6,
      course: 'classic',
      name: 'อ่าวสองทาง',
      inspiration: 'Pebble Beach #18',
      realYards: 543,
      gameYards: 195,
      par: 4,
      maxStrokes: 8,
      bounds: {minX: -68, maxX: 66, minZ: -102, maxZ: 98},
      waterLevel: -1.0,
      tee: {x: 32, z: 78},
      cup: {x: -26, z: -76},
      teeBox: {type: 'rect', x: 32, z: 78, w: 12, d: 8, rot: 0.12},
      fairways: [
        {type: 'capsule', x1: 32, z1: 78, x2: 24, z2: 8, r: 14},
        {type: 'capsule', x1: 24, z1: 8, x2: -20, z2: -66, r: 13.5},
        {type: 'ellipse', x: -2, z: 30, rx: 9.5, rz: 9, rot: 0}
      ],
      green: {type: 'ellipse', x: -26, z: -76, rx: 12.5, rz: 10, rot: 0.3},
      bunkers: [
        {type: 'ellipse', x: -40, z: -68, rx: 6.2, rz: 7.2, rot: 0.25},
        {type: 'ellipse', x: -4, z: -28, rx: 6.0, rz: 9.5, rot: 0.45},
        {type: 'ellipse', x: 38, z: -26, rx: 6.0, rz: 5.2, rot: -0.2}
      ],
      waters: [
        {type: 'capsule', x1: -42, z1: 96, x2: -34, z2: 8, r: 22},
        {type: 'capsule', x1: -34, z1: 8, x2: -66, z2: -76, r: 20}
      ],
      bridges: [],
      walls: [],
      bumpers: [
        {x: 22, z: 12, r: 2.4, bounce: 1.45},
        {x: 6, z: -18, r: 2.3, bounce: 1.45}
      ],
      mudPatches: [
        {type: 'ellipse', x: 14, z: -36, rx: 6.2, rz: 4.5, rot: 0.4}
      ],
      boostPads: [],
      fans: [],
      portals: [
        {ax: -2, az: 30, bx: -12, bz: -54, r: 2.6, color: '#38bdf8', exitAngleB: -0.45}
      ],
      windmills: [],
      movingWalls: [],
      hills: [
        {x: 32, z: 78, rx: 22, rz: 20, h: 1.8},
        {x: 30, z: 8, rx: 22, rz: 28, h: 2.2},
        {x: -26, z: -76, rx: 16, rz: 15, h: 1.0}
      ],
      trees: [
        {x: 50, z: 48, r: 2.8, h: 7.4, style: 'round'},
        {x: 48, z: 12, r: 2.7, h: 7.2, style: 'pine'},
        {x: 26, z: -22, r: 2.9, h: 7.8, style: 'round'},
        {x: 4, z: -52, r: 2.7, h: 7.2, style: 'round'},
        {x: 24, z: -70, r: 2.6, h: 6.8, style: 'pine'},
        {x: -14, z: -90, r: 2.7, h: 7.2, style: 'round'}
      ],
      defaultWind: {speed: 4.8, angle: 1.45}
    },

    // --- COURSE 3: PRO (Twilight Coast · Par 12) ---
    {
      id: 'h7',
      number: 7,
      course: 'pro',
      name: 'เกาะกลางน้ำ',
      inspiration: 'TPC Sawgrass #17',
      realYards: 137,
      gameYards: 115,
      par: 3,
      maxStrokes: 6,
      islandMode: 'archipelago',
      bounds: {minX: -50, maxX: 50, minZ: -78, maxZ: 78},
      waterLevel: -0.9,
      tee: {x: 0, z: 58},
      cup: {x: 2, z: -57},
      teeBox: {type: 'rect', x: 0, z: 58, w: 12, d: 8, rot: 0},
      landIslands: [
        {type: 'ellipse', x: 0, z: 58, rx: 17, rz: 13, rot: 0},
        {type: 'ellipse', x: -4, z: 4, rx: 18, rz: 15, rot: 0.14},
        {type: 'ellipse', x: 0, z: -56, rx: 17.5, rz: 14, rot: -0.12}
      ],
      fairways: [
        {type: 'ellipse', x: 0, z: 58, rx: 13, rz: 9, rot: 0},
        {type: 'ellipse', x: -4, z: 4, rx: 14.5, rz: 11.5, rot: 0.14},
        {type: 'ellipse', x: 0, z: -56, rx: 14.5, rz: 11, rot: -0.12}
      ],
      green: {type: 'ellipse', x: 1, z: -56.5, rx: 12.2, rz: 9.5, rot: -0.12},
      bunkers: [
        {type: 'ellipse', x: -9.5, z: -63, rx: 4.6, rz: 3.4, rot: -0.35}
      ],
      waters: [],
      bridges: [
        {type: 'rect', x: -2, z: 31, w: 6.2, d: 34, rot: -0.06, archH: 1.5},
        {type: 'rect', x: 25, z: -56, w: 20, d: 4.8, rot: 0, archH: 1.0}
      ],
      walls: [
        {x1: -11, z1: -43.5, x2: 11, z2: -43.5, h: 0.9, kind: 'wood'}
      ],
      bumpers: [
        {x: -10, z: 5, r: 2.2, bounce: 1.45},
        {x: 3, z: -2, r: 2.2, bounce: 1.45}
      ],
      mudPatches: [],
      boostPads: [
        {type: 'rect', x: -3, z: 6, w: 5.6, d: 11, rot: 0.08, dirAngle: 0.08, power: 27, lift: 10}
      ],
      fans: [
        {x: -15, z: -56, angle: Math.PI * 0.5, range: 32, width: 16, strength: 13.5}
      ],
      portals: [],
      windmills: [],
      movingWalls: [],
      hills: [
        {x: 0, z: 58, rx: 15, rz: 12, h: 1.6},
        {x: -4, z: 4, rx: 16, rz: 13, h: 1.4},
        {x: 0, z: -56, rx: 15, rz: 12, h: 1.0}
      ],
      trees: [
        {x: -12, z: 65, r: 2.2, h: 6.0, style: 'pine'},
        {x: 12, z: 65, r: 2.3, h: 6.4, style: 'round'},
        {x: -15, z: 10, r: 2.0, h: 5.4, style: 'pine'}
      ],
      defaultWind: {speed: 5.2, angle: 0.85}
    },
    {
      id: 'h8',
      number: 8,
      course: 'pro',
      name: 'สแตมป์หลุมทราย',
      inspiration: 'Royal Troon #8',
      realYards: 123,
      gameYards: 158,
      par: 4,
      maxStrokes: 8,
      bounds: {minX: -48, maxX: 48, minZ: -94, maxZ: 92},
      waterLevel: -1.1,
      tee: {x: 0, z: 76},
      cup: {x: 0, z: -76},
      teeBox: {type: 'rect', x: 0, z: 76, w: 12, d: 8, rot: 0},
      fairways: [
        {type: 'capsule', x1: 0, z1: 76, x2: 0, z2: -58, r: 11.2}
      ],
      green: {type: 'ellipse', x: 0, z: -76, rx: 8.6, rz: 10.8, rot: 0},
      bunkers: [
        {type: 'ellipse', x: -13.5, z: -76, rx: 5.2, rz: 8.0, rot: 0.08},
        {type: 'ellipse', x: 13.2, z: -69, rx: 5.0, rz: 6.0, rot: -0.15},
        {type: 'ellipse', x: 12.2, z: -83, rx: 4.8, rz: 4.6, rot: 0.2},
        {type: 'ellipse', x: -11.5, z: -60, rx: 5.0, rz: 4.4, rot: -0.25},
        {type: 'ellipse', x: 12, z: 8, rx: 5.2, rz: 7.0, rot: 0.1}
      ],
      waters: [],
      bridges: [],
      walls: [],
      bumpers: [],
      mudPatches: [
        {type: 'ellipse', x: -9.5, z: -12, rx: 5.2, rz: 6.5, rot: -0.12}
      ],
      boostPads: [],
      fans: [],
      portals: [],
      windmills: [],
      movingWalls: [
        {x1: -11, z1: 24, x2: 11, z2: 24, halfLen: 5.2, thickness: 1.0, h: 3.3, period: 3.0, phase: 0},
        {x1: -11, z1: -34, x2: 11, z2: -34, halfLen: 5.2, thickness: 1.0, h: 3.3, period: 3.0, phase: 0.5}
      ],
      hills: [
        {x: 0, z: 76, rx: 24, rz: 20, h: 3.2},
        {x: 0, z: 10, rx: 26, rz: 24, h: -0.5},
        {x: 0, z: -76, rx: 22, rz: 18, h: 1.8},
        {x: -28, z: -76, rx: 16, rz: 22, h: 3.8},
        {x: 28, z: -76, rx: 16, rz: 22, h: 3.4}
      ],
      trees: [
        {x: -30, z: 54, r: 2.5, h: 6.6, style: 'pine'},
        {x: 30, z: 54, r: 2.6, h: 7.0, style: 'pine'},
        {x: -30, z: 12, r: 2.7, h: 7.2, style: 'round'},
        {x: 30, z: 12, r: 2.6, h: 6.8, style: 'pine'},
        {x: -28, z: -36, r: 2.6, h: 7.0, style: 'round'},
        {x: 28, z: -36, r: 2.7, h: 7.4, style: 'pine'},
        {x: -28, z: -84, r: 2.8, h: 7.6, style: 'pine'},
        {x: 28, z: -84, r: 2.7, h: 7.4, style: 'round'}
      ],
      defaultWind: {speed: 5.8, angle: -1.55}
    },
    {
      id: 'h9',
      number: 9,
      course: 'pro',
      name: 'ราชาสองโค้ง',
      inspiration: 'Augusta National #13',
      realYards: 545,
      gameYards: 265,
      par: 5,
      maxStrokes: 10,
      bounds: {minX: -82, maxX: 80, minZ: -124, maxZ: 120},
      waterLevel: -1.0,
      tee: {x: 42, z: 98},
      cup: {x: -36, z: -98},
      teeBox: {type: 'rect', x: 42, z: 98, w: 13, d: 8, rot: 0.12},
      fairways: [
        {type: 'capsule', x1: 42, z1: 98, x2: 30, z2: 18, r: 15.5},
        {type: 'capsule', x1: 30, z1: 18, x2: -14, z2: -36, r: 15},
        {type: 'ellipse', x: -34, z: -94, rx: 24, rz: 18, rot: 0.22}
      ],
      green: {type: 'ellipse', x: -36, z: -98, rx: 14.5, rz: 10.5, rot: 0.22},
      bunkers: [
        {type: 'ellipse', x: 48, z: 22, rx: 6.8, rz: 8.2, rot: -0.15},
        {type: 'ellipse', x: -52, z: -102, rx: 6.2, rz: 5.4, rot: 0.2},
        {type: 'ellipse', x: -36, z: -112, rx: 7.2, rz: 4.4, rot: 0.1},
        {type: 'ellipse', x: -18, z: -104, rx: 6.0, rz: 5.0, rot: -0.25},
        {type: 'ellipse', x: -52, z: -86, rx: 5.8, rz: 4.8, rot: 0.35}
      ],
      waters: [
        {type: 'capsule', x1: -16, z1: 90, x2: -28, z2: -6, r: 10.5},
        {type: 'capsule', x1: -28, z1: -6, x2: -66, z2: -68, r: 9.5},
        {type: 'capsule', x1: -68, z1: -70, x2: 24, z2: -68, r: 8.5}
      ],
      bridges: [
        {type: 'rect', x: 6, z: -69, w: 7.0, d: 24, rot: 0, archH: 1.55}
      ],
      walls: [],
      bumpers: [
        {x: -24, z: -84, r: 2.3, bounce: 1.45},
        {x: -44, z: -88, r: 2.3, bounce: 1.45}
      ],
      mudPatches: [
        {type: 'ellipse', x: -16, z: -92, rx: 5.5, rz: 4.5, rot: 0.2}
      ],
      boostPads: [],
      fans: [
        {x: -22, z: -18, angle: Math.PI * 0.5, range: 46, width: 20, strength: 15}
      ],
      portals: [
        {ax: 16, az: 24, bx: -14, bz: -82, r: 2.6, color: '#a78bfa', exitAngleB: -0.8}
      ],
      windmills: [
        {x: 34, z: 54, rot: 0.12, width: 11, depth: 3.6, passWidth: 4.2, h: 7.4, period: 4.0, phase: 0.2}
      ],
      movingWalls: [],
      hills: [
        {x: 42, z: 98, rx: 26, rz: 22, h: 2.4},
        {x: 32, z: 18, rx: 28, rz: 28, h: 1.8},
        {x: -36, z: -102, rx: 24, rz: 16, h: 2.0},
        {x: -34, z: -92, rx: 18, rz: 14, h: 0.9}
      ],
      trees: [
        {x: 62, z: 68, r: 3.0, h: 8.4, style: 'pine'},
        {x: 64, z: 28, r: 2.8, h: 7.8, style: 'round'},
        {x: 48, z: -14, r: 2.9, h: 8.0, style: 'pine'},
        {x: 24, z: -38, r: 2.7, h: 7.4, style: 'round'},
        {x: 42, z: -76, r: 2.8, h: 7.8, style: 'pine'},
        {x: -44, z: 58, r: 3.0, h: 8.6, style: 'pine'},
        {x: -54, z: 16, r: 2.9, h: 8.0, style: 'round'},
        {x: -66, z: -28, r: 2.8, h: 7.8, style: 'pine'},
        {x: -66, z: -104, r: 2.9, h: 8.2, style: 'pine'},
        {x: -14, z: -116, r: 2.7, h: 7.4, style: 'round'}
      ],
      defaultWind: {speed: 5.0, angle: 0.7}
    },

    // --- COURSE 4: MASTER (Sakura Mist · NEW! · Par 12) ---
    {
      id: 'h10',
      number: 10,
      course: 'master',
      name: 'ช่องแคบกังหัน',
      inspiration: 'Walkabout Mini Golf',
      realYards: 185,
      gameYards: 118,
      par: 3,
      maxStrokes: 6,
      islandMode: 'archipelago',
      bounds: {minX: -52, maxX: 52, minZ: -80, maxZ: 80},
      waterLevel: -0.9,
      tee: {x: 0, z: 60},
      cup: {x: 0, z: -58},
      teeBox: {type: 'rect', x: 0, z: 60, w: 12, d: 8, rot: 0},
      landIslands: [
        {type: 'ellipse', x: 0, z: 60, rx: 18, rz: 14, rot: 0},
        {type: 'ellipse', x: 0, z: 0, rx: 16, rz: 14, rot: 0},
        {type: 'ellipse', x: 26, z: 8, rx: 11, rz: 12, rot: -0.15},
        {type: 'ellipse', x: 0, z: -58, rx: 18, rz: 14, rot: 0}
      ],
      fairways: [
        {type: 'ellipse', x: 0, z: 60, rx: 14, rz: 10, rot: 0},
        {type: 'ellipse', x: 0, z: 0, rx: 12.5, rz: 10.5, rot: 0},
        {type: 'ellipse', x: 26, z: 8, rx: 8, rz: 9, rot: -0.15},
        {type: 'ellipse', x: 0, z: -58, rx: 15, rz: 11.5, rot: 0}
      ],
      green: {type: 'ellipse', x: 0, z: -58, rx: 12, rz: 9.5, rot: 0},
      bunkers: [
        {type: 'ellipse', x: -11, z: -62, rx: 4.5, rz: 3.8, rot: 0.2},
        {type: 'ellipse', x: 11, z: -62, rx: 4.5, rz: 3.8, rot: -0.2}
      ],
      waters: [],
      bridges: [
        {type: 'rect', x: 0, z: 30, w: 6.8, d: 36, rot: 0, archH: 1.65},
        {type: 'rect', x: 0, z: -29, w: 6.8, d: 36, rot: 0, archH: 1.65}
      ],
      walls: [],
      bumpers: [
        {x: -7, z: -50, r: 2.1, bounce: 1.42},
        {x: 7, z: -50, r: 2.1, bounce: 1.42}
      ],
      mudPatches: [],
      boostPads: [
        {type: 'rect', x: 26, z: 8, w: 5.8, d: 12, rot: -0.36, dirAngle: -0.36, power: 29, lift: 13}
      ],
      fans: [],
      portals: [],
      windmills: [
        {x: 0, z: 0, rot: 0, width: 10.8, depth: 3.5, passWidth: 4.0, h: 7.4, period: 3.6, phase: 0}
      ],
      movingWalls: [],
      hills: [
        {x: 0, z: 60, rx: 16, rz: 12, h: 1.8},
        {x: 0, z: 0, rx: 14, rz: 12, h: 1.6},
        {x: 26, z: 8, rx: 10, rz: 10, h: 2.1},
        {x: 0, z: -58, rx: 16, rz: 13, h: 1.4}
      ],
      trees: [
        {x: -13, z: 66, r: 2.4, h: 6.4, style: 'round'},
        {x: 13, z: 66, r: 2.5, h: 6.6, style: 'round'},
        {x: -11, z: -6, r: 2.2, h: 5.8, style: 'round'},
        {x: 33, z: 12, r: 2.2, h: 6.0, style: 'round'},
        {x: 0, z: -69, r: 2.5, h: 6.6, style: 'round'}
      ],
      defaultWind: {speed: 3.2, angle: 1.2}
    },
    {
      id: 'h11',
      number: 11,
      course: 'master',
      name: 'เขาวงกตพอร์ทัล',
      inspiration: 'Wonderputt / Stickman Golf',
      realYards: 460,
      gameYards: 192,
      par: 4,
      maxStrokes: 8,
      islandMode: 'archipelago',
      bounds: {minX: -66, maxX: 66, minZ: -102, maxZ: 100},
      waterLevel: -0.9,
      tee: {x: -30, z: 78},
      cup: {x: 32, z: -76},
      teeBox: {type: 'rect', x: -30, z: 78, w: 12, d: 8, rot: 0},
      landIslands: [
        {type: 'ellipse', x: -24, z: 54, rx: 28, rz: 36, rot: 0.08},
        {type: 'ellipse', x: -32, z: -28, rx: 22, rz: 28, rot: -0.1},
        {type: 'ellipse', x: 30, z: -50, rx: 26, rz: 42, rot: 0.08}
      ],
      fairways: [
        {type: 'capsule', x1: -30, z1: 74, x2: -20, z2: 32, r: 12},
        {type: 'ellipse', x: -32, z: -28, rx: 16, rz: 22, rot: -0.1},
        {type: 'capsule', x1: 28, z1: -22, x2: 32, z2: -74, r: 12.5}
      ],
      green: {type: 'ellipse', x: 32, z: -76, rx: 13, rz: 10.5, rot: 0},
      bunkers: [
        {type: 'ellipse', x: 16, z: -74, rx: 5.5, rz: 6.2, rot: 0.2},
        {type: 'ellipse', x: 46, z: -74, rx: 5.2, rz: 5.8, rot: -0.15},
        {type: 'ellipse', x: -40, z: 36, rx: 5.8, rz: 5.0, rot: -0.2}
      ],
      waters: [],
      bridges: [],
      walls: [
        {x1: 12, z1: -92, x2: 50, z2: -90, h: 2.6, kind: 'stone'}
      ],
      bumpers: [
        {x: -24, z: 46, r: 2.4, bounce: 1.48},
        {x: 24, z: -38, r: 2.3, bounce: 1.45},
        {x: 38, z: -48, r: 2.3, bounce: 1.45}
      ],
      mudPatches: [
        {type: 'ellipse', x: -32, z: -12, rx: 6.0, rz: 4.5, rot: 0.15}
      ],
      boostPads: [],
      fans: [],
      portals: [
        // Safe route portal (Blue): South-West island -> Mid-West island
        {ax: -34, az: 26, bx: -32, bz: -36, r: 2.8, color: '#38bdf8', exitAngleB: 0.65},
        // Bold shortcut portal (Pink/Coral): Edge of South-West -> East green island!
        {ax: -6, az: 38, bx: 28, bz: -18, r: 2.6, color: '#fb7185', exitAngleB: 0.08}
      ],
      windmills: [],
      movingWalls: [
        {x1: 18, z1: -60, x2: 44, z2: -60, halfLen: 5.5, thickness: 1.0, h: 3.3, period: 3.2, phase: 0.25}
      ],
      hills: [
        {x: -24, z: 54, rx: 24, rz: 30, h: 2.2},
        {x: -32, z: -28, rx: 18, rz: 22, h: 2.8},
        {x: 30, z: -50, rx: 22, rz: 36, h: 1.6}
      ],
      trees: [
        {x: -44, z: 74, r: 2.7, h: 7.0, style: 'round'},
        {x: -6, z: 70, r: 2.5, h: 6.6, style: 'round'},
        {x: -46, z: -34, r: 2.6, h: 6.8, style: 'round'},
        {x: 48, z: -24, r: 2.7, h: 7.2, style: 'round'},
        {x: 14, z: -22, r: 2.4, h: 6.4, style: 'round'},
        {x: 48, z: -86, r: 2.6, h: 6.8, style: 'round'}
      ],
      defaultWind: {speed: 3.6, angle: -0.7}
    },
    {
      id: 'h12',
      number: 12,
      course: 'master',
      name: 'สวนลอยฟ้ามาสเตอร์',
      inspiration: 'Golf With Your Friends',
      realYards: 620,
      gameYards: 285,
      par: 5,
      maxStrokes: 10,
      islandMode: 'archipelago',
      bounds: {minX: -84, maxX: 84, minZ: -134, maxZ: 132},
      waterLevel: -0.9,
      tee: {x: -38, z: 108},
      cup: {x: 34, z: -108},
      teeBox: {type: 'rect', x: -38, z: 108, w: 13, d: 8, rot: -0.15},
      landIslands: [
        {type: 'ellipse', x: -34, z: 86, rx: 26, rz: 34, rot: -0.12},
        {type: 'ellipse', x: -6, z: 6, rx: 32, rz: 34, rot: 0.15},
        {type: 'ellipse', x: 34, z: -92, rx: 28, rz: 34, rot: -0.1}
      ],
      fairways: [
        {type: 'capsule', x1: -36, z1: 102, x2: -28, z2: 64, r: 12},
        {type: 'capsule', x1: -16, z1: 22, x2: 8, z2: -14, r: 14.5},
        {type: 'capsule', x1: 26, z1: -70, x2: 34, z2: -106, r: 13}
      ],
      green: {type: 'ellipse', x: 34, z: -108, rx: 13.5, rz: 10.5, rot: -0.1},
      bunkers: [
        {type: 'ellipse', x: 18, z: -108, rx: 5.8, rz: 6.4, rot: 0.2},
        {type: 'ellipse', x: 50, z: -106, rx: 5.5, rz: 6.0, rot: -0.2},
        {type: 'ellipse', x: -24, z: -4, rx: 6.4, rz: 5.8, rot: -0.25},
        {type: 'ellipse', x: 16, z: 12, rx: 6.0, rz: 5.2, rot: 0.3}
      ],
      waters: [],
      bridges: [
        {type: 'rect', x: -22, z: 46, w: 7.0, d: 34, rot: 0.25, archH: 1.7},
        {type: 'rect', x: 16, z: -45, w: 7.0, d: 52, rot: 0.34, archH: 1.8}
      ],
      walls: [],
      bumpers: [
        {x: -14, z: 12, r: 2.4, bounce: 1.48},
        {x: 6, z: -6, r: 2.4, bounce: 1.48}
      ],
      mudPatches: [
        {type: 'ellipse', x: 24, z: -78, rx: 6.2, rz: 4.5, rot: 0.2}
      ],
      boostPads: [
        {type: 'rect', x: -30, z: 76, w: 5.8, d: 12, rot: 0.28, dirAngle: 0.28, power: 28, lift: 10},
        {type: 'rect', x: 4, z: -10, w: 5.8, d: 12, rot: 0.34, dirAngle: 0.34, power: 28, lift: 11}
      ],
      fans: [
        {x: -30, z: 6, angle: Math.PI * 0.5, range: 52, width: 22, strength: 16}
      ],
      portals: [],
      windmills: [
        {x: -6, z: 8, rot: 0.35, width: 11.4, depth: 3.6, passWidth: 4.2, h: 7.4, period: 3.8, phase: 0.1}
      ],
      movingWalls: [
        {x1: 20, z1: -92, x2: 48, z2: -92, halfLen: 5.8, thickness: 1.0, h: 3.4, period: 3.2, phase: 0}
      ],
      hills: [
        {x: -34, z: 86, rx: 24, rz: 30, h: 2.2},
        {x: -6, z: 6, rx: 28, rz: 30, h: 2.8},
        {x: 34, z: -96, rx: 26, rz: 30, h: 3.4}
      ],
      trees: [
        {x: -54, z: 98, r: 2.8, h: 7.4, style: 'round'},
        {x: -16, z: 102, r: 2.6, h: 6.8, style: 'round'},
        {x: -32, z: 24, r: 2.8, h: 7.4, style: 'round'},
        {x: 20, z: 22, r: 2.7, h: 7.2, style: 'round'},
        {x: 54, z: -84, r: 2.9, h: 7.6, style: 'round'},
        {x: 16, z: -120, r: 2.7, h: 7.2, style: 'round'},
        {x: 52, z: -118, r: 2.8, h: 7.4, style: 'round'}
      ],
      defaultWind: {speed: 5.4, angle: -1.1}
    }
  ];

  const holeMap = Object.fromEntries(holes.map(h => [h.id, h]));

  const courses = [
    {id: 'beginner', name: 'มือใหม่ · 3 หลุม', subtitle: 'พาร์ 10 · ฝึกเล็ง หลบกันชนและแท่นเร่ง', holeIds: ['h1', 'h2', 'h3']},
    {id: 'classic', name: 'คลาสสิก · 3 หลุม', subtitle: 'พาร์ 11 · กังหันลม พัดลม กำแพงเลื่อน และวาร์ป', holeIds: ['h4', 'h5', 'h6']},
    {id: 'pro', name: 'โปร · 3 หลุม', subtitle: 'พาร์ 12 · 3 เกาะกลางน้ำ สนามแคบ และหลุมบอส 265 หลา', holeIds: ['h7', 'h8', 'h9']},
    {id: 'master', name: 'มาสเตอร์ · 3 หลุม', subtitle: 'พาร์ 12 · ซากุระลอยฟ้า สะพานโค้ง พอร์ทัลคู่ และหลุม 285 หลา', holeIds: ['h10', 'h11', 'h12']},
    {id: 'full12', name: 'ครบ 12 หลุม', subtitle: 'พาร์ 45 · แชมเปียนชิปครบทั้ง 4 คอร์ส', holeIds: holes.map(h => h.id)},
    {id: 'single', name: 'เลือกหลุมเดี่ยว', subtitle: 'ซ้อมหรือดวลสั้น 1 หลุม', holeIds: ['h1']}
  ];

  const windModes = [
    {id: 'auto', name: 'ตามด่าน'},
    {id: 'off', name: 'ปิดลม'},
    {id: 'strong', name: 'ลมแรง'}
  ];

  const turnOrders = [
    {id: 'furthest', name: 'ไกลหลุมสุดตีก่อน'},
    {id: 'round', name: 'วนตามลำดับ'}
  ];

  const playerColors = [
    '#ffffff', '#fde047', '#fb7185', '#38bdf8',
    '#4ade80', '#c084fc', '#fb923c', '#2dd4bf'
  ];

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function shapeSdf(shape, x, z) {
    if (!shape) return 1e6;
    if (shape.type === 'ellipse') {
      const dx = x - shape.x, dz = z - shape.z;
      const rot = shape.rot || 0;
      const c = Math.cos(-rot), s = Math.sin(-rot);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const nx = lx / shape.rx, nz = lz / shape.rz;
      const len = Math.hypot(nx, nz);
      const avgR = (shape.rx + shape.rz) * 0.5;
      return (len - 1) * avgR;
    }
    if (shape.type === 'rect') {
      const dx = x - shape.x, dz = z - shape.z;
      const rot = shape.rot || 0;
      const c = Math.cos(-rot), s = Math.sin(-rot);
      const lx = Math.abs(dx * c - dz * s) - shape.w * 0.5;
      const lz = Math.abs(dx * s + dz * c) - shape.d * 0.5;
      return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0);
    }
    if (shape.type === 'capsule') {
      const vx = shape.x2 - shape.x1, vz = shape.z2 - shape.z1;
      const len2 = vx * vx + vz * vz || 1;
      const t = clamp(((x - shape.x1) * vx + (z - shape.z1) * vz) / len2, 0, 1);
      const px = shape.x1 + vx * t, pz = shape.z1 + vz * t;
      return Math.hypot(x - px, z - pz) - shape.r;
    }
    return 1e6;
  }

  function inShape(shape, x, z) {
    return shapeSdf(shape, x, z) <= 0;
  }

  function minSdf(list, x, z) {
    let best = 1e6;
    for (let i = 0; i < list.length; i++) {
      const d = shapeSdf(list[i], x, z);
      if (d < best) best = d;
    }
    return best;
  }

  function inBounds(hole, x, z) {
    const b = hole.bounds;
    return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
  }

  function surfaceAt(hole, x, z) {
    if (!inBounds(hole, x, z)) return 'ob';
    if (hole.bridges && hole.bridges.some(b => inShape(b, x, z))) return 'bridge';
    if (hole.islandMode === 'archipelago') {
      const onLand = hole.landIslands.some(s => inShape(s, x, z));
      if (!onLand) return 'water';
    }
    if (hole.waters && hole.waters.some(w => inShape(w, x, z))) return 'water';
    if (hole.mudPatches && hole.mudPatches.some(m => inShape(m, x, z))) return 'mud';
    if (hole.bunkers && hole.bunkers.some(b => inShape(b, x, z))) return 'bunker';
    if (inShape(hole.green, x, z)) return 'green';
    if (inShape(hole.teeBox, x, z)) return 'tee';
    if (hole.fairways && hole.fairways.some(f => inShape(f, x, z))) return 'fairway';
    return 'rough';
  }

  // Terrain elevation WITHOUT bridge override (used by 3D heightfield so creeks stay carved cleanly under bridges!)
  function terrainElevationAt(hole, x, z) {
    let h = 0.6;
    if (hole.hills) {
      for (let i = 0; i < hole.hills.length; i++) {
        const m = hole.hills[i];
        const dx = (x - m.x) / m.rx;
        const dz = (z - m.z) / m.rz;
        const d2 = dx * dx + dz * dz;
        if (d2 < 3.6) h += m.h * Math.exp(-d2 * 1.15);
      }
    }
    if (hole.islandMode === 'archipelago') {
      const dLand = minSdf(hole.landIslands, x, z);
      if (dLand > -2.5) {
        const t = clamp((dLand + 2.5) / 5.0, 0, 1);
        const s = t * t * (3 - 2 * t);
        h = h * (1 - s) + (hole.waterLevel - 1.4) * s;
      }
    }
    if (hole.waters && hole.waters.length) {
      const dw = minSdf(hole.waters, x, z);
      if (dw < 2.2) {
        const t = clamp((2.2 - dw) / 4.2, 0, 1);
        const s = t * t * (3 - 2 * t);
        h = h * (1 - s) + (hole.waterLevel - 1.35) * s;
      }
    }
    if (hole.bunkers && hole.bunkers.length) {
      const db = minSdf(hole.bunkers, x, z);
      if (db < 1.2) {
        const t = clamp((1.2 - db) / 2.8, 0, 1);
        h -= 0.72 * t * t * (3 - 2 * t);
      }
    }
    if (hole.mudPatches && hole.mudPatches.length) {
      const dm = minSdf(hole.mudPatches, x, z);
      if (dm < 0.9) {
        const t = clamp((0.9 - dm) / 2.0, 0, 1);
        h -= 0.28 * t * t * (3 - 2 * t);
      }
    }
    return h;
  }

  // Shared bank-anchored arched bridge deck math (samples full span x width so deck NEVER sinks into hills!)
  function bridgeGeom(hole, br) {
    const rot = br.rot || 0;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const longAlongZ = br.d >= br.w;
    const span = longAlongZ ? br.d : br.w;
    const width = longAlongZ ? br.w : br.d;
    const toWorld = (across, along) => {
      const lx = longAlongZ ? across : along;
      const lz = longAlongZ ? along : across;
      return {x: br.x + lx * cs - lz * sn, z: br.z + lx * sn + lz * cs};
    };
    const p0 = toWorld(0, -span * 0.5);
    const p1 = toWorld(0, span * 0.5);
    const minDeck = hole.waterLevel + 1.55;
    const raw0 = Math.max(
      terrainElevationAt(hole, p0.x, p0.z),
      terrainElevationAt(hole, toWorld(-width * 0.5, -span * 0.5).x, toWorld(-width * 0.5, -span * 0.5).z),
      terrainElevationAt(hole, toWorld(width * 0.5, -span * 0.5).x, toWorld(width * 0.5, -span * 0.5).z)
    );
    const raw1 = Math.max(
      terrainElevationAt(hole, p1.x, p1.z),
      terrainElevationAt(hole, toWorld(-width * 0.5, span * 0.5).x, toWorld(-width * 0.5, span * 0.5).z),
      terrainElevationAt(hole, toWorld(width * 0.5, span * 0.5).x, toWorld(width * 0.5, span * 0.5).z)
    );
    const b0 = raw0 > hole.waterLevel ? raw0 + 0.32 : minDeck;
    const b1 = raw1 > hole.waterLevel ? raw1 + 0.32 : minDeck;
    let y0 = Math.max(minDeck, raw0 > hole.waterLevel ? b0 : b1);
    let y1 = Math.max(minDeck, raw1 > hole.waterLevel ? b1 : b0);
    const archH = br.archH ?? (hole.islandMode === 'archipelago' ? 1.35 : 1.5);
    // Guarantee minimum +0.30 clearance over ANY hill shoulder anywhere along span x width!
    let extraLift = 0;
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const along = (t - 0.5) * span;
      const baseDeck = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * archH;
      for (let a = -1; a <= 1; a++) {
        const pt = toWorld(a * width * 0.5, along);
        const need = terrainElevationAt(hole, pt.x, pt.z) + 0.30 - baseDeck;
        if (need > extraLift) extraLift = need;
      }
    }
    y0 += extraLift;
    y1 += extraLift;
    return {rot, cs, sn, longAlongZ, span, width, y0, y1, archH, toWorld};
  }

  function bridgeDeckY(hole, br, t) {
    const g = bridgeGeom(hole, br);
    const ct = clamp(t, 0, 1);
    return g.y0 + (g.y1 - g.y0) * ct + Math.sin(ct * Math.PI) * g.archH;
  }

  function bridgeHeightAt(hole, br, x, z) {
    const g = bridgeGeom(hole, br);
    const dx = x - br.x, dz = z - br.z;
    const c = Math.cos(-g.rot), s = Math.sin(-g.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const along = g.longAlongZ ? lz : lx;
    const t = clamp(along / (g.span || 1) + 0.5, 0, 1);
    return g.y0 + (g.y1 - g.y0) * t + Math.sin(t * Math.PI) * g.archH;
  }

  function elevationAt(hole, x, z) {
    const h = terrainElevationAt(hole, x, z);
    if (hole.bridges && hole.bridges.length) {
      let best = h;
      for (let i = 0; i < hole.bridges.length; i++) {
        const br = hole.bridges[i];
        if (inShape(br, x, z)) {
          const bh = bridgeHeightAt(hole, br, x, z);
          if (bh > best) best = bh;
        }
      }
      return best;
    }
    return h;
  }

  function gradientAt(hole, x, z) {
    const eps = 0.6;
    const dhdx = (elevationAt(hole, x + eps, z) - elevationAt(hole, x - eps, z)) / (2 * eps);
    const dhdz = (elevationAt(hole, x, z + eps) - elevationAt(hole, x, z - eps)) / (2 * eps);
    return {dhdx, dhdz};
  }

  function terrainGradientAt(hole, x, z) {
    const eps = 0.6;
    const dhdx = (terrainElevationAt(hole, x + eps, z) - terrainElevationAt(hole, x - eps, z)) / (2 * eps);
    const dhdz = (terrainElevationAt(hole, x, z + eps) - terrainElevationAt(hole, x, z - eps)) / (2 * eps);
    return {dhdx, dhdz};
  }

  // Deterministic moving-trap state helpers (shared identically by physics AND 3D animation!)
  function windmillState(wm, t = 0) {
    const period = wm.period || 4.4;
    const phase = wm.phase || 0;
    const raw = ((t / period) + phase) % 1;
    const cycle = raw < 0 ? raw + 1 : raw;
    const bladeAngle = cycle * Math.PI * 2;
    // 4 blades at bladeAngle + k * PI/2; 0 rad points straight down blocking the center doorway.
    const blocked = Math.abs(Math.cos(bladeAngle * 2)) > 0.72;
    return {cycle, bladeAngle, blocked};
  }

  function movingWallSegment(mw, t = 0) {
    const period = mw.period || 3.2;
    const phase = mw.phase || 0;
    const u = 0.5 - 0.5 * Math.cos(Math.PI * 2 * ((t / period) + phase));
    const cx = mw.x1 + (mw.x2 - mw.x1) * u;
    const cz = mw.z1 + (mw.z2 - mw.z1) * u;
    const dx = mw.x2 - mw.x1, dz = mw.z2 - mw.z1;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const hl = mw.halfLen || 4.5;
    return {
      cx, cz, u, ux, uz,
      ax: cx - ux * hl, az: cz - uz * hl,
      bx: cx + ux * hl, bz: cz + uz * hl
    };
  }

  function angleToCup(hole, pos) {
    return Math.atan2(hole.cup.x - pos.x, -(hole.cup.z - pos.z));
  }

  function distanceToCup(hole, pos) {
    return Math.hypot(hole.cup.x - pos.x, hole.cup.z - pos.z);
  }

  function defaultShotType(hole, pos) {
    return surfaceAt(hole, pos.x, pos.z) === 'green' ? 'putt' : 'loft';
  }

  function resolveWind(hole, windMode) {
    if (windMode === 'off') return {speed: 0, angle: 0};
    const base = hole.defaultWind || {speed: 0, angle: 0};
    if (windMode === 'strong') {
      const speed = base.speed > 0 ? round2(base.speed * 1.45) : 4.5;
      const angle = base.speed > 0 ? base.angle : 0.85;
      return {speed, angle};
    }
    return {speed: base.speed, angle: base.angle};
  }

  function getCourseHoles(courseId, singleHoleId = 'h1') {
    if (courseId === 'single') {
      return [holeMap[singleHoleId] ? singleHoleId : 'h1'];
    }
    if (courseId === 'full9') {
      return holes.slice(0, 9).map(h => h.id);
    }
    const found = courses.find(c => c.id === courseId) || courses[0];
    return [...found.holeIds];
  }

  function estimatePower(hole, pos, shotType = defaultShotType(hole, pos)) {
    const dist = distanceToCup(hole, pos);
    const lie = surfaceAt(hole, pos.x, pos.z);
    if (shotType === 'putt') {
      const decel = lie === 'green' ? 5.6 : lie === 'mud' ? 52 : lie === 'bunker' ? 32 : lie === 'rough' ? 18 : 11.2;
      const lieMult = lie === 'mud' ? 0.45 : lie === 'bunker' ? 0.62 : lie === 'rough' ? 0.84 : 1.0;
      const neededGreenDist = (dist * (decel / 5.6)) / (lieMult * lieMult);
      return clamp((neededGreenDist - 1.6) / 34.4, 0.06, 1);
    }
    const mult = lie === 'mud' ? 0.44 : lie === 'bunker' ? 0.56 : lie === 'rough' ? 0.72 : 1.0;
    const approxFull = 84 * mult * mult;
    return clamp(Math.sqrt(clamp(dist / Math.max(10, approxFull), 0, 1)), 0.12, 1);
  }

  function scoreName(strokes, par) {
    if (strokes === 1) return {en: 'Hole-in-One!', th: 'โฮลอินวัน!', tone: 'ace'};
    const diff = strokes - par;
    if (diff <= -3) return {en: 'Albatross', th: 'อัลบาทรอส', tone: 'eagle'};
    if (diff === -2) return {en: 'Eagle', th: 'อีเกิล', tone: 'eagle'};
    if (diff === -1) return {en: 'Birdie', th: 'เบอร์ดี้', tone: 'birdie'};
    if (diff === 0) return {en: 'Par', th: 'พาร์', tone: 'par'};
    if (diff === 1) return {en: 'Bogey', th: 'โบกี้', tone: 'bogey'};
    if (diff === 2) return {en: 'Double Bogey', th: 'ดับเบิลโบกี้', tone: 'over'};
    return {en: '+' + diff, th: 'เกินพาร์ ' + diff, tone: 'over'};
  }

  function formatRelative(diff) {
    if (diff === 0) return 'E';
    return diff > 0 ? '+' + diff : String(diff);
  }

  function collideSegment(x, z, vx, vz, w, extraRad = 0.65) {
    const sx = w.x2 - w.x1, sz = w.z2 - w.z1;
    const len2 = sx * sx + sz * sz || 1;
    const t = clamp(((x - w.x1) * sx + (z - w.z1) * sz) / len2, 0, 1);
    const px = w.x1 + sx * t, pz = w.z1 + sz * t;
    const dx = x - px, dz = z - pz;
    const dist = Math.hypot(dx, dz);
    const minDist = BALL_RADIUS + extraRad;
    if (dist > 0 && dist < minDist) {
      const nx = dx / dist, nz = dz / dist;
      const vn = vx * nx + vz * nz;
      if (vn < 0) {
        vx -= 1.62 * vn * nx;
        vz -= 1.62 * vn * nz;
        vx *= 0.85;
        vz *= 0.85;
      }
      x = px + nx * (minDist + 0.02);
      z = pz + nz * (minDist + 0.02);
      return {hit: true, x, z, vx, vz};
    }
    return {hit: false, x, z, vx, vz};
  }

  function simulateShot(holeOrId, startPos, angle, power, wind = {speed: 0, angle: 0}, shotType, shotTime = 0) {
    const hole = typeof holeOrId === 'string' ? holeMap[holeOrId] : holeOrId;
    const start = {x: round2(startPos.x), z: round2(startPos.z)};
    const pwr = clamp(Number(power) || 0.1, 0.05, 1);
    const ang = Number(angle) || 0;
    const baseTime = Number.isFinite(Number(shotTime)) ? Number(shotTime) : 0;
    const lie = surfaceAt(hole, start.x, start.z);
    const mode = shotType === 'putt' || shotType === 'loft' ? shotType : defaultShotType(hole, start);

    const dirX = Math.sin(ang);
    const dirZ = -Math.cos(ang);

    let x = start.x, z = start.z;
    let y = elevationAt(hole, x, z);
    let vx, vy, vz;

    if (mode === 'putt') {
      const lieMult = lie === 'mud' ? 0.45 : lie === 'bunker' ? 0.62 : lie === 'rough' ? 0.84 : 1.0;
      const targetGreenDist = 1.6 + pwr * 34.4;
      const speed = Math.sqrt(2 * 5.6 * targetGreenDist) * lieMult;
      vx = dirX * speed;
      vz = dirZ * speed;
      vy = 0;
    } else {
      const lieMult = lie === 'mud' ? 0.44 : lie === 'bunker' ? 0.56 : lie === 'rough' ? 0.72 : 1.0;
      const speed = (8.5 + pwr * 37.5) * lieMult;
      const loftDeg = (lie === 'mud' ? 48 : lie === 'bunker' ? 46 : 33) + pwr * 6;
      const loft = loftDeg * Math.PI / 180;
      const horiz = speed * Math.cos(loft);
      vx = dirX * horiz;
      vz = dirZ * horiz;
      vy = speed * Math.sin(loft);
    }

    const windSpeed = Number(wind?.speed) || 0;
    const windAngle = Number(wind?.angle) || 0;
    const windAx = Math.sin(windAngle) * windSpeed * 0.52;
    const windAz = -Math.cos(windAngle) * windSpeed * 0.52;

    const frames = [{x: round2(x), y: round2(y), z: round2(z)}];
    const events = [];
    let outcome = 'landed';
    let penalty = 0;
    let restSteps = 0;
    let lipOutCooldown = 0;
    let bounces = 0;
    let boostCooldown = 0;
    let portalCooldown = 0;
    let bumperCooldown = 0;
    let mudLogged = false;
    let fanLogged = false;

    for (let step = 1; step <= MAX_STEPS; step++) {
      const tNow = baseTime + step * DT;
      const ground = elevationAt(hole, x, z);
      const airborne = mode !== 'putt' && (y > ground + 0.04 || vy > 0.2);

      if (boostCooldown > 0) boostCooldown--;
      if (portalCooldown > 0) portalCooldown--;
      if (bumperCooldown > 0) bumperCooldown--;

      // Localized Wind Fan Blower Zones (apply to both low flight and rolling!)
      if (hole.fans && hole.fans.length) {
        for (let i = 0; i < hole.fans.length; i++) {
          const f = hole.fans[i];
          const fx = Math.sin(f.angle), fz = -Math.cos(f.angle);
          const px = -fz, pz = fx;
          const dx = x - f.x, dz = z - f.z;
          const along = dx * fx + dz * fz;
          const across = dx * px + dz * pz;
          if (along >= 0 && along <= f.range && Math.abs(across) <= f.width * 0.5 && y <= ground + 8.5) {
            const falloff = 1 - (along / f.range) * 0.45;
            vx += fx * f.strength * falloff * DT;
            vz += fz * f.strength * falloff * DT;
            if (!fanLogged) {
              fanLogged = true;
              events.push({type: 'fan', frame: frames.length, x: round2(x), z: round2(z), angle: f.angle});
            }
          }
          // Fan pillar collision
          const fDist = Math.hypot(dx, dz);
          const fMin = 1.2 + BALL_RADIUS;
          if (fDist > 0 && fDist < fMin && y < ground + 4.2) {
            const nx = dx / fDist, nz = dz / fDist;
            const vn = vx * nx + vz * nz;
            if (vn < 0) {
              vx -= 1.6 * vn * nx;
              vz -= 1.6 * vn * nz;
              vx *= 0.8; vz *= 0.8;
            }
            x = f.x + nx * (fMin + 0.04);
            z = f.z + nz * (fMin + 0.04);
          }
        }
      }

      if (airborne) {
        vx += windAx * DT;
        vz += windAz * DT;
        vy -= GRAVITY * DT;
        vx *= 0.9985;
        vz *= 0.9985;
      } else {
        const surf = surfaceAt(hole, x, z);
        const {dhdx, dhdz} = gradientAt(hole, x, z);
        const slopeScale = surf === 'green' ? 7.8 : 9.8;
        const slopeAx = -dhdx * slopeScale;
        const slopeAz = -dhdz * slopeScale;
        const decel = surf === 'green' ? 5.6
          : surf === 'bridge' ? 9.2
          : surf === 'mud' ? 52.0
          : surf === 'bunker' ? 36.0
          : surf === 'rough' ? 19.0
          : 11.2;

        vx += slopeAx * DT;
        vz += slopeAz * DT;

        const speed = Math.hypot(vx, vz);
        const slopePull = Math.hypot(slopeAx, slopeAz);
        if (speed < 0.72 && slopePull < decel * 0.92) {
          vx = 0;
          vz = 0;
        } else if (speed > 0.001) {
          const drop = decel * DT;
          const nextSpeed = Math.max(0, speed - drop);
          const scale = nextSpeed / speed;
          vx *= scale;
          vz *= scale;
        }
        if (surf === 'mud' && !mudLogged && step > 4) {
          mudLogged = true;
          events.push({type: 'mud', frame: frames.length, x: round2(x), z: round2(z)});
        }
      }

      x += vx * DT;
      z += vz * DT;
      y += vy * DT;

      // Tree collisions
      if (hole.trees) {
        for (let i = 0; i < hole.trees.length; i++) {
          const t = hole.trees[i];
          const base = terrainElevationAt(hole, t.x, t.z);
          if (y < base + t.h) {
            const rad = (y < base + t.h * 0.35 ? t.r * 0.35 : t.r * 0.82) + BALL_RADIUS;
            const dx = x - t.x, dz = z - t.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0 && dist < rad) {
              const nx = dx / dist, nz = dz / dist;
              const vn = vx * nx + vz * nz;
              if (vn < 0) {
                vx -= 1.45 * vn * nx;
                vz -= 1.45 * vn * nz;
                vx *= 0.62;
                vz *= 0.62;
                vy *= 0.72;
              }
              x = t.x + nx * (rad + 0.05);
              z = t.z + nz * (rad + 0.05);
            }
          }
        }
      }

      // Pinball Mushroom Bumpers (high-restitution bounce!)
      if (hole.bumpers && hole.bumpers.length) {
        for (let i = 0; i < hole.bumpers.length; i++) {
          const b = hole.bumpers[i];
          const base = elevationAt(hole, b.x, b.z);
          if (y < base + 3.4) {
            const rad = b.r + BALL_RADIUS;
            const dx = x - b.x, dz = z - b.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0 && dist < rad) {
              const nx = dx / dist, nz = dz / dist;
              const vn = vx * nx + vz * nz;
              const bounce = b.bounce || 1.42;
              if (vn < 0) {
                vx -= (1 + bounce) * vn * nx;
                vz -= (1 + bounce) * vn * nz;
              }
              const sp = Math.hypot(vx, vz);
              if (sp < 11.5) {
                vx = nx * 11.5;
                vz = nz * 11.5;
              } else if (sp > 40) {
                vx = (vx / sp) * 40;
                vz = (vz / sp) * 40;
              }
              x = b.x + nx * (rad + 0.06);
              z = b.z + nz * (rad + 0.06);
              if (bumperCooldown === 0) {
                bumperCooldown = 5;
                events.push({type: 'bumper', kind: 'mushroom', bumperIdx: i, frame: frames.length, x: round2(b.x), z: round2(b.z)});
              }
            }
          }
        }
      }

      // Static Wall collisions
      if (hole.walls) {
        for (let i = 0; i < hole.walls.length; i++) {
          const w = hole.walls[i];
          const midY = terrainElevationAt(hole, (w.x1 + w.x2) * 0.5, (w.z1 + w.z2) * 0.5);
          if (y < midY + w.h + 0.3) {
            const c = collideSegment(x, z, vx, vz, w, 0.65);
            if (c.hit) {
              x = c.x; z = c.z; vx = c.vx; vz = c.vz;
            }
          }
        }
      }

      // Moving Gate / Sliding Wall collisions (Deterministic via tNow!)
      if (hole.movingWalls && hole.movingWalls.length) {
        for (let i = 0; i < hole.movingWalls.length; i++) {
          const mw = hole.movingWalls[i];
          const seg = movingWallSegment(mw, tNow);
          const base = elevationAt(hole, seg.cx, seg.cz);
          if (y < base + (mw.h || 3.2)) {
            const c = collideSegment(x, z, vx, vz, {x1: seg.ax, z1: seg.az, x2: seg.bx, z2: seg.bz}, mw.thickness || 0.95);
            if (c.hit) {
              x = c.x; z = c.z; vx = c.vx; vz = c.vz;
              if (bumperCooldown === 0) {
                bumperCooldown = 6;
                events.push({type: 'bumper', kind: 'gate', frame: frames.length, x: round2(x), z: round2(z)});
              }
            }
          }
        }
      }

      // Rotating Windmill collisions (Deterministic via tNow!)
      if (hole.windmills && hole.windmills.length) {
        for (let i = 0; i < hole.windmills.length; i++) {
          const wm = hole.windmills[i];
          const base = elevationAt(hole, wm.x, wm.z);
          if (y < base + (wm.h || 7.4)) {
            const rot = wm.rot || 0;
            const c = Math.cos(-rot), s = Math.sin(-rot);
            const dx = x - wm.x, dz = z - wm.z;
            const lx = dx * c - dz * s;
            const lz = dx * s + dz * c;
            const hw = (wm.width || 10) * 0.5 + BALL_RADIUS;
            const hd = (wm.depth || 3.4) * 0.5 + BALL_RADIUS;
            const passH = (wm.passWidth || 3.8) * 0.5 - BALL_RADIUS * 0.6;
            if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) {
              const inDoorway = Math.abs(lx) < passH && y < base + 4.3;
              const atBladePlane = lz >= hd - 1.15;
              const wmSt = windmillState(wm, tNow);
              if (!inDoorway || (atBladePlane && wmSt.blocked)) {
                // Bounce out along the shortest axis in local space
                const lvx = vx * c - vz * s;
                const lvz = vx * s + vz * c;
                let nlx = lx, nlz = lz, nlvx = lvx, nlvz = lvz;
                if (inDoorway && atBladePlane && wmSt.blocked) {
                  // Sweeping front blade knocks ball back out of doorway
                  nlz = hd + 0.14;
                  nlvz = Math.max(8.5, Math.abs(lvz) * 0.85);
                  nlvx = lvx * 0.6 + (lx >= 0 ? 2.5 : -2.5);
                } else {
                  const penX = Math.abs(lx) < passH ? 99 : Math.min(hw - Math.abs(lx), Math.abs(lx) - passH);
                  const penZ = hd - Math.abs(lz);
                  if (penZ <= penX) {
                    const sz = lz >= 0 ? 1 : -1;
                    nlz = sz * (hd + 0.05);
                    if (lvz * sz < 0) nlvz = -lvz * 0.72;
                  } else {
                    const sx = lx >= 0 ? 1 : -1;
                    nlx = Math.abs(lx) > (hw + passH) * 0.5 ? sx * (hw + 0.05) : sx * (passH - 0.05);
                    nlvx = -lvx * 0.72;
                  }
                }
                const cw = Math.cos(rot), sw = Math.sin(rot);
                x = wm.x + nlx * cw - nlz * sw;
                z = wm.z + nlx * sw + nlz * cw;
                vx = nlvx * cw - nlvz * sw;
                vz = nlvx * sw + nlvz * cw;
                if (bumperCooldown === 0) {
                  bumperCooldown = 6;
                  events.push({type: 'bumper', kind: 'windmill', frame: frames.length, x: round2(x), z: round2(z)});
                }
              }
            }
          }
        }
      }

      const surfNow = surfaceAt(hole, x, z);
      const nextGround = elevationAt(hole, x, z);

      // Boost Pads (speed surge + optional jump lift!)
      if (hole.boostPads && hole.boostPads.length && boostCooldown === 0 && y <= nextGround + 0.65) {
        for (let i = 0; i < hole.boostPads.length; i++) {
          const pad = hole.boostPads[i];
          if (inShape(pad, x, z)) {
            const pwrB = pad.power || 24;
            const bx = Math.sin(pad.dirAngle), bz = -Math.cos(pad.dirAngle);
            vx = vx * 0.32 + bx * pwrB;
            vz = vz * 0.32 + bz * pwrB;
            if (pad.lift && mode !== 'putt') {
              vy = Math.max(vy, pad.lift);
              y = nextGround + 0.12;
            }
            boostCooldown = 14;
            events.push({type: 'boost', frame: frames.length, x: round2(x), z: round2(z), dirAngle: pad.dirAngle});
            break;
          }
        }
      }

      // Paired Warp Portals (A <-> B with anti-loop cooldown!)
      if (hole.portals && hole.portals.length && portalCooldown === 0 && y <= nextGround + 3.2) {
        for (let i = 0; i < hole.portals.length; i++) {
          const pt = hole.portals[i];
          const hitA = Math.hypot(x - pt.ax, z - pt.az) <= pt.r;
          const hitB = !hitA && Math.hypot(x - pt.bx, z - pt.bz) <= pt.r;
          if (hitA || hitB) {
            const srcX = hitA ? pt.ax : pt.bx;
            const srcZ = hitA ? pt.az : pt.bz;
            const destX = hitA ? pt.bx : pt.ax;
            const destZ = hitA ? pt.bz : pt.az;
            const exitAng = hitA ? pt.exitAngleB : pt.exitAngleA;
            const sp = clamp(Math.hypot(vx, vz), 9.5, 32);
            if (exitAng !== undefined) {
              vx = Math.sin(exitAng) * sp;
              vz = -Math.cos(exitAng) * sp;
            }
            const dirLen = Math.hypot(vx, vz) || 1;
            x = destX + (vx / dirLen) * (pt.r + 0.55);
            z = destZ + (vz / dirLen) * (pt.r + 0.55);
            y = elevationAt(hole, x, z) + Math.min(0.6, Math.max(0, y - nextGround));
            portalCooldown = 26;
            events.push({
              type: 'portal',
              frame: frames.length,
              color: pt.color || '#38bdf8',
              fromX: round2(srcX),
              fromZ: round2(srcZ),
              toX: round2(destX),
              toZ: round2(destZ),
              x: round2(destX),
              z: round2(destZ)
            });
            frames.push({x: round2(x), y: round2(y), z: round2(z)});
            break;
          }
        }
      }

      // Out of bounds check
      if (surfNow === 'ob') {
        if (y <= nextGround + 0.3 || !inBounds({bounds: {
          minX: hole.bounds.minX - 6,
          maxX: hole.bounds.maxX + 6,
          minZ: hole.bounds.minZ - 6,
          maxZ: hole.bounds.maxZ + 6
        }}, x, z)) {
          outcome = 'ob';
          penalty = 1;
          frames.push({x: round2(x), y: round2(Math.max(y, nextGround)), z: round2(z)});
          break;
        }
      }

      // Ground contact & bounce (putts and rolling balls stay glued to terrain contour so downhill rolls never micro-hover)
      if ((mode === 'putt' || (!airborne && y <= nextGround + 0.35)) && surfNow !== 'water' && surfNow !== 'ob') {
        y = nextGround;
        vy = 0;
      } else if (y <= nextGround) {
        y = nextGround;
        if (surfNow === 'water') {
          outcome = 'water';
          penalty = 1;
          frames.push({x: round2(x), y: round2(hole.waterLevel), z: round2(z)});
          break;
        }
        if (vy < -1.8) {
          bounces++;
          const rest = surfNow === 'mud' ? 0.04
            : surfNow === 'bunker' ? 0.10
            : surfNow === 'rough' ? 0.20
            : surfNow === 'green' ? 0.22
            : surfNow === 'bridge' ? 0.40
            : 0.30;
          const tanKeep = surfNow === 'mud' ? 0.22
            : surfNow === 'bunker' ? 0.34
            : surfNow === 'rough' ? 0.55
            : surfNow === 'green' ? 0.56
            : 0.66;
          const {dhdx, dhdz} = gradientAt(hole, x, z);
          vx = vx * tanKeep - dhdx * Math.abs(vy) * 0.32;
          vz = vz * tanKeep - dhdz * Math.abs(vy) * 0.32;
          vy = -vy * rest;
          if (surfNow === 'mud' && !mudLogged) {
            mudLogged = true;
            events.push({type: 'mud', frame: frames.length, x: round2(x), z: round2(z)});
          }
        } else {
          vy = 0;
        }
      }

      // Water surface splash
      if (surfNow === 'water' && (mode === 'putt' || y <= hole.waterLevel + 0.05)) {
        outcome = 'water';
        penalty = 1;
        frames.push({x: round2(x), y: round2(hole.waterLevel), z: round2(z)});
        break;
      }

      // Cup capture check
      const distCup = Math.hypot(x - hole.cup.x, z - hole.cup.z);
      if (lipOutCooldown > 0) lipOutCooldown--;
      if (distCup <= CUP_RADIUS && y <= nextGround + 0.65) {
        const hSpeed = Math.hypot(vx, vz);
        const maxCapture = mode === 'putt' ? 11.8 : 10.5;
        if (hSpeed <= maxCapture) {
          x = hole.cup.x;
          z = hole.cup.z;
          y = elevationAt(hole, x, z) - 0.35;
          outcome = 'holed';
          frames.push({x: round2(x), y: round2(y), z: round2(z)});
          break;
        } else if (hSpeed <= 18.5 && lipOutCooldown === 0) {
          lipOutCooldown = 12;
          const nx = (x - hole.cup.x) / (distCup || 1);
          const nz = (z - hole.cup.z) / (distCup || 1);
          vx = vx * 0.52 + nx * 3.2;
          vz = vz * 0.52 + nz * 3.2;
        }
      }

      if (step % 2 === 0 || outcome !== 'landed') {
        frames.push({x: round2(x), y: round2(y), z: round2(z)});
      }

      const totalSpeed = Math.hypot(vx, vz);
      if (y <= nextGround + 0.05 && Math.abs(vy) < 0.05 && totalSpeed < 0.15) {
        restSteps++;
        if (restSteps >= 2) break;
      } else {
        restSteps = 0;
      }
    }

    const endPos = outcome === 'water' || outcome === 'ob'
      ? {x: start.x, z: start.z}
      : {x: round2(x), z: round2(z)};
    const finalSurface = outcome === 'holed' ? 'cup' : surfaceAt(hole, endPos.x, endPos.z);
    if (frames.length === 1 || frames[frames.length - 1].x !== round2(x) || frames[frames.length - 1].z !== round2(z)) {
      frames.push({x: round2(x), y: round2(y), z: round2(z)});
    }

    return {
      holeId: hole.id,
      shotType: mode,
      lie,
      startPos: start,
      endPos,
      impactPos: {x: round2(x), y: round2(y), z: round2(z)},
      outcome,
      penalty,
      surface: finalSurface,
      bounces,
      shotTime: round2(baseTime),
      events,
      frames
    };
  }

  const game = {
    title: 'Golf 3D · มินิมอลกอล์ฟ',
    intro: 'เล็งให้แม่น ฝ่ากับดัก กดค้างคุมพลัง แล้วตีลงหลุม!',
    local: true,
    minPlayers: 1,
    themes,
    holes,
    holeMap,
    courses,
    windModes,
    turnOrders,
    playerColors,
    CUP_RADIUS,
    BALL_RADIUS,
    shapeSdf,
    inShape,
    inBounds,
    surfaceAt,
    terrainElevationAt,
    bridgeGeom,
    bridgeDeckY,
    bridgeHeightAt,
    elevationAt,
    gradientAt,
    terrainGradientAt,
    windmillState,
    movingWallSegment,
    angleToCup,
    distanceToCup,
    defaultShotType,
    resolveWind,
    getCourseHoles,
    estimatePower,
    scoreName,
    formatRelative,
    simulateShot,
    rules: [
      '<div class="golfGuide">',
      '<p class="ggLead">ตีลูกจากแท่นเริ่มฝ่ากับดัก 3 มิติให้ลงหลุมด้วยจำนวนครั้งน้อยที่สุด มี 12 หลุม 4 คอร์ส เล่นคนเดียวได้ทันที หรือเปิดจอกลางชวนเพื่อนสแกนเข้ามาดวลกัน</p>',
      '<section class="ggSection">',
      '<span class="ggLabel">การเล่น</span>',
      '<div class="ggSteps">',
      '<div class="ggStep"><span class="ggStepIcon" aria-hidden="true"><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 14h18"/><path d="M9 10l-4 4 4 4"/><path d="M19 10l4 4-4 4"/></svg></span><strong>ลากบนสนาม</strong><p>ปัดนิ้วหรือลากเมาส์ซ้ายขวาเพื่อหันทิศเล็ง</p></div>',
      '<div class="ggStep"><span class="ggStepIcon" aria-hidden="true"><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="15" r="6"/><path d="M22 7v14" stroke-opacity=".35"/><path d="M22 12v9" stroke-width="2.6"/></svg></span><strong>กดปุ่มกลมค้าง</strong><p>หลอดพลังจะขึ้นด้านข้าง ลากนิ้วออกเพื่อยกเลิกได้</p></div>',
      '<div class="ggStep"><span class="ggStepIcon" aria-hidden="true"><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21c4-11 11-12 16-6"/><circle cx="22" cy="18" r="2.2" fill="currentColor"/></svg></span><strong>ปล่อยเพื่อตี</strong><p>นอกกรีนลูกจะลอยข้ามน้ำและกำแพง ขึ้นกรีนแล้วพัตต์ให้อัตโนมัติ</p></div>',
      '</div>',
      '</section>',
      '<section class="ggSection">',
      '<span class="ggLabel">พื้นผิวและกับดักในสนาม</span>',
      '<div class="ggSurfaces">',
      '<div class="ggSurf"><i style="background:#8fd17f"></i><span>แฟร์เวย์ · กรีน</span><small>แฟร์เวย์ตีเต็มแรง · กรีนสลับพัตต์ไหลตามความลาดเอียง</small></div>',
      '<div class="ggSurf"><i style="background:#ebd9ad"></i><span>หลุมทราย · หญ้ารก</span><small>แรงตีลดลงและลูกหยุดไวกว่าปกติ</small></div>',
      '<div class="ggSurf"><i style="background:#7a563d"></i><span>โคลนหนืด</span><small>เบรกลูกหยุดทันที และตีออกได้ระยะสั้นมาก</small></div>',
      '<div class="ggSurf"><i style="background:#f97373"></i><span>กันชนเด้ง</span><small>ชนแล้วลูกเด้งกระเด็นแรง ใช้ชิ่งมุมได้</small></div>',
      '<div class="ggSurf"><i style="background:#34d399"></i><span>แท่นเร่งความเร็ว</span><small>ส่งลูกพุ่งตามทิศลูกศร ใช้เป็นทางลัดข้ามน้ำได้</small></div>',
      '<div class="ggSurf"><i style="background:#38bdf8"></i><span>พัดลม · ประตูวาร์ป</span><small>พัดลมเป่าเบี่ยงเฉพาะโซน · วาร์ปพาข้ามจุดหมายทันที</small></div>',
      '<div class="ggSurf"><i style="background:#d97757"></i><span>กังหัน · กำแพงเลื่อน</span><small>กะจังหวะตอนช่องเปิด หรือตีลอยข้ามหัว</small></div>',
      '<div class="ggSurf"><i style="background:#56b2c2"></i><span>น้ำ · ออกนอกสนาม</span><small>ปรับเพิ่ม 1 สโตรก แล้วตีซ้ำจุดเดิม</small></div>',
      '</div>',
      '</section>',
      '<section class="ggSection">',
      '<span class="ggLabel">การนับคะแนน</span>',
      '<div class="ggScores">',
      '<span><b>Ace</b><small>ทีเดียวลง</small></span>',
      '<span><b>Eagle</b><small>-2</small></span>',
      '<span><b>Birdie</b><small>-1</small></span>',
      '<span class="isPar"><b>Par</b><small>E</small></span>',
      '<span><b>Bogey</b><small>+1</small></span>',
      '</div>',
      '<p class="ggFoot">แต่ละหลุมตีได้สูงสุดสองเท่าของพาร์ (Double Par) เพื่อไม่ให้รอบค้าง เมื่อเล่นกับเพื่อน หลุมถัดไปคนที่คะแนนดีสุดได้เริ่มก่อน ส่วนระหว่างหลุมใครอยู่ไกลธงสุดได้ตีต่อ</p>',
      '</section>',
      '</div>'
    ]
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = game;
  else (window.games ??= {}).golf = game;
})();
