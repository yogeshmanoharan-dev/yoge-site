const key = 'yoge-motion';
export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let preference: string | null = null;
try {
  preference = localStorage.getItem(key);
} catch {
  /* Storage is optional. */
}
export const motionAllowed = () => !reducedMotion.matches && preference !== 'off';
const changed = () => {
  document.documentElement.toggleAttribute('data-motion-off', !motionAllowed());
  window.dispatchEvent(new Event('yoge-motion-change'));
};
changed();
export function setMotion(on: boolean) {
  preference = on ? 'on' : 'off';
  try {
    localStorage.setItem(key, preference);
  } catch {
    /* Keep the preference for this visit. */
  }
  changed();
}
reducedMotion.addEventListener('change', changed);
window.addEventListener('storage', (event) => {
  if (event.key === key || event.key === null) {
    preference = event.newValue;
    changed();
  }
});
