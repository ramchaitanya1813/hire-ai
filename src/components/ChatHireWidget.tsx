import {useState} from 'react';
import {MessageSquare, Mic} from 'lucide-react';
import {ChatHireWorkspace} from './ChatHireWorkspace';
import type {ChatHireMessage, ChatHireThread} from '../types';

interface ChatHireWidgetProps {
  threads: ChatHireThread[];
  activeThreadId: string;
  onSelectThread: (threadId: string) => void;
  onCreateThread: () => string;
  onDeleteThread: (threadId: string) => void;
  onUpdateMessages: (threadId: string, messages: ChatHireMessage[], titleHint?: string) => void;
  onExpandToPage: () => void;
  onOpenVoiceAssistant?: () => void;
}

export function ChatHireWidget({
  threads,
  activeThreadId,
  onSelectThread,
  onCreateThread,
  onDeleteThread,
  onUpdateMessages,
  onExpandToPage,
  onOpenVoiceAssistant,
}: ChatHireWidgetProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {open && (
        <div
          className="fixed right-4 bottom-20 z-50 flex h-[min(600px,calc(100vh-7rem))] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-[#e6e2dc] bg-white shadow-[0_20px_60px_rgba(31,32,36,0.16)] animate-fade-up sm:right-6"
          role="dialog"
          aria-label="Chat Hire assistant"
        >
          <ChatHireWorkspace
            mode="drawer"
            threads={threads}
            activeThreadId={activeThreadId}
            onSelectThread={onSelectThread}
            onCreateThread={onCreateThread}
            onDeleteThread={onDeleteThread}
            onUpdateMessages={onUpdateMessages}
            onExpandToPage={() => {
              setOpen(false);
              onExpandToPage();
            }}
            onCloseDrawer={() => setOpen(false)}
          />
        </div>
      )}

      <div className="fixed right-4 bottom-5 z-50 flex items-center gap-2.5 sm:right-6">
        {onOpenVoiceAssistant && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenVoiceAssistant();
            }}
            aria-label="Open Voice Role Finder"
            className="inline-flex h-12 items-center gap-2 rounded-full border border-[#d6dbe6] bg-white px-4 text-sm font-medium text-[#2f3b56] shadow-[0_10px_28px_rgba(31,32,36,0.12)] transition-transform hover:scale-[1.02] hover:bg-[#e9eef7]"
          >
            <Mic className="h-4 w-4" />
            <span className="hidden sm:inline">Voice Search</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close Chat Hire' : 'Open Chat Hire'}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-[#2f3b56] px-5 text-sm font-medium text-[#fbf9f7] shadow-[0_10px_28px_rgba(47,59,86,0.28)] transition-transform hover:scale-[1.02] hover:bg-[#222b40]"
        >
          <MessageSquare className="h-4 w-4" />
          Chat Hire
        </button>
      </div>
    </>
  );
}
