import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, RefreshCw, FileText, Clock, Shield, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface RecoveryFile {
  path: string;
  content: string;
  lastModified: string;
  size: number;
  isUnsaved?: boolean;
}

interface RecoverySession {
  sessionId: string;
  timestamp: string;
  files: RecoveryFile[];
  metadata?: {
    workspace?: string;
    activeFile?: string;
    userAction?: string;
  };
}

interface RecoveryDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onRestore: (session: RecoverySession, selectedFiles: string[]) => Promise<void>;
  onDiscard: (sessionId: string) => Promise<void>;
  recoverySessions: RecoverySession[];
  isLoading?: boolean;
}

const RecoveryDialog: React.FC<RecoveryDialogProps> = ({
  isOpen,
  onClose,
  onRestore,
  onDiscard,
  recoverySessions,
  isLoading = false
}) => {
  const [selectedSession, setSelectedSession] = useState<RecoverySession | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (recoverySessions.length > 0 && !selectedSession) {
      // Auto-select the most recent session
      const mostRecent = recoverySessions.sort((a, b) => 
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )[0];
      setSelectedSession(mostRecent);
      // Pre-select all unsaved files
      setSelectedFiles(mostRecent.files.filter(f => f.isUnsaved).map(f => f.path));
    }
  }, [recoverySessions, selectedSession]);

  const handleRestore = async () => {
    if (!selectedSession || selectedFiles.length === 0) return;
    
    setIsRestoring(true);
    try {
      await onRestore(selectedSession, selectedFiles);
      onClose();
    } catch (error) {
      console.error('Recovery failed:', error);
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDiscard = async () => {
    if (!selectedSession) return;
    
    try {
      await onDiscard(selectedSession.sessionId);
      onClose();
    } catch (error) {
      console.error('Failed to discard recovery session:', error);
    }
  };

  const toggleFileSelection = (filePath: string) => {
    setSelectedFiles(prev => 
      prev.includes(filePath) 
        ? prev.filter(p => p !== filePath)
        : [...prev, filePath]
    );
  };

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString();
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (isLoading) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-md">
          <div className="flex items-center justify-center p-8">
            <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
            <span className="ml-3 text-sm text-muted-foreground">
              Checking for recovery data...
            </span>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (recoverySessions.length === 0) {
    return null; // No recovery needed
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            Canvas Recovery
          </DialogTitle>
          <DialogDescription>
            Unsaved changes were detected from a previous session. 
            Would you like to restore your work?
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-4 h-[500px]">
          {/* Sessions Sidebar */}
          <div className="w-1/3 border-r pr-4">
            <h3 className="font-medium mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Recovery Sessions
            </h3>
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {recoverySessions.map((session) => (
                <motion.div
                  key={session.sessionId}
                  className={cn(
                    "p-3 rounded-lg border cursor-pointer transition-colors",
                    selectedSession?.sessionId === session.sessionId
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-950"
                      : "border-border hover:border-blue-300"
                  )}
                  onClick={() => {
                    setSelectedSession(session);
                    setSelectedFiles(session.files.filter(f => f.isUnsaved).map(f => f.path));
                  }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="text-sm font-medium">
                    {formatTimestamp(session.timestamp)}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {session.files.length} files • {session.files.filter(f => f.isUnsaved).length} unsaved
                  </div>
                  {session.metadata?.workspace && (
                    <div className="text-xs text-muted-foreground mt-1 truncate">
                      {session.metadata.workspace}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          </div>

          {/* Files List */}
          <div className="flex-1">
            {selectedSession && (
              <>
                <h3 className="font-medium mb-3 flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Files to Restore
                </h3>
                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {selectedSession.files.map((file) => (
                    <motion.div
                      key={file.path}
                      className={cn(
                        "p-3 rounded-lg border transition-colors",
                        file.isUnsaved 
                          ? "border-amber-200 bg-amber-50 dark:bg-amber-950" 
                          : "border-border"
                      )}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selectedFiles.includes(file.path)}
                          onChange={() => toggleFileSelection(file.path)}
                          className="rounded border-border"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="font-medium text-sm truncate">
                              {file.path}
                            </div>
                            {file.isUnsaved && (
                              <span className="text-xs bg-amber-100 text-amber-800 px-2 py-1 rounded">
                                Unsaved
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">
                            {formatFileSize(file.size)} • Modified {formatTimestamp(file.lastModified)}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between pt-4 border-t">
          <div className="text-xs text-muted-foreground flex items-center gap-1">
            <Shield className="h-3 w-3" />
            Recovery data is stored locally and encrypted
          </div>
          
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleDiscard}
              disabled={isRestoring}
            >
              Discard
            </Button>
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isRestoring}
            >
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
            <Button
              onClick={handleRestore}
              disabled={selectedFiles.length === 0 || isRestoring}
            >
              {isRestoring ? (
                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Restore {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default RecoveryDialog;
