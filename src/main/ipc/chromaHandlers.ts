import { ipcMain } from 'electron';
import type { BrowserWindow } from 'electron';
import { ChromaService, type ChromaStats } from '../services/chromaService';

let service: ChromaService | null = null;

export function registerChromaHandlers(win: BrowserWindow): void {
  if (!service) service = new ChromaService();
  
  ipcMain.handle('chroma:waitUntilReady', async () => {
    await service!.waitUntilReady();
    return true;
  });
  
  ipcMain.handle('chroma:stats', async (): Promise<ChromaStats> => {
    return service!.stats();
  });
  
  // decision: scope replies to this window implicitly; renderer never sees baseUrl
}

// Export for compatibility
export const chromaHandlers = { registerChromaHandlers }

// Register function for canvas workspace
export function registerCanvasWorkspaceHandlers(): void {
  // Stub implementation
  console.log('Canvas workspace handlers registered')
}