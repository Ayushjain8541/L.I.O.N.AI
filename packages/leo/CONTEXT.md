# Leo and shared presentation

The [website](../../apps/companion/CONTEXT.md) and [extension](../../apps/extension/CONTEXT.md) import these files directly. Include this directory in both builds.

- `theme.css` defines the shared palette, card radius and shadow for documents and shadow hosts. Use white task cards, sage icon backgrounds and readable green headings. Stack the home cards on small screens.
- `art.ts` draws the layered SVG. `motion.ts` owns pose interpolation, blinking, reduced motion and visibility. Danger settles so that attention stays on the warning.
- `view.ts` exposes the portrait and full-body React refs. Update `data-mood` on the existing element to keep transitions continuous. The on-page companion also supports dragging and keyboard movement.

Keep the words and actions understandable without motion or colour. Leo reflects the current UI state and has no authority to approve, block or transmit a request.
