import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  MessageCircle,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { PAGE_ACTION_META, sanitizeSuggestedPages } from '../lib/chatAssistant';
import type { MarketingPage } from '../types';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  suggestedPages?: MarketingPage[];
}

interface ChatAssistantProps {
  activePage: MarketingPage;
  onNavigatePage: (page: MarketingPage) => void;
}

const STARTER_QUESTIONS = [
  'Compare the 2 Founding 10 launch plans',
  'How does website maintenance work?',
  'What Day-One add-ons do you offer?',
  'Where can I see reviews or contact ADD?',
];

export function ChatAssistant({ activePage, onNavigatePage }: ChatAssistantProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Hey there! I am the Aubain Design and Digital AI assistant. Ask me anything about our Founding 10 pricing, website maintenance, Day-One branding add-ons, or tell me what you are looking for and I will point you right to it.',
      suggestedPages: ['pricing', 'simulator', 'testimonials'],
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const sendMessage = async (rawText: string, isRetry = false) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    setError(null);
    setLastFailedPrompt(null);

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    if (!isRetry) {
      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyForApi,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string'
            ? data.error
            : `The assistant request timed out or failed (HTTP ${res.status}). Please try again.`
        );
      }

      const replyText = typeof data.reply === 'string' ? data.reply.trim() : '';
      const suggestedPages = sanitizeSuggestedPages(data.suggestedPages);

      setMessages((prev) => [
        ...prev,
        {
          id: `model_${Date.now()}`,
          role: 'model',
          text: replyText || 'Here is where you can find more details on our site:',
          suggestedPages,
        },
      ]);
    } catch (err) {
      setLastFailedPrompt(trimmed);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to the assistant right now. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleRouteClick = (page: MarketingPage) => {
    onNavigatePage(page);
    setOpen(false);
  };

  return (
    <div className="fixed bottom-16 right-4 sm:bottom-20 sm:right-6 z-50 flex flex-col items-end">
      {open && (
        <div
          role="dialog"
          aria-label="ADD AI Assistant"
          data-testid="gemini-chat-panel"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[390px] max-h-[560px] rounded-2xl bg-[#070B14] border border-[#1E293B] shadow-2xl shadow-black/60 flex flex-col overflow-hidden text-white"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#0F172A] border-b border-[#1E293B] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
                alt="Aubain Design and Digital gaming emblem logo"
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-xl object-cover ring-1 ring-[#38BDF8]/50 bg-[#070B14] shrink-0"
              />
              <div className="min-w-0">
                <h2 className="font-display font-bold text-sm text-white leading-tight truncate">
                  ADD Site Assistant
                </h2>
                <p className="text-[11px] font-mono text-[#38BDF8] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>Powered by Gemini</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI assistant"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1E293B] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 min-h-[260px] max-h-[360px]"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  data-testid={isUser ? 'chat-msg-user' : 'chat-msg-assistant'}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      isUser
                        ? 'bg-[#2563EB] text-white rounded-br-sm'
                        : 'bg-[#0F172A] border border-[#1E293B] text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {!isUser && msg.suggestedPages && msg.suggestedPages.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 max-w-[92%]">
                      {msg.suggestedPages.map((pageId) => {
                        const meta = PAGE_ACTION_META[pageId];
                        if (!meta) return null;
                        const isHere = activePage === pageId;
                        return (
                          <button
                            key={pageId}
                            type="button"
                            data-testid={`chat-nav-${pageId}`}
                            onClick={() => handleRouteClick(pageId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#2563EB] border border-[#38BDF8]/40 text-[11px] font-bold text-[#38BDF8] hover:text-white transition-colors"
                          >
                            <span>{isHere ? `Viewing ${meta.shortLabel}` : meta.label}</span>
                            <ArrowUpRight className="w-3 h-3 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm bg-[#0F172A] border border-[#1E293B] px-3.5 py-2.5 text-xs text-slate-300 font-mono">
                  Thinking...
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-red-950/70 border border-red-500/40 px-3 py-2.5 text-xs text-red-200 flex items-center justify-between gap-3"
              >
                <span>{error}</span>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => sendMessage(lastFailedPrompt, true)}
                    className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-400/50 text-white font-semibold shrink-0 transition-colors"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Starter Quick Prompts (visible before user sends first custom question) */}
          {messages.length <= 1 && (
            <div className="px-4 pb-2.5 flex flex-wrap gap-1.5">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => sendMessage(q)}
                  className="text-left text-[11px] font-medium px-2.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-slate-300 hover:text-white transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="p-3 bg-[#0F172A] border-t border-[#1E293B] flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              placeholder="Ask about pricing, add-ons, or pages..."
              data-testid="gemini-chat-input"
              aria-label="Ask the ADD AI Assistant"
              className="flex-1 px-3.5 py-2 rounded-xl bg-[#070B14] border border-[#1E293B] text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              data-testid="gemini-chat-send"
              aria-label="Send message"
              className="p-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="gemini-chat-toggle"
        aria-expanded={open}
        aria-label={open ? 'Close ADD AI Assistant' : 'Open ADD AI Assistant'}
        className="inline-flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-2xl bg-[#070B14] hover:bg-[#0F172A] border border-[#38BDF8]/60 text-white shadow-xl shadow-[#2563EB]/25 transition-all"
      >
        <div className="w-8 h-8 rounded-xl bg-[#2563EB] flex items-center justify-center shrink-0">
          {open ? <X className="w-4 h-4 text-white" /> : <MessageCircle className="w-4 h-4 text-white" />}
        </div>
        <div className="text-left leading-tight">
          <span className="block font-display font-bold text-xs text-white">
            {open ? 'Close Chat' : 'Ask ADD AI'}
          </span>
          <span className="block text-[10px] font-mono text-[#38BDF8]">
            Questions &amp; Site Guide
          </span>
        </div>
      </button>
    </div>
  );
}
