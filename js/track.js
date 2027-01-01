// Counts which features get used, on the public site only. Sends counts and choices: never photos, file names, the greeting's text or the number.
const PUBLIC = location.hostname === 'cashlo.github.io';
export const track = (name, params = {}) => { try { if (PUBLIC) window.gtag('event', name, params); } catch { /* counting must never break the page */ } };

if (PUBLIC) {
  const $ = id => document.getElementById(id); $('counts').hidden = false;
  const CLICKS = { pickall: ['auto_pick'], showmore: ['show_more_poses'], more: ['cut_out_more'], flip: ['cat_adjusted', 'mirror'], half: ['cat_adjusted', 'upside_down'], erase: ['cat_adjusted', 'erase'], remove: ['cat_adjusted', 'remove'], undo: ['undo'], follow: ['tail_bent', 'follow_digit'], bend: ['tail_bent', 'by_hand'], straight: ['tail_bent', 'undo_bend'] };
  const CHANGES = { size: 'cat_adjusted', tilt: 'cat_adjusted', thick: 'cat_adjusted', weight: 'picture_changed', link: 'picture_changed', year: 'picture_changed', greet: 'picture_changed' }, NAMES = { thick: 'tail_thickness', weight: 'boldness', link: 'link', year: 'number', greet: 'greeting' };
  document.addEventListener('click', e => {
    const b = e.target.closest?.('button'); if (!b) return;
    if (b.parentNode.id === 'shapes') return track('picture_changed', { action: 'shape', choice: b.value });
    if (b.parentNode.id === 'palettes') return track('picture_changed', { action: 'colours', choice: b.title });
    const [name, action] = CLICKS[b.id] || []; if (name && !((b.id === 'erase' || b.id === 'bend') && b.getAttribute('aria-pressed') === 'true')) track(name, action ? { action } : {});
  }, true); // before the button's own handler, so "pressed" is still the old state
  document.addEventListener('change', e => { const name = CHANGES[e.target.id]; if (name) track(name, { action: NAMES[e.target.id] || e.target.id }); });
}
