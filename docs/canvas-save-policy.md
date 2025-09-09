# Canvas Save Policy

`window.prompt` is not supported in Electron contexts. Replace blocking prompts with non-blocking flows.

- Do not call `prompt(...)` inside async handlers like `onComplete`.
- If a filename is needed, auto-generate one (e.g., `canvas-YYYYMMDD-HHMMSS.md`).
- For overwrite or destination selection, open your app modal and return early. The modal action invokes the save function.
- In auto-save paths, overwrite silently or version with suffix `-2`, `-3`.

Result: no renderer crashes, save always completes or provides a clear UI path.