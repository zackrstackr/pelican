import React, { useState } from 'react'
import { User, Robot, ThumbsUp, ThumbsDown, Copy, Pencil, Check, X, Code } from 'phosphor-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

import { Message } from '@/types/chat'
import { useEnhancedMessageStore } from '@/stores/enhancedMessageStore'

interface ChatMessageListProps {
  messages: Message[]
  onMessageCorrection: (messageId: string, newContent: string) => void
  onMessageReaction: (messageId: string, reaction: string) => void
  isThinking?: boolean
  streamingMessage?: string
}

interface MessageBubbleProps {
  message: Message
  onCorrection: (messageId: string, newContent: string) => void
  onReaction: (messageId: string, reaction: string) => void
  previousRole?: 'user' | 'assistant' | 'system' | undefined
  onRetry?: (messageId: string) => void
}

const TypingIndicator: React.FC = () => (
  <div className="flex items-center space-x-3 px-4 py-2">
    <div className="w-6 h-6 rounded-full bg-white/5 flex items-center justify-center">
      <Robot size={14} className="text-white/60" />
    </div>
    <div className="flex space-x-1">
      <div className="w-1 h-1 bg-white/40 rounded-full animate-bounce" />
      <div
        className="w-1 h-1 bg-white/40 rounded-full animate-bounce"
        style={{ animationDelay: '0.1s' }}
      />
      <div
        className="w-1 h-1 bg-white/40 rounded-full animate-bounce"
        style={{ animationDelay: '0.2s' }}
      />
    </div>
    <span className="text-xs text-white/50">thinking...</span>
  </div>
)

const MessageBubble: React.FC<MessageBubbleProps> = ({ message, onCorrection, onReaction, previousRole, onRetry }) => {
  const [isEditing, setIsEditing] = useState(false)
  const [editContent, setEditContent] = useState(message.content)
  const [showActions, setShowActions] = useState(false)

  const handleCopyToClipboard = () => {
    navigator.clipboard.writeText(message.content)
    // TODO: Show toast notification
  }

  const handleSaveEdit = () => {
    if (editContent.trim() !== message.content) {
      onCorrection(message.id, editContent.trim())
    }
    setIsEditing(false)
  }

  const handleCancelEdit = () => {
    setEditContent(message.content)
    setIsEditing(false)
  }

  const formatMessageContent = (content: string) => {
    return (
      content
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code class="bg-muted px-1 py-0.5 rounded text-sm">$1</code>')
        .replace(
          /```([\s\S]*?)```/g,
          '<pre class="bg-muted p-3 rounded-lg overflow-x-auto"><code>$1</code></pre>'
        )
        .replace(/\n/g, '<br>')
    )
  }

  const isUser = message.role === 'user'
  const isSystem = message.role === 'system'
  const isNewSender = Boolean(previousRole && previousRole !== message.role)
  const timestamp = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : ''

  return (
    <div
      className={cn('w-full flex', isUser ? 'justify-end' : 'justify-start')}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
      style={{ marginTop: isNewSender ? 14 : 6 }}
    >
      <div
        className={cn(
          'group relative p-4 chat-bubble transition-all duration-200 ease-out',
          'bubble',
          isSystem
            ? 'glass-panel text-body mx-auto'
            : isUser
              ? 'bubble--out bubble--ring'
              : 'bubble--in',
          'max-w-[72ch]'
        )}
      >
        <div className="flex space-x-3">
          {!isSystem && (
            <div
              className={cn(
                'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border',
                'bg-transparent border-[var(--border)]'
              )}
            >
              {isUser ? <User size={18} /> : <Robot size={18} />}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center space-x-2 mb-1">
              <span className="font-medium text-sm text-body">
                {isUser ? 'You' : isSystem ? 'System' : 'Assistant'}
              </span>
              {(message.model || message.metadata?.model) && (
                <Badge variant="outline" className="text-xs">
                  {message.model || message.metadata?.model}
                </Badge>
              )}
              {message.metadata?.corrected && (
                <Badge variant="secondary" className="text-xs">
                  Edited
                </Badge>
              )}
            </div>

            {isEditing ? (
              <div className="space-y-2">
                <Textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="min-h-[60px]"
                />
                <div className="flex space-x-2">
                  <Button size="sm" onClick={handleSaveEdit}>
                    <Check size={14} className="mr-1" />
                    Save
                  </Button>
                  <Button size="sm" variant="outline" onClick={handleCancelEdit}>
                    <X size={14} className="mr-1" />
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <div
                  className="prose prose-sm max-w-none text-body"
                  dangerouslySetInnerHTML={{
                    __html: formatMessageContent(
                      message.metadata?.canvasHandled
                        ? (message.displayContent || message.content.replace(/```[\s\S]*?```/g, '').trim())
                        : message.content
                    )
                  }}
                />

                {message.metadata?.canvasHandled && message.metadata?.files && message.metadata.files.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {message.metadata.files.map((file: any, index: number) => (
                      <Badge key={index} variant="secondary" className="text-xs flex items-center gap-1">
                        <Code size={12} />
                        {file.path || `file-${index + 1}.${file.language}`}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Error banners for stall/timeout */}
            {message.error && (message.metadata?.errorCode === 'CHAT_STALL' || message.metadata?.errorCode === 'CHAT_TIMEOUT') && (
              <div className="mt-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive text-sm flex items-center justify-between">
                <span>
                  {message.metadata?.errorCode === 'CHAT_STALL' ? 'Stream stalled' : 'Stream timed out'}
                  {message.metadata?.traceId && (
                    <span className="ml-2 text-xs opacity-70">trace: {message.metadata.traceId}</span>
                  )}
                </span>
                {/* Optional retry action via global event */}
                <RetryButton messageId={message.id} />
              </div>
            )}

            {message.metadata?.tokens && (
              <div className="mt-2 text-xs text-secondary">
                ~{message.metadata.tokens} tokens
              </div>
            )}
            {timestamp && (
              <div className={cn('mt-1 text-[11px] text-[var(--muted)]', isUser ? 'text-right' : 'text-left')}>
                {timestamp}
              </div>
            )}
          </div>

          {showActions && !isEditing && (
            <div className="flex space-x-1 opacity-100 group-hover:opacity-100 transition-opacity">
              <Button size="sm" variant="ghost" onClick={handleCopyToClipboard}>
                <Copy size={14} />
              </Button>
              {!isSystem && (
                <>
                  <Button size="sm" variant="ghost" onClick={() => setIsEditing(true)}>
                    <Pencil size={14} />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onReaction(message.id, 'like')}>
                    <ThumbsUp size={14} />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onReaction(message.id, 'dislike')}>
                    <ThumbsDown size={14} />
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ChatMessageList({
  messages = [],
  onMessageCorrection,
  onMessageReaction,
  isThinking,
  streamingMessage
}: ChatMessageListProps) {
  const handleRetry = (messageId: string) => {
    window.dispatchEvent(new CustomEvent('chat:retry', { detail: { messageId } }))
  }
  return (
    <div className="flex flex-col gap-1 py-3">
      {messages.map((message, idx) => (
        <MessageBubble
          key={message.id}
          message={message}
          onCorrection={onMessageCorrection}
          onReaction={onMessageReaction}
          previousRole={idx > 0 ? messages[idx - 1].role : undefined}
          onRetry={handleRetry}
        />
      ))}

      {isThinking && <TypingIndicator />}

      {streamingMessage && (
        <div className="p-4 bg-muted/20">
          <div className="flex space-x-3">
            <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center">
              <Robot size={18} />
            </div>
            <div className="flex-1">
              <div className="font-medium text-sm mb-1">Assistant</div>
              <div className="text-foreground">
                {streamingMessage}
                <span className="animate-pulse">|</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ChatMessageList

function RetryButton({ messageId }: { messageId: string }) {
  const lastRetryAt = useEnhancedMessageStore(s => s.lastRetryAt)
  const cooldownSec = useEnhancedMessageStore(s => s.retryCooldownSec)
  const isMessageRetried = useEnhancedMessageStore(s => s.isMessageRetried)
  const hydrated = useEnhancedMessageStore(s => s.hydrated)
  const retried = isMessageRetried ? isMessageRetried(messageId) : false
  const now = Date.now()
  const remainingSec = Math.ceil(Math.max(0, ((lastRetryAt||0) + (cooldownSec||30)*1000 - now)/1000))
  const disabled = !hydrated || remainingSec > 0 || retried
  return (
    <div className="flex items-center gap-2">
      {retried && <Badge variant="secondary" className="text-xs" title="This failed message was already retried. One retry per message. Other retries are gated by session cooldown.">Retried</Badge>}
      <Button size="sm" variant="outline" disabled={disabled} onClick={() => window.dispatchEvent(new CustomEvent('chat:retry', { detail: { messageId } }))}>
        {disabled ? (retried ? 'Locked' : `Retry (${remainingSec}s)`) : 'Retry'}
      </Button>
    </div>
  )
}
