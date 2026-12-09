import { SHOWCASE } from './catalog.js';
import { h } from './dom.js';
import { loadThree } from './three-loader.js';

let preview = null; // { raf, renderer, geometry, material, canvas }
let previewToken = 0;
let lastTrigger = null;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Cancel the loop and release every GPU resource. Safe to call repeatedly.
function disposePreview() {
  previewToken += 1; // invalidates any preview still loading
  if (!preview) return;
  cancelAnimationFrame(preview.raf);
  preview.geometry.dispose();
  preview.material.dispose();
  preview.renderer.dispose();
  preview.renderer.forceContextLoss?.();
  preview.canvas.remove();
  preview = null;
}

function makeGeometry(THREE, shape) {
  switch (shape) {
    case 'torus': return new THREE.TorusGeometry(0.55, 0.22, 24, 64);
    case 'box': return new THREE.BoxGeometry(1, 1, 1);
    case 'octa': return new THREE.OctahedronGeometry(0.85, 0);
    case 'sphere': return new THREE.SphereGeometry(0.75, 48, 32);
    case 'knot': return new THREE.TorusKnotGeometry(0.5, 0.18, 100, 16);
    default: return new THREE.IcosahedronGeometry(0.8, 1);
  }
}

async function startPreview(box, item) {
  const token = ++previewToken;
  const fallback = () => box.replaceChildren(h('p', { class: 'muted preview-fallback', text: '3D preview unavailable.' }));

  let THREE;
  try {
    THREE = await loadThree();
  } catch {
    fallback();
    return;
  }
  if (token !== previewToken) return; // modal closed or another card opened meanwhile

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    fallback();
    return;
  }

  const width = box.clientWidth || 320;
  const height = box.clientHeight || 200;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 10);
  camera.position.z = 2.6;
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 2, 4);
  scene.add(key);

  const geometry = makeGeometry(THREE, item.shape);
  const material = new THREE.MeshStandardMaterial({ color: item.color, metalness: 0.35, roughness: 0.3 });
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  box.replaceChildren(renderer.domElement);
  preview = { raf: 0, renderer, geometry, material, canvas: renderer.domElement };

  if (reducedMotion()) {
    mesh.rotation.set(0.5, 0.7, 0);
    renderer.render(scene, camera);
    return;
  }
  const tick = () => {
    if (!preview) return;
    preview.raf = requestAnimationFrame(tick);
    mesh.rotation.x += 0.012;
    mesh.rotation.y += 0.016;
    renderer.render(scene, camera);
  };
  tick();
}

export function initCards({ isSignedIn, onSave, onRequestSignIn, onModalOpen, onModalClose }) {
  const grid = document.getElementById('card-grid');
  const modal = document.getElementById('card-modal');
  const closeBtn = document.getElementById('modal-close');
  const content = document.getElementById('modal-content');
  if (!grid || !modal || !content) return;

  function openModal(item, trigger) {
    disposePreview();
    lastTrigger = trigger ?? null;

    const previewBox = h('div', { class: 'card-preview', 'aria-hidden': 'true' });
    const status = h('p', { class: 'modal-status', role: 'status', 'aria-live': 'polite', hidden: true });
    const saveBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: 'Save to vault' });
    const signInBtn = h('button', { type: 'button', class: 'btn btn-outline btn-sm', text: 'Sign in', hidden: true });

    const say = (text, type) => {
      status.textContent = text;
      status.className = `modal-status ${type}`;
      status.hidden = false;
    };

    saveBtn.addEventListener('click', async () => {
      if (!isSignedIn()) {
        say('Please sign in to save items to your vault.', 'error');
        signInBtn.hidden = false;
        return;
      }
      saveBtn.disabled = true;
      say('Saving…', 'info');
      try {
        const res = await onSave(item);
        if (res?.ok) {
          say('Saved to your vault ✓', 'success');
          saveBtn.textContent = 'Saved';
        } else {
          say(res?.error || 'Could not save the item. Please try again.', 'error');
          if (res?.code === 'signed-out') signInBtn.hidden = false;
          saveBtn.disabled = false;
        }
      } catch {
        say('Could not save the item. Please try again.', 'error');
        saveBtn.disabled = false;
      }
    });

    signInBtn.addEventListener('click', () => {
      modal.close();
      onRequestSignIn?.();
    });

    content.replaceChildren(
      previewBox,
      h('h3', { class: 'modal-title', id: 'modal-title', text: item.title }),
      h('p', { class: 'modal-desc', text: item.desc }),
      h('div', { class: 'modal-actions' }, saveBtn, signInBtn),
      status
    );

    modal.showModal();
    onModalOpen?.();
    startPreview(previewBox, item);
  }

  // Cards
  grid.replaceChildren(
    ...SHOWCASE.map((item) => {
      const card = h(
        'div',
        { class: 'card reveal', role: 'button', tabindex: '0', 'aria-label': `Open ${item.title} details` },
        h(
          'div',
          { class: 'card-inner' },
          h(
            'div',
            { class: 'card-face front' },
            h('div', { class: 'card-icon', 'aria-hidden': 'true', text: item.icon }),
            h('h4', { text: item.title }),
            h('p', { text: item.type })
          ),
          h(
            'div',
            { class: 'card-face back', 'aria-hidden': 'true' },
            h('div', { class: 'card-icon', text: '🔍' }),
            h('h4', { text: 'Details' }),
            h('p', { text: 'Click to open the 3D preview and description.' })
          )
        )
      );
      card.addEventListener('click', () => openModal(item, card));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openModal(item, card);
        }
      });
      return card;
    })
  );

  // Native <dialog> handles Escape; every close path (button, Esc, backdrop) fires 'close'.
  modal.addEventListener('close', () => {
    disposePreview();
    content.replaceChildren();
    onModalClose?.();
    lastTrigger?.focus?.();
    lastTrigger = null;
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close(); // click on ::backdrop
  });
  closeBtn?.addEventListener('click', () => modal.close());
}
