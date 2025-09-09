import React, { useCallback, useEffect, useMemo, useRef } from "react";

/**
 * InputBar - Vertically stacked layout with EQUAL MARGINS ALL AROUND
 */

export type InputBarProps = {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (v: string) => void;
  onFileUpload?: (files: FileList) => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  devMode?: boolean;
  controlHeight?: number;
  maxRows?: number;
  leftAccessories?: React.ReactNode;
  rightAccessories?: React.ReactNode;
  className?: string;
  submitOnEnter?: boolean;
};

function cn(...args: Array<string | undefined | false | null>): string {
  return args.filter(Boolean).join(" ");
}

function useAutoResize(
  ref: React.RefObject<HTMLTextAreaElement>,
  value: string,
  maxRows: number,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    
    el.style.height = "0px";
    const computed = getComputedStyle(el);
    const lineHeight = parseFloat(computed.lineHeight || "20");
    const maxHeight = lineHeight * Math.max(1, maxRows);

    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [value, ref, maxRows]);
}

export default function InputBar({
  value,
  onChange,
  onSubmit,
  onFileUpload,
  placeholder = "Message Puffin AI...",
  disabled,
  isLoading,
  devMode,
  controlHeight = 44,
  maxRows = 6,
  leftAccessories,
  rightAccessories,
  className,
  submitOnEnter = true,
}: InputBarProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useAutoResize(textareaRef, value, maxRows);

  const controlHeightPx = `${controlHeight}px`;

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!submitOnEnter) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const trimmed = value.trim();
      if (trimmed.length === 0 || disabled || isLoading) return;
      onSubmit(trimmed);
    }
  }, [submitOnEnter, value, disabled, isLoading, onSubmit]);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (trimmed.length === 0 || disabled || isLoading) return;
    onSubmit(trimmed);
  }, [value, disabled, isLoading, onSubmit]);

  const canSubmit = value.trim().length > 0 && !disabled && !isLoading;

  return (
    <div className={cn("flex flex-col w-full input-glass rounded-[24px] p-2", className)}>
      {/* Text input with equal margins */}
      <div className="mb-2 pt-4 px-4">
        <form onSubmit={handleSubmit}>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled || isLoading}
            rows={1}
            className="w-full resize-none bg-transparent outline-none border-0 px-0 py-0 leading-[1.2] text-[15px] placeholder:text-black/50 dark:placeholder:text-white/60 text-white disabled:opacity-50"
            style={{
              minHeight: `${controlHeight - 8}px`,
              maxHeight: `${controlHeight * maxRows}px`,
            }}
            aria-label="Message input"
          />
        </form>
      </div>

      {/* Icons and button with equal margins */}
      <div className="flex items-center justify-between px-2 pb-1">
        <div className="flex items-center gap-0.5">
          {leftAccessories}
        </div>

        <div className="flex items-center gap-3">
          {rightAccessories && (
            <div className="flex items-center gap-2">
              {rightAccessories}
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            onClick={(e) => {
              e.preventDefault();
              const trimmed = value.trim();
              if (trimmed.length === 0 || disabled || isLoading) return;
              onSubmit(trimmed);
            }}
            title="Send message"
            aria-label="Send message"
            className={cn(
              "inline-flex items-center justify-center rounded-full leading-none transition-all duration-150 hover:shadow-lg active:scale-95",
              "bg-zinc-200 text-zinc-900 hover:bg-zinc-300 active:bg-zinc-400",
              "dark:bg-white/90 dark:text-black dark:hover:bg-white"
            )}
            style={{ 
              height: controlHeightPx, 
              width: controlHeightPx,
              padding: 0
            }}
          >
            <svg 
              width="16" 
              height="16" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2" 
              strokeLinecap="round" 
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M22 2L11 13"/>
              <path d="M22 2l-7 20-4-9-9-4 20-7z"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
