// Single place that pins and lazily loads Three.js.
// Loaded on demand so a CDN failure never breaks auth, vault or navigation.
const THREE_URL = 'https://esm.sh/three@0.160.0';

let pending = null;
export function loadThree() {
  if (!pending) {
    pending = import(THREE_URL).catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}
