import React from 'react';
import { Button } from '@/components/ui/button';
import { Plus, Folder, File, Trash, PencilSimple, Copy, Clipboard } from 'phosphor-react';

interface ContextMenuProps {
  x: number;
  y: number;
  onClose: () => void;
  onCreateFile: () => void;
  onCreateFolder: () => void;
  onDelete: () => void;
  onRename: () => void;
  onCopy: () => void;
  onPaste: () => void;
  canPaste: boolean;
}

export default function ContextMenu({
  x, y, onClose,
  onCreateFile, onCreateFolder, onDelete, onRename, onCopy, onPaste, canPaste
}: ContextMenuProps) {
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest('.context-menu')) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClose]);

  return (
    <div
      className="context-menu absolute z-50 bg-popover text-popover-foreground border rounded-md shadow-lg py-1"
      style={{ top: y, left: x }}
    >
      <Button variant="ghost" className="w-full justify-start text-sm h-8" onClick={onCreateFile}>
        <Plus className="w-4 h-4 mr-2" /> New File
      </Button>
      <Button variant="ghost" className="w-full justify-start text-sm h-8" onClick={onCreateFolder}>
        <Folder className="w-4 h-4 mr-2" /> New Folder
      </Button>
      <Button variant="ghost" className="w-full justify-start text-sm h-8" onClick={onRename}>
        <PencilSimple className="w-4 h-4 mr-2" /> Rename
      </Button>
      <Button variant="ghost" className="w-full justify-start text-sm h-8" onClick={onCopy}>
        <Copy className="w-4 h-4 mr-2" /> Copy
      </Button>
      <Button variant="ghost" className="w-full justify-start text-sm h-8" onClick={onPaste} disabled={!canPaste}>
        <Clipboard className="w-4 h-4 mr-2" /> Paste
      </Button>
      <Button variant="ghost" className="w-full justify-start text-sm h-8 text-red-500 hover:text-red-600" onClick={onDelete}>
        <Trash className="w-4 h-4 mr-2" /> Delete
      </Button>
    </div>
  );
}
