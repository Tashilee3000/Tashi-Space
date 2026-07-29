# Scroll 3D Fragments Demo

This is a standalone motion prototype for Tashi Lee's portfolio homepage direction.

Open `index.html` in a browser to preview it. The page imports Three.js from public CDNs, so the browser needs internet access. It tries `jsdelivr`, `unpkg`, and `cdnjs` in order.

## Interaction Notes

- Scroll: fragments move from scattered space into an orbit, then reassemble into the surface of one shattered vase-like 3D object.
- Mouse: the 3D group and camera react with subtle parallax.
- HTML layers: text, project cards, progress line, and grid sit above the WebGL canvas.
- Intended next step: replace the procedural vase shell with a custom shattered `.glb` logo sculpture or project-specific 3D asset.
