import * as THREE from "three";

// Radius and height of the pot's outline, from foot to lip.
const OUTLINE = [
  [0.4, -1.62], [0.36, -1.5], [0.42, -1.36], [0.84, -0.86], [1.1, -0.2], [1.08, 0.3],
  [0.8, 0.72], [0.46, 0.98], [0.38, 1.24], [0.4, 1.46], [0.56, 1.6],
];
const THICKNESS = 0.07;
// Width of the unrolled surface when its height is 1.
const WIDTH = 2;
const ROWS = 5;
const COLUMNS = 7;
const RINGS = 5;
const MAX_EDGE = 0.035;
const CRACK = 0.985;

const curve = new THREE.SplineCurve(OUTLINE.map(([radius, height]) => new THREE.Vector2(radius, height)));

// Reading the curve is slow and every corner needs it, so it is sampled once.
const SAMPLES = 512;
const samples = Array.from({ length: SAMPLES + 1 }, (_, index) => ({
  point: curve.getPoint(index / SAMPLES),
  slope: curve.getTangent(index / SAMPLES),
}));
const sampleAt = (height) => {
  const exact = height * SAMPLES;
  const index = Math.min(SAMPLES - 1, Math.floor(exact));
  const [from, to, blend] = [samples[index], samples[index + 1], exact - index];
  return {
    radius: from.point.x + (to.point.x - from.point.x) * blend,
    level: from.point.y + (to.point.y - from.point.y) * blend,
    slope: from.slope,
  };
};

/** Same numbers on every visit, so the pot always breaks the same way. */
const createRandom = (seed) => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};

const wave = (x, y) => Math.sin(x * 5 * Math.PI + y * 23) * 0.006 + Math.sin(x * 13 * Math.PI - y * 41) * 0.004;

/** Neighbours share their edge points, so they bend the same way and still fit together. */
const roughen = ([x, y]) => (y <= 0 || y >= 1 ? [x, y] : [x + wave(x, y), Math.min(1, Math.max(0, y + wave(x + 0.3, y)))]);

const surfacePoint = ([x, y], inset) => {
  const angle = (x / WIDTH) * Math.PI * 2;
  const height = Math.min(1, Math.max(0, y));
  const { radius, level, slope } = sampleAt(height);
  const normal = new THREE.Vector3(Math.sin(angle) * slope.y, -slope.x, Math.cos(angle) * slope.y).normalize();
  const position = new THREE.Vector3(Math.sin(angle) * radius, level, Math.cos(angle) * radius);
  return { position: position.addScaledVector(normal, -inset), normal };
};

/** Keeps the part of a polygon that is nearer to `seed` than to `other`. */
const clipToNearest = (polygon, seed, other) => {
  const middle = [(seed[0] + other[0]) / 2, (seed[1] + other[1]) / 2];
  const side = ([x, y]) => (x - middle[0]) * (other[0] - seed[0]) + (y - middle[1]) * (other[1] - seed[1]);
  return polygon.flatMap((point, index) => {
    const next = polygon[(index + 1) % polygon.length];
    const [from, to] = [side(point), side(next)];
    const kept = from <= 0 ? [point] : [];
    if (from < 0 === to < 0) return kept;
    const t = from / (from - to);
    return [...kept, [point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t]];
  });
};

const createCells = () => {
  const random = createRandom(1907);
  const seeds = Array.from({ length: ROWS * COLUMNS }, (_, index) => {
    const row = Math.floor(index / COLUMNS);
    const column = (index % COLUMNS) + (row % 2) / 2;
    return [((column + (random() - 0.5) * 0.7) / COLUMNS) * WIDTH, (row + 0.5 + (random() - 0.5) * 0.7) / ROWS];
  });
  const everySeed = seeds.flatMap(([x, y]) => [[x - WIDTH, y], [x, y], [x + WIDTH, y]]);
  return seeds.map((seed) => {
    const box = [[seed[0] - 0.7, 0], [seed[0] + 0.7, 0], [seed[0] + 0.7, 1], [seed[0] - 0.7, 1]];
    return everySeed
      .filter(([x, y]) => x !== seed[0] || y !== seed[1])
      .reduce((polygon, other) => clipToNearest(polygon, seed, other), box);
  });
};

const splitEdges = (polygon) =>
  polygon.flatMap(([x, y], index) => {
    const [nextX, nextY] = polygon[(index + 1) % polygon.length];
    const steps = Math.max(1, Math.ceil(Math.hypot(nextX - x, nextY - y) / MAX_EDGE));
    return Array.from({ length: steps }, (_, step) => [x + ((nextX - x) * step) / steps, y + ((nextY - y) * step) / steps]);
  });

const createGeometry = (cell) => {
  const outline = splitEdges(cell).map(roughen);
  const centre = [0, 1].map((axis) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length);
  const ringPoint = (ring, index) => {
    const reach = (ring / RINGS) * CRACK;
    const point = outline[index % outline.length];
    return [centre[0] + (point[0] - centre[0]) * reach, centre[1] + (point[1] - centre[1]) * reach];
  };

  const positions = [];
  const normals = [];
  const uvs = [];
  const add = (point, inset, normal) => {
    const surface = surfacePoint(point, inset);
    positions.push(...surface.position.toArray());
    normals.push(...(normal ?? surface.normal.multiplyScalar(inset ? -1 : 1)).toArray());
    uvs.push(point[0] / WIDTH, point[1]);
  };

  const addFace = (inset) => {
    for (let ring = 0; ring < RINGS; ring += 1) {
      for (let index = 0; index < outline.length; index += 1) {
        const [a, b] = [ringPoint(ring, index), ringPoint(ring, index + 1)];
        const [c, d] = [ringPoint(ring + 1, index + 1), ringPoint(ring + 1, index)];
        const corners = inset ? [a, c, d, a, b, c] : [a, d, c, a, c, b];
        corners.forEach((corner) => add(corner, inset));
      }
    }
  };

  addFace(0);
  const glazedCount = positions.length / 3;
  addFace(THICKNESS);
  for (let index = 0; index < outline.length; index += 1) {
    const [from, to] = [ringPoint(RINGS, index), ringPoint(RINGS, index + 1)];
    const [outer, inner, along] = [surfacePoint(from, 0), surfacePoint(from, THICKNESS), surfacePoint(to, 0)];
    const normal = inner.position.sub(outer.position).cross(along.position.sub(outer.position)).normalize();
    [[from, 0], [from, THICKNESS], [to, THICKNESS], [from, 0], [to, THICKNESS], [to, 0]].forEach(([point, inset]) =>
      add(point, inset, normal)
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  // The first material is the painted outside, the second the bare clay.
  geometry.addGroup(0, glazedCount, 0);
  geometry.addGroup(glazedCount, positions.length / 3 - glazedCount, 1);

  const { position: home, normal: outward } = surfacePoint(centre, 0);
  geometry.translate(-home.x, -home.y, -home.z);
  return { geometry, home, outward };
};

const createHandle = (side) => {
  const path = new THREE.CatmullRomCurve3(
    [[0.4, 1.3], [0.78, 1.36], [1.0, 1.08], [0.92, 0.6]].map(([x, y]) => new THREE.Vector3(x * side, y, 0))
  );
  const geometry = new THREE.TubeGeometry(path, 40, 0.085, 14);
  const home = new THREE.Vector3(0.85 * side, 1.05, 0);
  geometry.translate(-home.x, -home.y, -home.z);
  return { geometry, home, outward: new THREE.Vector3(side, 0.3, 0).normalize(), isHandle: true };
};

/** The pot cut into pieces. Each piece sits around its own centre, to be placed at `home`. */
export const createShards = () => [...createCells().map(createGeometry), createHandle(1), createHandle(-1)];
