# Monaco Workers Setup (Vite + Electron)

Use ESM workers and define `self.MonacoEnvironment.getWorker` before any editor mounts.

1) Create `src/renderer/src/config/monaco-config.ts` that:
- imports `editor.worker`, `json.worker`, `css.worker`, `html.worker`, `ts.worker`
- sets `self.MonacoEnvironment.getWorker = (_, label) => { switch(label){...} }`

2) Ensure this file is imported once in your renderer entry before creating any Monaco editor instances.

3) Remove old `getWorkerUrl` usage.

This prevents the "Could not create web worker(s)" warning and avoids main-thread fallback.