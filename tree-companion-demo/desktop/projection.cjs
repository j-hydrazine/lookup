// Only separate external displays can be used for projection. Never cover the
// primary desktop if a projector disappears or macOS switches back to mirroring.
function projectionDisplays(displays, primaryId) {
  const primary = displays.find(d => d.id === primaryId);
  return displays.filter(d => d.id >= 0 && d.id !== primaryId && !d.internal &&
    d.bounds.width > 0 && d.bounds.height > 0 &&
    (!primary || d.bounds.x !== primary.bounds.x || d.bounds.y !== primary.bounds.y));
}
function resolveProjection(selection, displays, primaryId) {
  if (!selection) return null;
  const candidates = projectionDisplays(displays, primaryId);
  const exact = candidates.find(d => d.id === selection.id && (!selection.label || d.label === selection.label));
  if (exact) return exact;
  // Display IDs can change after reconnecting. A unique name is a safe fallback;
  // ambiguous or unrelated monitors must be selected explicitly again.
  const named = selection.label ? candidates.filter(d => d.label === selection.label) : [];
  return named.length === 1 ? named[0] : null;
}
module.exports = { projectionDisplays, resolveProjection };
