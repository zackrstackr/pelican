import React from 'react';
import { UnifiedCanvasPanel } from '@/components/canvas';
import { useCanvasStore } from '@/stores/canvasStore';

export default function CanvasView() {
  const { open } = useCanvasStore();
  
  if (!open) {
    return null;
  }
  
  return <UnifiedCanvasPanel />;
}
