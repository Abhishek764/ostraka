import * as THREE from "three";

import { createShards } from "./vesselShards";
import { CLAY, GLAZE, createPaint } from "./vesselTexture";

const ASSEMBLE_SECONDS = 1.5;
const STAGGER_SECONDS = 0.7;
const SCATTER = 0.5;
const TURN_PER_SECOND = 0.16;
const REACH = 0.62;
const PUSH = 0.95;
const MAX_FRAME_SECONDS = 0.1;

const easeOut = (t) => 1 - (1 - t) ** 4;
const clamp = (value) => Math.min(1, Math.max(0, value));

const addLights = (scene) => {
  const key = new THREE.DirectionalLight("#fff1dc", 3.4);
  key.position.set(-3, 4, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight("#bfe8d2", 0.9);
  rim.position.set(4, 1.5, -3);
  scene.add(new THREE.HemisphereLight("#fff6e6", "#0a3a29", 1.3), key, rim);
};

const createPieces = (paint) => {
  const glazed = new THREE.MeshStandardMaterial({ map: paint, roughness: 0.5 });
  const clay = new THREE.MeshStandardMaterial({ color: CLAY, roughness: 0.95 });
  const handle = new THREE.MeshStandardMaterial({ color: GLAZE, roughness: 0.42 });
  const pieces = createShards().map(({ geometry, home, outward, isHandle }, index) => {
    const mesh = new THREE.Mesh(geometry, isHandle ? handle : [glazed, clay]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const delay = ((home.y + 1.6) / 3.2) * STAGGER_SECONDS;
    const spin = new THREE.Vector3(Math.sin(index * 7), Math.cos(index * 5), Math.sin(index * 3));
    return { mesh, home, outward, delay, spin, lift: 0 };
  });
  return { pieces, materials: [glazed, clay, handle] };
};

/**
 * Draws the pot into a canvas and returns a function that stops it and frees its memory.
 * With `still` set it draws the finished pot and only redraws when the size changes.
 */
export const startVessel = async (canvas, { still, fontFamily }) => {
  await document.fonts.load(`600 72px ${fontFamily}`);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0.45, 7.7);
  camera.lookAt(0, -0.02, 0);
  addLights(scene);

  const paint = createPaint(fontFamily);
  const { pieces, materials } = createPieces(paint);
  const pot = new THREE.Group();
  pot.add(...pieces.map(({ mesh }) => mesh));
  pot.rotation.set(0.04, -1.25, -0.1);
  scene.add(pot);

  const pointer = new THREE.Vector2(9, 9);
  const projected = new THREE.Vector3();
  const facing = new THREE.Vector3();
  let elapsed = still ? ASSEMBLE_SECONDS + STAGGER_SECONDS : 0;
  let last = 0;
  let frame = 0;
  let isVisible = true;

  const liftFor = ({ home, outward }) => {
    if (facing.copy(outward).applyQuaternion(pot.quaternion).z < 0) return 0;
    projected.copy(home).applyMatrix4(pot.matrixWorld).project(camera);
    const distance = Math.hypot((projected.x - pointer.x) * camera.aspect, projected.y - pointer.y);
    return clamp(1 - distance / REACH) ** 2 * PUSH;
  };

  const place = (piece, seconds) => {
    const away = 1 - easeOut(clamp((elapsed - piece.delay) / ASSEMBLE_SECONDS));
    piece.lift += (liftFor(piece) - piece.lift) * (1 - Math.exp(-seconds * 7));
    piece.mesh.position.copy(piece.home).addScaledVector(piece.outward, away * SCATTER + piece.lift);
    // Pieces grow as they arrive, which keeps them clear of the edge of the canvas.
    piece.mesh.scale.setScalar(Math.max(0.001, 1 - away));
    const turn = away * 2.4 + piece.lift * 0.35;
    piece.mesh.rotation.set(piece.spin.x * turn, piece.spin.y * turn, piece.spin.z * turn);
  };

  const draw = (seconds) => {
    pot.updateMatrixWorld();
    pieces.forEach((piece) => place(piece, seconds));
    renderer.render(scene, camera);
  };

  const tick = (now) => {
    const seconds = Math.min((now - last) / 1000, MAX_FRAME_SECONDS);
    last = now;
    elapsed += seconds;
    pot.rotation.y += seconds * TURN_PER_SECOND;
    draw(seconds);
    frame = requestAnimationFrame(tick);
  };

  const run = () => {
    cancelAnimationFrame(frame);
    if (still || !isVisible || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const resize = () => {
    const { clientWidth, clientHeight } = canvas.parentElement;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    // A narrow box needs a wider view, or the handles are cut off.
    camera.zoom = Math.min(1, camera.aspect / 0.78);
    camera.updateProjectionMatrix();
    draw(0);
  };

  const follow = ({ clientX, clientY }) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
  };

  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas.parentElement);
  const views = new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    run();
  });
  views.observe(canvas);
  document.addEventListener("visibilitychange", run);
  if (!still) window.addEventListener("pointermove", follow, { passive: true });
  resize();
  run();

  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    views.disconnect();
    document.removeEventListener("visibilitychange", run);
    window.removeEventListener("pointermove", follow);
    pieces.forEach(({ mesh }) => mesh.geometry.dispose());
    materials.forEach((material) => material.dispose());
    paint.dispose();
    renderer.dispose();
  };
};
