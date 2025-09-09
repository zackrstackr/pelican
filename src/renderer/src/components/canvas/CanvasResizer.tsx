// Canvas Resizer - Phase 3 implementation with percentage-based resizing and accessibility
import React, { useState, useCallback, useRef, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { GripVertical } from 'lucide-react'

interface CanvasResizerProps {
  widthPct: number           // Current width percentage (20-80)
  onResize: (pct: number) => void  // Width change callback with percentage
  className?: string
}

const CanvasResizer: React.FC<CanvasResizerProps> = ({
  widthPct,
  onResize,
  className
}) => {
  const [isDragging, setIsDragging] = useState(false)
  const dragStartRef = useRef({ x: 0, widthPct: 0 })
  const rafRef = useRef<number>()
  
  // Throttled resize handler using requestAnimationFrame
  const throttledResize = useCallback((newPct: number) => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
    }
    
    rafRef.current = requestAnimationFrame(() => {
      const clampedPct = Math.max(20, Math.min(80, newPct))
      onResize(clampedPct)
    })
  }, [onResize])
  
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setIsDragging(true)
    dragStartRef.current = {
      x: e.clientX,
      widthPct: widthPct
    }
    
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }, [widthPct])
  
  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return
    
    const deltaX = dragStartRef.current.x - e.clientX
    const viewportWidth = window.innerWidth
    const deltaPercent = (deltaX / viewportWidth) * 100
    const newWidthPct = dragStartRef.current.widthPct + deltaPercent
    
    throttledResize(newWidthPct)
  }, [isDragging, throttledResize])
  
  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }, [])
  
  // Global mouse event handlers
  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
      
      return () => {
        document.removeEventListener('mousemove', handleMouseMove)
        document.removeEventListener('mouseup', handleMouseUp)
      }
    }
    // Always return a cleanup function to satisfy TS with exact optional returns
    return () => {}
  }, [isDragging, handleMouseMove, handleMouseUp])
  
  // Keyboard accessibility with announcements
  const handleKeyDown = useCallback((e: React.KeyboardEvent): void => {
    const step = e.shiftKey ? 5 : 2 // Shift+Arrow for 5%, Arrow for 2%
    let newPct = widthPct
    let handled = true
    
    switch (e.key) {
      case 'ArrowLeft':
        newPct = Math.min(80, widthPct + step)
        break
      case 'ArrowRight':
        newPct = Math.max(20, widthPct - step)
        break
      default:
        handled = false
        break
    }
    
    if (handled) {
      e.preventDefault()
      onResize(newPct)
      
      // Announce changes for screen readers
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const announcement = `Canvas width ${Math.round(newPct)} percent`
        const utterance = new SpeechSynthesisUtterance(announcement)
        utterance.volume = 0.3
        window.speechSynthesis.speak(utterance)
      }
    }
  }, [widthPct, onResize])
  
  // Cleanup RAF on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
      }
    }
  }, [])
  
  return (
    <div 
      className={cn(
        'relative flex flex-col w-1 bg-border hover:bg-primary/20 transition-colors cursor-col-resize group',
        isDragging && 'bg-primary/30',
        className
      )}
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="separator"
      aria-label="Resize Canvas panel"
      aria-valuenow={Math.round(widthPct)}
      aria-valuemin={20}
      aria-valuemax={80}
      aria-orientation="vertical"
      data-testid="canvas-resizer"
    >
      {/* Grip indicator */}
      <div className="flex-1 flex items-center justify-center">
        <GripVertical 
          className={cn(
            'h-8 w-4 text-muted-foreground group-hover:text-foreground transition-colors',
            isDragging && 'text-primary'
          )}
        />
      </div>
      
      {/* Width indicator when dragging */}
      {isDragging && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
          <div 
            className="bg-popover text-popover-foreground text-xs px-2 py-1 rounded shadow-md border"
            data-testid="width-indicator"
          >
            {Math.round(widthPct)}%
          </div>
        </div>
      )}
    </div>
  )
}

export default CanvasResizer
