import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import {
  REACTION_EMOJIS,
  type LobbyChatMessage,
  type PlatformLocale,
  type PlayerCosmetics,
} from "../types.js";
import type { FloatingReaction } from "../hooks/use-platform-room.js";
import { pt } from "../i18n.js";
import { AvatarBadge } from "./AvatarBadge.js";

export interface RoomChatAndReactionsProps {
  locale: PlatformLocale;
  currentPlayerId: string | null;
  playerCosmetics: Record<string, PlayerCosmetics>;
  messages: LobbyChatMessage[];
  unreadCount: number;
  isMobileOpen: boolean;
  floatingReactions: FloatingReaction[];
  onOpenMobile: (open: boolean) => void;
  onSendChat: (text: string) => Promise<boolean>;
  onSendReaction: (emoji: string) => Promise<boolean>;
}

export function FloatingReactionsOverlay({ reactions }: { reactions: FloatingReaction[] }) {
  if (reactions.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 h-56 overflow-hidden">
      {reactions.map((r) => (
        <div
          key={r.id}
          style={{ left: `${r.offsetX}%` }}
          className="absolute bottom-2 flex animate-bounce flex-col items-center"
        >
          <span className="text-4xl drop-shadow-lg">{r.emoji}</span>
          <span className="mt-0.5 rounded-full bg-slate-900/90 px-2 py-0.5 text-[11px] font-semibold text-slate-200 shadow">
            {r.userName}
          </span>
        </div>
      ))}
    </div>
  );
}

export function QuickReactionBar({
  onSendReaction,
}: {
  onSendReaction: (emoji: string) => Promise<boolean>;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/80 px-3 py-2">
      {REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onSendReaction(emoji)}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-xl transition hover:scale-125 hover:bg-slate-800 active:scale-95"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function ChatPanel({
  locale,
  currentPlayerId,
  playerCosmetics,
  messages,
  onSendChat,
  onCloseMobile,
}: {
  locale: PlatformLocale;
  currentPlayerId: string | null;
  playerCosmetics: Record<string, PlayerCosmetics>;
  messages: LobbyChatMessage[];
  onSendChat: (text: string) => Promise<boolean>;
  onCloseMobile?: () => void;
}) {
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText("");
    await onSendChat(trimmed);
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/90">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 font-bold text-slate-100">
          <MessageCircle className="h-4 w-4 text-indigo-400" />
          <span>{pt(locale, "chatHeader")}</span>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3.5" style={{ minHeight: "220px", maxHeight: "360px" }}>
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            {pt(locale, "chatEmpty")}
          </p>
        ) : (
          messages.map((m) => {
            const isMine = m.playerId === currentPlayerId;
            return (
              <div key={m.id} className={`flex items-start gap-2.5 ${isMine ? "flex-row-reverse" : ""}`}>
                <AvatarBadge
                  cosmetics={playerCosmetics[m.playerId]}
                  fallbackName={m.userName}
                  size="sm"
                />
                <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm ${isMine ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-100"}`}>
                  {!isMine && (
                    <div className="mb-0.5 text-[11px] font-semibold text-indigo-300">
                      {m.userName}
                    </div>
                  )}
                  <p className="break-words leading-snug">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 border-t border-slate-800 p-3">
        <input
          type="text"
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={pt(locale, "chatPlaceholder")}
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-base text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none sm:text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-3.5 py-2 text-white transition hover:bg-indigo-500"
          aria-label={pt(locale, "sendBtn")}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

export function MobileChatDrawer({
  open,
  unreadCount,
  locale,
  currentPlayerId,
  playerCosmetics,
  messages,
  onOpen,
  onSendChat,
}: {
  open: boolean;
  unreadCount: number;
  locale: PlatformLocale;
  currentPlayerId: string | null;
  playerCosmetics: Record<string, PlayerCosmetics>;
  messages: LobbyChatMessage[];
  onOpen: (open: boolean) => void;
  onSendChat: (text: string) => Promise<boolean>;
}) {
  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => onOpen(true)}
        className="fixed bottom-4 right-4 z-30 flex h-13 w-13 items-center justify-center rounded-full bg-indigo-600 p-3.5 text-white shadow-xl shadow-indigo-600/30"
      >
        <MessageCircle className="h-6 w-6" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 text-xs font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-sm">
          <div className="max-h-[82vh] w-full p-2">
            <ChatPanel
              locale={locale}
              currentPlayerId={currentPlayerId}
              playerCosmetics={playerCosmetics}
              messages={messages}
              onSendChat={onSendChat}
              onCloseMobile={() => onOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
