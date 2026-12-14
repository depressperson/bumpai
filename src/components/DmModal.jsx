import React, { useEffect, useRef, useState } from 'react';
import { X, Send, MessageCircle } from 'lucide-react';
import { api, getSessionToken } from '../api';
import { useI18n } from '../i18n';

export default function DmModal({ user, initialPeerId = null, onClose }) {
  const { lang } = useI18n();
  const isZh = lang === 'zh';
  const [threads, setThreads] = useState([]);
  const [activePeerId, setActivePeerId] = useState(initialPeerId);
  const [peerInfo, setPeerInfo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  async function loadThreads() {
    const res = await api.getDmThreads();
    setThreads(res.threads || []);
    if (!activePeerId && res.threads?.length) {
      setActivePeerId(res.threads[0].peerId);
    }
  }

  async function loadConversation(pid) {
    if (!pid) return;
    const res = await api.getDirectMessages(pid);
    setPeerInfo(res.peer);
    setMessages(res.messages || []);
    loadThreads().catch(() => {});
  }

  useEffect(() => {
    loadThreads().catch(() => {});
  }, []);

  useEffect(() => {
    if (activePeerId) loadConversation(activePeerId).catch(() => {});
  }, [activePeerId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    const tok = getSessionToken();
    const es = new EventSource(tok ? `/api/events?token=${encodeURIComponent(tok)}` : '/api/events');
    es.addEventListener('dm_message', (e) => {
      const data = JSON.parse(e.data);
      if (data.fromUserId === user.id || data.toUserId === user.id) {
        loadThreads().catch(() => {});
        const peer = data.fromUserId === user.id ? data.toUserId : data.fromUserId;
        if (peer === activePeerId) {
          setMessages((prev) =>
            prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
          );
        }
      }
    });
    return () => es.close();
  }, [activePeerId, user.id]);

  async function handleSend(e) {
    e.preventDefault();
    if (!draft.trim() || !activePeerId) return;
    const text = draft.trim();
    setDraft('');
    setSending(true);
    try {
      const res = await api.sendDirectMessage(activePeerId, text);
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      loadThreads().catch(() => {});
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4">
      <div className="relative flex h-[76vh] w-full max-w-3xl overflow-hidden rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] shadow-2xl">
        {/* Left threads */}
        <div className="flex w-64 shrink-0 flex-col border-r border-[#E2DBD0] bg-white">
          <div className="flex items-center justify-between border-b border-[#E2DBD0] px-4 py-3.5">
            <span className="flex items-center gap-2 text-sm font-bold text-[#141210]">
              <MessageCircle className="h-4 w-4 text-[#E5482E]" />
              {isZh ? '1v1 私信' : 'Direct Messages'}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {threads.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#8C8479]">
                {isZh ? '暂无私信，去房间右侧点击任意成员即可发起私信！' : 'No DMs yet. Click any peer in a live room to start chatting!'}
              </div>
            ) : (
              threads.map((th) => (
                <button
                  key={th.peerId}
                  onClick={() => setActivePeerId(th.peerId)}
                  className={`flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left transition ${
                    activePeerId === th.peerId ? 'bg-[#EFEAE0]' : 'hover:bg-[#FAF8F4]'
                  }`}
                >
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: th.avatarColor }}
                  >
                    {th.displayName.slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-xs font-bold text-[#141210]">{th.displayName}</span>
                      {th.unreadCount > 0 && (
                        <span className="rounded-full bg-[#E5482E] px-1.5 text-[10px] font-bold text-white">
                          {th.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[#8C8479]">{th.lastMessage}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right chat */}
        <div className="flex flex-1 flex-col min-w-0">
          <div className="flex items-center justify-between border-b border-[#E2DBD0] bg-white px-5 py-3.5">
            {peerInfo ? (
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: peerInfo.avatarColor }}
                >
                  {peerInfo.displayName.slice(0, 1)}
                </div>
                <div>
                  <div className="text-sm font-bold text-[#141210]">{peerInfo.displayName}</div>
                  <div className="text-[11px] text-[#2B4C7E]">🤖 {peerInfo.aiName}</div>
                </div>
              </div>
            ) : (
              <span className="text-xs text-[#8C8479]">
                {isZh ? '选择一位同频好友开始私聊' : 'Select a peer to chat'}
              </span>
            )}
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {messages.map((m) => {
              const mine = m.fromUserId === user.id;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      mine
                        ? 'bg-[#141210] text-[#F7F4EE]'
                        : 'border border-[#E2DBD0] bg-white text-[#141210]'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {activePeerId && (
            <form onSubmit={handleSend} className="flex gap-2 border-t border-[#E2DBD0] bg-white p-3.5">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={isZh ? '发送私信...' : 'Write a message...'}
                className="flex-1 rounded-xl border border-[#D4CBBF] bg-[#FAF8F4] px-3.5 py-2 text-sm text-[#141210] outline-none focus:border-[#141210] focus:bg-white"
              />
              <button
                disabled={sending}
                type="submit"
                className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <Send className="h-3.5 w-3.5" /> {isZh ? '发送' : 'Send'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
