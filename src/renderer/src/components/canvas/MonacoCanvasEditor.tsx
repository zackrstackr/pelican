import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { detectLanguageFromExtension, getMonacoTheme, getLanguageIcon } from '../../utils/languageDetection';
import * as monaco from 'monaco-editor';
import { editor } from 'monaco-editor';
import Editor from '@monaco-editor/react';
import { useEnhancedMessageStore } from '../../stores/enhancedMessageStore';
import { cn } from '../../lib/utils';

// Monaco Environment is now handled by vite-plugin-monaco-editor
// Workers are properly loaded through the plugin

// Language services are now properly enabled through vite-plugin-monaco-editor
// TypeScript/JavaScript validation, suggestions, and diagnostics will work correctly

interface MonacoCanvasEditorProps {
  filename: string;
  content: string;
  onContentChange: (content: string) => void;
  height?: string;
  width?: string;
  theme?: 'vs-dark' | 'vs-light' | 'auto';
  readOnly?: boolean;
  minimap?: boolean;
  className?: string;
  // New Phase 4B props
  docId?: string; // Document ID for dirty tracking and autosave
  lastSavedContent?: string; // Last saved content for dirty comparison
  onSave?: (content: string) => Promise<void>; // Manual save callback
  autosaveEnabled?: boolean; // Enable autosave functionality
}

export const MonacoCanvasEditor: React.FC<MonacoCanvasEditorProps> = ({
  filename,
  content,
  onContentChange,
  height = '400px',
  width = '100%',
  theme = 'auto',
  readOnly = false,
  minimap = true,
  className = '',
  // New Phase 4B props
  docId,
  lastSavedContent = '',
  onSave,
  autosaveEnabled = true
}) => {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const [language, setLanguage] = useState('plaintext');
  const [editorTheme, setEditorTheme] = useState('vs-dark');
  
  // Canvas UI Store integration for dirty tracking and autosave
  const {
    setDirty,
    scheduleAutosave,
    clearAutosave,
    setSaving,
    isDirty,
    isSaving,
    getLastSaved
  } = useEnhancedMessageStore();
  
  // Local state for save status indication
  const [saveStatus, setSaveStatus] = useState<'idle' | 'pending' | 'saving' | 'success' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  
  // Memoized dirty state calculation
  const isDocDirty = useMemo(() => {
    if (!docId) return false;
    return content !== lastSavedContent || isDirty(docId);
  }, [content, lastSavedContent, docId, isDirty]);
  
  // Memoized saving state
  const isDocSaving = useMemo(() => {
    if (!docId) return false;
    return isSaving(docId);
  }, [docId, isSaving]);
  
  // Memoized last saved timestamp
  const lastSavedTimestamp = useMemo(() => {
    if (!docId) return null;
    return getLastSaved(docId);
  }, [docId, getLastSaved]);

  // Manual save handler (defined early to avoid hoisting issues)
  const handleManualSave = useCallback(async () => {
    if (!onSave || !docId || !isDocDirty || isDocSaving) return;
    
    try {
      setSaveStatus('saving');
      setSaveError(null);
      setSaving(docId, true);
      
      const currentContent = editorRef.current?.getValue() || content;
      await onSave(currentContent);
      
      setSaveStatus('success');
      clearAutosave(docId); // Clear any pending autosave
      
      // Emit manual save telemetry
      window.dispatchEvent(new CustomEvent('canvas:saved', {
        detail: { docId, size: currentContent.length, manual: true }
      }));
      
    } catch (error) {
      console.error('Manual save failed:', error);
      setSaveStatus('error');
      setSaveError(error instanceof Error ? error.message : 'Save failed');
      
      // Emit failure telemetry
      window.dispatchEvent(new CustomEvent('canvas:save_failed', {
        detail: { docId, error: error instanceof Error ? error.message : String(error), manual: true }
      }));
    } finally {
      if (docId) {
        setSaving(docId, false);
      }
    }
  }, [onSave, docId, isDocDirty, isDocSaving, content, setSaving, clearAutosave]);

  // Detect language from filename
  useEffect(() => {
    const detectedLang = detectLanguageFromExtension(filename);
    setLanguage(detectedLang);
  }, [filename]);

  // Set theme based on system preference or manual setting
  useEffect(() => {
    if (theme === 'auto') {
      const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      // Theme is determined internally; keep API stable
      setEditorTheme(getMonacoTheme());
    } else {
      setEditorTheme(theme);
    }
  }, [theme]);

  // Dirty tracking effect
  useEffect(() => {
    if (!docId) return;
    
    const isDirtyNow = content !== lastSavedContent;
    setDirty(docId, isDirtyNow);
    
    // Update save status based on dirty state
    if (!isDirtyNow && saveStatus === 'success') {
      // Keep success status briefly then reset
      const timer = setTimeout(() => setSaveStatus('idle'), 2000);
      return () => clearTimeout(timer);
    }
    // Return undefined for other code paths
    return undefined;
  }, [content, lastSavedContent, docId, setDirty, saveStatus]);

  // Autosave scheduling effect
  useEffect(() => {
    if (!docId || !autosaveEnabled || readOnly || !isDocDirty) return;
    
    setSaveStatus('pending');
    setSaveError(null);
    
    // Clear any existing autosave timer
    clearAutosave(docId);
    
    // Schedule new autosave with debounced content getter
    scheduleAutosave(docId, () => editorRef.current?.getValue() || content);
    
    return () => {
      clearAutosave(docId);
    };
  }, [content, docId, autosaveEnabled, readOnly, isDocDirty, scheduleAutosave, clearAutosave]);

  // Listen for autosave events to update UI status
  useEffect(() => {
    if (!docId) return;
    
    const handleAutosaved = (event: CustomEvent) => {
      if (event.detail.docId === docId) {
        setSaveStatus('success');
        setSaveError(null);
      }
    };
    
    const handleAutosaveFailed = (event: CustomEvent) => {
      if (event.detail.docId === docId) {
        setSaveStatus('error');
        setSaveError(event.detail.error || 'Save failed');
      }
    };
    
    window.addEventListener('canvas:autosaved', handleAutosaved as EventListener);
    window.addEventListener('canvas:autosave_failed', handleAutosaveFailed as EventListener);
    
    return () => {
      window.removeEventListener('canvas:autosaved', handleAutosaved as EventListener);
      window.removeEventListener('canvas:autosave_failed', handleAutosaveFailed as EventListener);
    };
  }, [docId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (docId) {
        clearAutosave(docId);
      }
    };
  }, [docId, clearAutosave]);

  const handleEditorDidMount = useCallback((editor: editor.IStandaloneCodeEditor, m: typeof monaco) => {
    editorRef.current = editor;
    
    // Configure editor options for Canvas mode
    editor.updateOptions({
      minimap: { enabled: minimap },
      wordWrap: 'on',
      automaticLayout: true,
      scrollBeyondLastLine: false,
      fontSize: 14,
      fontFamily: 'JetBrains Mono, Monaco, Menlo, "Ubuntu Mono", monospace',
      lineHeight: 1.6,
      tabSize: 2,
      insertSpaces: true,
      bracketPairColorization: { enabled: true },
      suggest: {
        showInlineDetails: true
      },
      quickSuggestions: {
        other: true,
        comments: false,
        strings: false
      },
      readOnly
    });

    // Add custom keybindings for Canvas mode
    editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, () => {
      // Trigger manual save
      handleManualSave();
    });

    // Add context menu items
    editor.addAction({
      id: 'canvas-format-document',
      label: 'Format Document',
      keybindings: [
        m.KeyMod.CtrlCmd | m.KeyMod.Shift | m.KeyCode.KeyF
      ],
      run: () => {
        const formatAction = editor.getAction('editor.action.formatDocument');
        if (formatAction) {
          formatAction.run();
        }
      }
    });

  }, [minimap, readOnly, handleManualSave]);



  const handleEditorChange = useCallback((value: string | undefined) => {
    if (value !== undefined) {
      onContentChange(value);
    }
  }, [onContentChange]);

  const getEditorValue = useCallback(() => {
    return editorRef.current?.getValue() || '';
  }, []);

  // Focus editor method (useful for Canvas integration)
  const focusEditor = useCallback(() => {
    editorRef.current?.focus();
  }, []);

  return (
    <div className={`monaco-canvas-editor ${className}`} style={{ width, height }}>
      {/* File info header with status indicators */}
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-800 border-b border-gray-700 text-sm">
        <span className="text-lg">{getLanguageIcon(language)}</span>
        <span className={cn(
          "text-gray-300",
          isDocDirty && "text-white font-medium"
        )}>{filename}</span>
        
        {/* Dirty indicator */}
        {isDocDirty && (
          <>
            <span className="text-gray-500">•</span>
            <span className="text-yellow-400 text-xs">MODIFIED</span>
          </>
        )}
        
        {/* Save status indicator */}
        {docId && (
          <>
            <span className="text-gray-500">•</span>
            {saveStatus === 'pending' && (
              <span className="text-blue-400 text-xs flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></div>
                AUTOSAVE PENDING
              </span>
            )}
            {saveStatus === 'saving' && (
              <span className="text-blue-500 text-xs flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-spin border border-transparent border-t-white"></div>
                SAVING
              </span>
            )}
            {saveStatus === 'success' && (
              <span className="text-green-400 text-xs">SAVED</span>
            )}
            {saveStatus === 'error' && (
              <span className="text-red-400 text-xs" title={saveError || 'Save failed'}>
                SAVE FAILED
              </span>
            )}
          </>
        )}
        
        <span className="text-gray-500">•</span>
        <span className="text-gray-400 capitalize">{language}</span>
        
        {readOnly && (
          <>
            <span className="text-gray-500">•</span>
            <span className="text-orange-400 text-xs">READ ONLY</span>
          </>
        )}
        
        {/* Last saved timestamp */}
        {lastSavedTimestamp && (
          <>
            <span className="text-gray-500">•</span>
            <span className="text-gray-500 text-xs">
              Last saved: {new Date(lastSavedTimestamp).toLocaleTimeString()}
            </span>
          </>
        )}
      </div>

      {/* Monaco Editor */}
      <div style={{ height: `calc(${height} - 40px)` }}>
        <Editor
          height="100%"
          language={language}
          value={content}
          theme={editorTheme}
          onMount={handleEditorDidMount}
          onChange={handleEditorChange}
          options={{
            automaticLayout: true,
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            lineNumbers: 'on',
            glyphMargin: false, // Disable for performance
            folding: true,
            renderLineHighlight: 'line', // Reduce to 'line' for performance
            renderWhitespace: 'none', // Disable for performance
            contextmenu: false, // Disable for performance
            mouseWheelZoom: false, // Disable for performance
            smoothScrolling: false, // Disable for performance
            cursorBlinking: 'blink', // Use simple blink for performance
            cursorSmoothCaretAnimation: 'off', // Disable for performance
            minimap: { enabled: minimap },
            readOnly,
            // Performance optimizations
            wordBasedSuggestions: 'off',
            parameterHints: { enabled: false },
            quickSuggestions: false,
            suggestOnTriggerCharacters: false,
            acceptSuggestionOnEnter: 'off',
            tabCompletion: 'off',
            wordBasedSuggestionsOnlySameLanguage: false,
            // Disable features that cause lag
            hover: { enabled: false },
            links: false,
            colorDecorators: false,
            codeLens: false,
          }}
          loading={
            <div className="flex items-center justify-center h-full bg-gray-900 text-gray-400">
              <div className="text-center">
                <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-2"></div>
                <p>Loading Monaco Editor...</p>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
};

// Functions getEditorValue and focusEditor are already defined above

export default MonacoCanvasEditor;
