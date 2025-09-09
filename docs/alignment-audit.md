# Alignment Audit (generated)

Scanned repository for instability patterns that cause input-bar drift.

## Findings (counts)
- `items-end`: 5
- `h-20`: 1
- `min-h-[80px]`: 2
- `translate-y-*`: 4
- `size="icon"`: 11
- `mt-*`: 31
- `mb-*`: 43
- `pb-*`: 5

## Highest-risk locations
- `src/renderer/src/components/InputBar.tsx`: uses `items-end`, `h-20`, and `size="icon"`.
- `src/renderer/src/components/ui/textarea.tsx`: default includes `min-h-[80px]`.
- `src/renderer/src/components/ChatInterface.tsx`: multiple `size="icon"` usages.
- `src/renderer/src/components/ui/dialog.tsx`: has `translate-y-*` (verify it does not affect the input bar).
- `src/renderer/src/components/canvas/CanvasResizer.tsx`: has `translate-y-*` (not in bar, but track).

## Action list
1. InputBar.tsx: remove `items-end`, `h-20`, duplicate wrappers, and any `size="icon"` preset; enforce single height token.
2. textarea.tsx: change global default to `min-h-0`; reintroduce tall editors only via an explicit prop.
3. ChatInterface.tsx: remove `size="icon"` from icons passed into input bar; rely on explicit 44×44 slots.
4. Search-and-neutralize vertical offsets in the input bar scope: `mt-*`, `mb-*`, `pb-*`, `translate-y-*`.
5. Keep parent wrapper at `items-center`; no fixed heights.

This audit file is auto-generated for traceability.