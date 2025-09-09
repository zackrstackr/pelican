### InputBar Alignment Checklist

- [ ] InputBar parent uses `align-items: center` (no items-end, no fixed `h-*`, vertical padding at most `py-2`).
- [ ] No forbidden classes in `src/renderer/src/components/InputBar.tsx` (run `npm run check:inputbar`).
- [ ] Textarea, left slot, right slot, and send button compute to the same height (controlHeight) in DevTools.
- [ ] No element inside the bar has `min-height > controlHeight`.
- [ ] Visual screenshot test passed (InputBar).
