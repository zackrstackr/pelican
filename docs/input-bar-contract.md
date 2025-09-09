# Input Bar Contract

Goal: one-plane alignment that never drifts.

## Single source of truth
- `controlHeight = 44` used by textarea, left slot, right slot, send button.
- No other `h-*` or `min-h-*` inside the bar.

## Container
- Parent wrapper: `display:flex` and `align-items:center` only.
- No `items-end`, no fixed heights (`h-*`), no vertical margins or transforms.

## Slots
- Exactly one wrapper per slot: `flex items-center gap-2 shrink-0`.
- Only `style={{ height: controlHeight }}`. No margins, no width/minWidth hacks.

## Textarea
- `min-h-0 px-0 py-0 w-full resize-none outline-none border-0`.
- No global `min-h-[80px]` defaults. Tall editors opt in via prop.

## Send button
- Box size: `height = width = controlHeight`.
- `inline-flex items-center justify-center rounded-full p-0`.
- No theme size presets or extra padding.

## Acceptance checks
- DevTools: textarea, slots, send button all compute to `44px` height.
- No element reports `min-height > 44px`.
- Parent shows `align-items: center`.
- Button wrapper has zero vertical margins and zero transforms.

## CI Guardrails
- ESLint ban list (or pre-commit grep) for: `items-end`, `h-20`, `min-h-[80px]`, `mt-*`, `mb-*`, `pb-*`, `translate-y-*` inside the input bar file.
- Visual snapshot of the bar with Playwright; fail on >0.5% diff.