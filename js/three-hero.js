import { loadThree } from './three-loader.js';

const PALETTE = [0x6366f1, 0x06b6d4, 0x10b981, 0xf59e0b, 0xec4899];

// Hero 3D stage. Pointer tilts the whole group; clicking the knot spins it up,
// pulses it and cycles its colour. Returns { destroy } or null when WebGL is unavailable.
export async function initThreeHero(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;

  const THREE = await loadThree();
  const host = canvas.closest('.hero') || canvas.parentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = 5;

  // Physically based lights (three r155+): point-light intensity is in candela, so it needs
  // a much larger value than the old 2.0 to be visible at a distance of ~6 units.
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const key = new THREE.PointLight(0x818cf8, 90, 0, 2);
  key.position.set(3, 3, 5);
  scene.add(key);
  const fill = new THREE.PointLight(0x22d3ee, 70, 0, 2);
  fill.position.set(-3, -2, 5);
  scene.add(fill);

  const group = new THREE.Group();
  scene.add(group);
  const geometry = new THREE.TorusKnotGeometry(0.9, 0.25, 160, 24);
  const material = new THREE.MeshStandardMaterial({
    color: PALETTE[0],
    metalness: 0.35,
    roughness: 0.28,
    emissive: 0x1a1a2e,
  });
  const mesh = new THREE.Mesh(geometry, material);
  group.add(mesh);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(0, 0); // normalised target (-1..1)
  const tilt = { x: 0, y: 0 };
  const targetColor = new THREE.Color(PALETTE[0]);
  const clock = new THREE.Clock();
  let boost = 0;
  let pulse = 0;
  let colorIndex = 0;
  let raf = 0;
  let visible = true;
  let running = false;
  let destroyed = false;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = 5 + (camera.aspect < 1 ? (1 - camera.aspect) * 3.5 : 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const ease = 1 - Math.exp(-dt * 5);

    tilt.x += (-pointer.y * 0.35 - tilt.x) * ease;
    tilt.y += (pointer.x * 0.5 - tilt.y) * ease;
    group.rotation.set(tilt.x, tilt.y, 0); // tilt lives on the group...
    mesh.rotation.x += dt * (0.45 + boost * 0.5); // ...spin lives on the mesh, so they never fight
    mesh.rotation.y += dt * (0.7 + boost);
    mesh.position.y = Math.sin(t * 0.8) * 0.12;

    boost *= Math.exp(-dt * 2.2);
    pulse *= Math.exp(-dt * 4);
    mesh.scale.setScalar(1 + pulse * 0.18);
    material.color.lerp(targetColor, 1 - Math.exp(-dt * 4));

    renderer.render(scene, camera);
  }

  function start() {
    if (running || destroyed || reduceMotion || !visible) return;
    running = true;
    clock.getDelta();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }
  function onPointerLeave() {
    pointer.set(0, 0);
  }
  function onPointerDown(e) {
    if (e.target.closest('a, button, input, select, textarea')) return;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.intersectObject(mesh, false).length === 0) return;
    colorIndex = (colorIndex + 1) % PALETTE.length;
    targetColor.setHex(PALETTE[colorIndex]);
    if (reduceMotion) {
      material.color.copy(targetColor);
      renderer.render(scene, camera);
      return;
    }
    boost = Math.min(boost + 4, 8);
    pulse = 1;
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else stop();
  });
  io.observe(host);

  const onContextLost = (e) => {
    e.preventDefault();
    stop();
  };
  const onContextRestored = () => start();

  if (!reduceMotion) {
    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave);
  }
  host.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  resize();
  start();

  return {
    destroy() {
      destroyed = true;
      stop();
      ro.disconnect();
      io.disconnect();
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      host.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
  };
}
