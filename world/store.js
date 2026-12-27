// Small saves in this browser. Storage can be blocked, so it is never required.
export function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem('niko.' + key)) ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem('niko.' + key, JSON.stringify(value)); } catch { /* private mode */ }
}
export function clear() {
  try { Object.keys(localStorage).filter((k) => k.startsWith('niko.')).forEach((k) => localStorage.removeItem(k)); } catch { /* private mode */ }
}
