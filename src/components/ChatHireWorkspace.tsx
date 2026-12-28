import {useEffect, useRef, useState, type FormEvent, type KeyboardEvent} from 'react';
import {
  AlertCircle,
  ArrowUp,
  Check,
  Copy,
  Maximize2,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {MarkdownMessage} from './MarkdownMessage';
import type {ChatHireMessage, ChatHireThread} from '../types';

const STARTER_PROMPTS = [
  {
    label: 'Explain a concept',
    prompt: 'Explain how quantum computing differs from classical computing in plain English.',
  },
  {
    label: 'Write code',
    prompt: 'Write a clean TypeScript debounce hook for React and explain how it works.',
  },
  {
    label: 'Career & interviews',
    prompt: 'Help me prepare strong answers for a senior system design interview.',
  },
  {
    label: 'Draft & brainstorm',
    prompt: 'Draft a concise, confident follow-up email after a great final-round interview.',
  },
];

function createId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

interface ChatHireWorkspaceProps {
  mode: 'page' | 'drawer';
  threads: ChatHireThread[];
  activeThreadId: string;
  onSelectThread: (threadId: string) => void;
  onCreateThread: () => string;
  onDeleteThread: (threadId: string) => void;
  onUpdateMessages: (threadId: string, messages: ChatHireMessage[], titleHint?: string) => void;
  onExpandToPage?: () => void;
  onCloseDrawer?: () => void;
}

export function ChatHireWorkspace({
  mode,
  threads,
  activeThreadId,
  onSelectThread,
  onCreateThread,
  onDeleteThread,
  onUpdateMessages,
  onExpandToPage,
  onCloseDrawer,
}: ChatHireWorkspaceProps) {
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(mode === 'page');

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];
  const messages = activeThread?.messages ?? [];

  useEffect(() => {
    endRef.current?.scrollIntoView({behavior: streaming ? 'auto' : 'smooth', block: 'end'});
  }, [messages.length, messages[messages.length - 1]?.content, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const resizeTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const sendPrompt = async (promptText: string, baseMessages?: ChatHireMessage[]) => {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;

    const targetThreadId = activeThread?.id ?? onCreateThread();
    const priorMessages = baseMessages ?? messages;

    const userMessage: ChatHireMessage = {
      id: createId(),
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const assistantMessageId = createId();
    const assistantPlaceholder: ChatHireMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [...priorMessages, userMessage, assistantPlaceholder];
    const titleHint = priorMessages.length === 0 ? trimmed.slice(0, 48) : undefined;
    onUpdateMessages(targetThreadId, nextMessages, titleHint);

    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setErrorMsg('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: controller.signal,
        body: JSON.stringify({
          messages: [...priorMessages, userMessage].map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!response.ok) {
        let message = 'Chat Hire could not answer right now. Please try again.';
        try {
          const errJson = (await response.json()) as {error?: string};
          if (errJson.error) message = errJson.error;
        } catch {
          // Use generic message
        }
        onUpdateMessages(targetThreadId, [...priorMessages, userMessage], titleHint);
        setErrorMsg(message);
        return;
      }

      if (!response.body) {
        onUpdateMessages(targetThreadId, [...priorMessages, userMessage], titleHint);
        setErrorMsg('Streaming response body was empty. Please try again.');
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream: true});

        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const chunk of parts) {
          const line = chunk
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!line) continue;
          const rawJson = line.slice(6).trim();
          if (!rawJson) continue;

          try {
            const event = JSON.parse(rawJson) as {
              type: 'delta' | 'done' | 'error';
              text?: string;
              error?: string;
            };

            if (event.type === 'delta' && event.text) {
              accumulated += event.text;
              onUpdateMessages(
                targetThreadId,
                [
                  ...priorMessages,
                  userMessage,
                  {...assistantPlaceholder, content: accumulated},
                ],
                titleHint,
              );
            } else if (event.type === 'error') {
              setErrorMsg(event.error || 'Chat Hire encountered an error.');
              if (!accumulated) {
                onUpdateMessages(targetThreadId, [...priorMessages, userMessage], titleHint);
              }
            }
          } catch {
            // Skip malformed SSE frame
          }
        }
      }

      if (!accumulated && !controller.signal.aborted) {
        onUpdateMessages(targetThreadId, [...priorMessages, userMessage], titleHint);
      }
    } catch (err) {
      if ((err as {name?: string})?.name === 'AbortError') {
        return;
      }
      onUpdateMessages(targetThreadId, [...priorMessages, userMessage], titleHint);
      setErrorMsg('Network error while connecting to Chat Hire. Please try again.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setStreaming(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  };

  const handleRegenerate = () => {
    if (streaming || messages.length === 0) return;
    let lastUserIndex = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserIndex = i;
        break;
      }
    }
    if (lastUserIndex === -1) return;
    const prior = messages.slice(0, lastUserIndex);
    const prompt = messages[lastUserIndex].content;
    void sendPrompt(prompt, prior);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      window.setTimeout(() => setCopiedMsgId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const containerClass =
    mode === 'page'
      ? 'mx-auto flex h-[calc(100vh-4.5rem)] max-w-6xl overflow-hidden px-0 sm:px-6 sm:py-5'
      : 'flex h-full flex-col overflow-hidden bg-[#fbf9f7]';

  return (
    <div className={containerClass}>
      <div
        className={`flex w-full overflow-hidden bg-white ${
          mode === 'page'
            ? 'sm:rounded-3xl sm:border sm:border-[#e6e2dc] sm:shadow-[0_8px_32px_rgba(31,32,36,0.04)]'
            : 'h-full'
        }`}
      >
        {/* History Sidebar (Full page mode) */}
        {mode === 'page' && sidebarOpen && (
          <aside className="flex w-64 shrink-0 flex-col border-r border-[#efebe4] bg-[#fbf9f7]">
            <div className="flex items-center justify-between border-b border-[#efebe4] px-4 py-3.5">
              <span className="font-display text-lg font-medium text-[#1f2024]">
                Chat Hire
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Hide chat history"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5a5e68] hover:bg-[#efebe4] hover:text-[#1f2024]"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  onCreateThread();
                }}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#2f3b56] px-4 text-xs font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40]"
              >
                <Plus className="h-4 w-4" />
                New Chat
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-3">
              <p className="px-2 pb-1.5 text-[11px] font-medium text-[#787d87]">Recent</p>
              <ul className="space-y-1">
                {threads.map((thread) => {
                  const isActive = thread.id === activeThread?.id;
                  return (
                    <li
                      key={thread.id}
                      className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                        isActive
                          ? 'bg-[#e9eef7] font-medium text-[#1f2024]'
                          : 'text-[#464a54] hover:bg-[#f1ede7]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg('');
                          onSelectThread(thread.id);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#5a5e68]" />
                        <span className="truncate">{thread.title}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteThread(thread.id)}
                        aria-label={`Delete ${thread.title}`}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#787d87] opacity-0 transition-opacity hover:bg-[#f6e9e6] hover:text-[#6e2f27] group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        )}

        {/* Main Chat Area */}
        <div className="flex min-w-0 flex-1 flex-col bg-white">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#efebe4] px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              {mode === 'page' && !sidebarOpen && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Show chat history"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5a5e68] hover:bg-[#f1ede7] hover:text-[#1f2024]"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              )}
              <div className="min-w-0">
                <h2 className="truncate font-display text-lg font-medium text-[#1f2024]">
                  Chat Hire
                </h2>
                <p className="truncate text-[11px] text-[#5a5e68]">
                  Ask anything — coding, science, writing, brainstorming, or careers
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  onCreateThread();
                }}
                title="Start new chat"
                aria-label="New chat"
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#e6e2dc] px-3 text-xs font-medium text-[#1f2024] hover:bg-[#f4f1ec]"
              >
                <Plus className="h-3.5 w-3.5" />
                {mode === 'page' && <span className="hidden sm:inline">New</span>}
              </button>
              {mode === 'drawer' && onExpandToPage && (
                <button
                  type="button"
                  onClick={onExpandToPage}
                  aria-label="Open full Chat Hire page"
                  title="Expand"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e6e2dc] text-[#1f2024] hover:bg-[#f4f1ec]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              )}
              {mode === 'drawer' && onCloseDrawer && (
                <button
                  type="button"
                  onClick={onCloseDrawer}
                  aria-label="Close Chat Hire"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e6e2dc] text-[#1f2024] hover:bg-[#f4f1ec]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            {messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
                <h1
                  className={`font-display font-medium text-[#1f2024] ${
                    mode === 'page' ? 'text-3xl sm:text-4xl' : 'text-2xl'
                  }`}
                >
                  What can I help with today?
                </h1>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-[#5a5e68]">
                  Chat Hire is your all-purpose assistant. Ask about any subject—code, math,
                  research, writing, daily questions, or career strategy.
                </p>

                <div
                  className={`mt-7 grid w-full gap-2.5 text-left ${
                    mode === 'page' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void sendPrompt(item.prompt)}
                      className="rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] p-4 transition-colors hover:border-[#cfd8ea] hover:bg-[#e9eef7]/50"
                    >
                      <span className="block text-xs font-semibold text-[#2f3b56]">
                        {item.label}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-[#464a54]">
                        {item.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-6">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastAssistant =
                    !isUser && idx === messages.length - 1;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      {isUser ? (
                        <div className="max-w-[85%] rounded-2xl bg-[#2f3b56] px-4 py-3 text-[14.5px] leading-relaxed text-[#fbf9f7] whitespace-pre-wrap">
                          {msg.content}
                        </div>
                      ) : (
                        <div className="w-full space-y-2">
                          <span className="text-[11px] font-semibold text-[#2f3b56]">
                            Chat Hire
                          </span>
                          <div className="rounded-2xl border border-[#efebe4] bg-[#fbf9f7] px-4 py-3.5 sm:px-5">
                            {msg.content ? (
                              <MarkdownMessage content={msg.content} />
                            ) : (
                              <p className="text-sm text-[#787d87]">Thinking...</p>
                            )}
                          </div>
                          {msg.content && !streaming && (
                            <div className="flex items-center gap-2 pl-1">
                              <button
                                type="button"
                                onClick={() => void handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[#5a5e68] hover:bg-[#f1ede7] hover:text-[#1f2024]"
                              >
                                {copiedMsgId === msg.id ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copy
                                  </>
                                )}
                              </button>
                              {isLastAssistant && (
                                <button
                                  type="button"
                                  onClick={handleRegenerate}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[#5a5e68] hover:bg-[#f1ede7] hover:text-[#1f2024]"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  Regenerate
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
            )}
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div className="px-4 pb-2 sm:px-6">
              <div
                className="mx-auto flex max-w-3xl items-start gap-2 rounded-2xl bg-[#f6e9e6] px-4 py-2.5 text-xs font-medium text-[#6e2f27]"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            </div>
          )}

          {/* Sticky Composer */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-[#efebe4] bg-white px-4 py-3.5 sm:px-6"
          >
            <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-[#dfd9d0] bg-[#fbf9f7] p-2 focus-within:border-[#2f3b56]">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  resizeTextarea();
                }}
                onKeyDown={handleKeyDown}
                placeholder="Message Chat Hire..."
                aria-label="Message Chat Hire"
                className="max-h-40 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-[#1f2024] placeholder:text-[#8c9099] focus:outline-none"
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  aria-label="Stop generating"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2f3b56] text-[#fbf9f7] hover:bg-[#222b40]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2f3b56] text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="mx-auto mt-1.5 max-w-3xl text-center text-[10px] text-[#787d87]">
              Chat Hire can make mistakes. Verify important facts and code.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
