// Single source of truth for showcase items, vault types and icons.
export const SHOWCASE = [
  { id: 1, title: 'Nebula Portal', type: 'Environment', icon: '🌀', desc: 'A deep-space entry point with animated particles.', color: '#8b5cf6', shape: 'icosa' },
  { id: 2, title: 'Fluid Interface', type: 'UI Concept', icon: '💧', desc: 'Morphing liquid surfaces with physics-based interaction.', color: '#06b6d4', shape: 'torus' },
  { id: 3, title: 'Isometric City', type: 'Scene', icon: '🏙️', desc: 'Low-poly isometric metropolis with day/night cycle.', color: '#10b981', shape: 'box' },
  { id: 4, title: 'Particle Network', type: 'Data Viz', icon: '🌐', desc: 'Real-time node connections simulating global traffic.', color: '#f59e0b', shape: 'octa' },
  { id: 5, title: 'Glass Sphere', type: 'Object', icon: '🔮', desc: 'Refractive crystal with caustic lighting and shadows.', color: '#ef4444', shape: 'sphere' },
  { id: 6, title: 'Wave Terrain', type: 'Landscape', icon: '🌊', desc: 'Vertex-displaced ocean surface with foam shading.', color: '#0ea5e9', shape: 'knot' },
];

export const VAULT_TYPES = [...new Set(SHOWCASE.map((i) => i.type))];

export function iconFor(type) {
  return SHOWCASE.find((i) => i.type === type)?.icon ?? '📦';
}
