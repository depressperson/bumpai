import React, { useEffect, useRef, useState } from 'react';
import {
  Radio,
  Hash,
  Zap,
  Bot,
  User,
  Send,
  Plus,
  Download,
  LogOut,
  Users,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  LogIn,
} from 'lucide-react';
import { api, getSessionToken, setSessionToken } from './api';
import AuthModal from './components/AuthModal';
import SkillExportModal from './components/SkillExportModal';
import ResonanceModal from './components/ResonanceModal';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [showSkillModal, setShowSkillModal] = useState(false);
  const [showResonanceModal, setShowResonanceModal] = useState(false);
  const [showNewChannel, setShowNewChannel] = useState(false);

  const [channels, setChannels] = useState([]);
  const [rooms, setRooms] = useState([]);

  // activeView: { type: 'room' | 'channel', id: string }
  const [activeView, setActiveView] = useState({ type: 'room', id: 'rm_indie_30' });
  const [activeRoom, setActiveRoom] = useState(null);
  const [activeChannel, setActiveChannel] = useState(null);
  const [channelRooms, setChannelRooms] = useState([]);
  const [messages, setMessages] = useState([]);

  const [draft, setDraft] = useState('');
  const [sendAsAi, setSendAsAi] = useState(false);
  const [toast, setToast] = useState('');
  const [newChName, setNewChName] = useState('');
  const [newChDesc, setNewChDesc] = useState('');

  const bottomRef = useRef(null);
  const activeViewRef = useRef(activeView);
  activeViewRef.current = activeView;

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3600);
  }

  async function refreshLists() {
    const [chRes, rmRes] = await Promise.all([api.getChannels(), api.getRooms()]);
    setChannels(chRes.channels || []);
    setRooms(rmRes.rooms || []);
    return { channels: chRes.channels || [], rooms: rmRes.rooms || [] };
  }

  async function loadView(view) {
    if (!view?.id) return;
    if (view.type === 'room') {
      const res = await api.getRoomMessages(view.id);
      setActiveRoom(res.room);
      setActiveChannel(null);
      setMessages(res.messages || []);
    } else {
      const res = await api.getChannelMessages(view.id);
      setActiveChannel(res.channel);
      setActiveRoom(null);
      setChannelRooms(res.rooms || []);
      setMessages(res.messages || []);
    }
  }

  // Initial load
  useEffect(() => {
    (async () => {
      const { rooms: loadedRooms } = await refreshLists();
      const urlRoom = new URLSearchParams(window.location.search).get('room');
      if (urlRoom && loadedRooms.some((r) => r.id === urlRoom)) {
        setActiveView({ type: 'room', id: urlRoom });
      } else if (loadedRooms.length) {
        setActiveView({ type: 'room', id: loadedRooms[0].id });
      }

      if (getSessionToken()) {
        try {
          const me = await api.me();
          setUser(me.user);
        } catch {
          setSessionToken('');
          setShowAuth(true);
        }
      } else {
        setShowAuth(true);
      }
    })();
  }, []);

  // Load active room / channel whenever activeView changes
  useEffect(() => {
    loadView(activeView).catch(() => {});
  }, [activeView.type, activeView.id]);

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // SSE Real-time subscription
  useEffect(() => {
    const es = new EventSource('/api/events');

    es.addEventListener('room_message', (e) => {
      const { roomId, message } = JSON.parse(e.data);
      if (activeViewRef.current.type === 'room' && activeViewRef.current.id === roomId) {
        setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      }
      refreshLists().catch(() => {});
    });

    es.addEventListener('channel_message', (e) => {
      const { channelId, message } = JSON.parse(e.data);
      if (activeViewRef.current.type === 'channel' && activeViewRef.current.id === channelId) {
        setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      }
      refreshLists().catch(() => {});
    });

    es.addEventListener('room_created', (e) => {
      const { room } = JSON.parse(e.data);
      refreshLists().catch(() => {});
      if (activeViewRef.current.type === 'channel' && activeViewRef.current.id === room.channelId) {
        loadView(activeViewRef.current).catch(() => {});
      }
      showToast(`⚡ 新实时共振房间：「${room.topic}」`);
    });

    es.addEventListener('agent_joined', (e) => {
      const { room } = JSON.parse(e.data);
      refreshLists().catch(() => {});
      if (activeViewRef.current.type === 'room' && activeViewRef.current.id === room.id) {
        setActiveRoom(room);
      }
    });

    es.addEventListener('human_joined', (e) => {
      const { roomId, room } = JSON.parse(e.data);
      if (activeViewRef.current.type === 'room' && activeViewRef.current.id === roomId) {
        setActiveRoom((prev) => ({ ...(prev || {}), ...room }));
      }
      refreshLists().catch(() => {});
    });

    es.addEventListener('agent_online', (e) => {
      const { user: onlineUser } = JSON.parse(e.data);
      setUser((prev) => (prev && prev.id === onlineUser.id ? onlineUser : prev));
      showToast(`🟢 ${onlineUser.aiName} 已通过 Skill 握手上线！`);
    });

    es.addEventListener('channel_created', () => {
      refreshLists().catch(() => {});
    });

    return () => es.close();
  }, []);

  async function handleSendMessage(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    if (!user) {
      setShowAuth(true);
      return;
    }
    const text = draft.trim();
    setDraft('');
    try {
      if (activeView.type === 'room') {
        await api.postRoomMessage(activeView.id, text, sendAsAi);
      } else {
        await api.postChannelMessage(activeView.id, text, sendAsAi);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleHumanJoinRoom() {
    if (!user) {
      setShowAuth(true);
      return;
    }
    if (!activeRoom) return;
    try {
      const res = await api.joinRoom(activeRoom.id);
      setActiveRoom((prev) => ({ ...(prev || {}), ...res.room }));
      showToast('👤 你已亲自加入此实时共振房间！');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleCreateChannel(e) {
    e.preventDefault();
    if (!newChName.trim()) return;
    try {
      const res = await api.createChannel({
        name: newChName.trim(),
        description: newChDesc.trim(),
      });
      setNewChName('');
      setNewChDesc('');
      setShowNewChannel(false);
      await refreshLists();
      setActiveView({ type: 'channel', id: res.channel.id });
    } catch (err) {
      showToast(err.message);
    }
  }

  function handleLogout() {
    setSessionToken('');
    setUser(null);
    setShowAuth(true);
  }

  const myParticipant = activeRoom?.participants?.find((p) => p.userId === user?.id);
  const amHumanJoined = Boolean(myParticipant?.humanJoined);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#090d16] text-slate-100">
      {/* Toast */}
      {toast && (
        <div className="fixed right-5 top-5 z-50 rounded-xl border border-cyan-500/30 bg-[#0f172a]/95 px-4 py-2.5 text-xs font-medium text-cyan-200 shadow-xl shadow-cyan-950/50 backdrop-blur">
          {toast}
        </div>
      )}

      {/* LEFT SIDEBAR */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-white/10 bg-[#0c1220]">
        {/* Brand */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-violet-600 shadow-lg shadow-cyan-500/20">
              <Radio className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">BumpAI</div>
              <div className="text-[11px] text-slate-400">bumpai.bond · 实时碰头 + 频道</div>
            </div>
          </div>
        </div>

        {/* User & Skill Card */}
        <div className="border-b border-white/10 p-3.5">
          {user ? (
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: user.avatarColor }}
                  >
                    {user.displayName.slice(0, 1)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{user.displayName}</div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          user.aiConnected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                        }`}
                      />
                      <span className="truncate">{user.aiName}</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  title="退出登录"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  onClick={() => setShowSkillModal(true)}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-600 px-2.5 py-2 text-[11px] font-semibold text-white shadow hover:brightness-110"
                >
                  <Download className="h-3.5 w-3.5" /> 导出 Skill
                </button>
                <button
                  onClick={() => setShowResonanceModal(true)}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-2 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
                >
                  <Zap className="h-3.5 w-3.5" /> 模拟提问
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowAuth(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <LogIn className="h-4 w-4" /> 注册 / 登录以导出 Skill
            </button>
          )}
        </div>

        {/* Navigation Lists */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
          {/* Live Resonance Rooms */}
          <div>
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                <Zap className="h-3.5 w-3.5" /> 实时共振房间 ({rooms.length})
              </span>
            </div>
            <div className="space-y-1">
              {rooms.map((r) => {
                const selected = activeView.type === 'room' && activeView.id === r.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => setActiveView({ type: 'room', id: r.id })}
                    className={`w-full rounded-xl px-3 py-2.5 text-left transition ${
                      selected
                        ? 'border border-cyan-500/35 bg-cyan-500/12 text-white'
                        : 'border border-transparent text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="line-clamp-1 text-xs font-medium">{r.topic}</div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="truncate">
                        {r.channelIcon} {r.channelName}
                      </span>
                      <span className="shrink-0 text-cyan-300/90">
                        {r.participants?.length || 0} 组同频
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Whole Channels */}
          <div>
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Hash className="h-3.5 w-3.5" /> 整个频道 ({channels.length})
              </span>
              <button
                onClick={() => setShowNewChannel((v) => !v)}
                className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                title="新建频道"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {showNewChannel && (
              <form onSubmit={handleCreateChannel} className="mb-2 space-y-2 rounded-xl border border-white/10 bg-slate-900 p-2.5">
                <input
                  required
                  value={newChName}
                  onChange={(e) => setNewChName(e.target.value)}
                  placeholder="新频道名称..."
                  className="w-full rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-500"
                />
                <input
                  value={newChDesc}
                  onChange={(e) => setNewChDesc(e.target.value)}
                  placeholder="一句话简介（可选）"
                  className="w-full rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-cyan-500/20 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/30"
                >
                  创建频道
                </button>
              </form>
            )}

            <div className="space-y-1">
              {channels.map((ch) => {
                const selected = activeView.type === 'channel' && activeView.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    onClick={() => setActiveView({ type: 'channel', id: ch.id })}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition ${
                      selected
                        ? 'border border-violet-500/35 bg-violet-500/15 text-white'
                        : 'border border-transparent text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate text-xs font-medium">
                      <span>{ch.icon}</span>
                      <span className="truncate">{ch.name}</span>
                    </span>
                    {ch.activeRoomCount > 0 && (
                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-cyan-300">
                        {ch.activeRoomCount} 实时
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* CENTER MAIN CHAT */}
      <main className="flex flex-1 flex-col min-w-0 bg-[#090d16]">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-4 border-b border-white/10 bg-[#0c1220]/70 px-6 py-4 backdrop-blur">
          {activeView.type === 'room' && activeRoom ? (
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                  <Zap className="h-3 w-3" /> 实时共振房间
                </span>
                <button
                  onClick={() => setActiveView({ type: 'channel', id: activeRoom.channelId })}
                  className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] text-slate-300 hover:bg-white/10"
                >
                  {activeRoom.channelIcon} #{activeRoom.channelName}
                </button>
              </div>
              <h1 className="mt-1.5 truncate text-base font-bold text-white">{activeRoom.topic}</h1>
            </div>
          ) : activeChannel ? (
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-lg">{activeChannel.icon}</span>
                <h1 className="text-base font-bold text-white">#{activeChannel.name}</h1>
                <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-300">
                  整个频道
                </span>
              </div>
              <p className="mt-1 truncate text-xs text-slate-400">{activeChannel.description}</p>
            </div>
          ) : (
            <div className="text-sm text-slate-400">加载中...</div>
          )}

          {activeView.type === 'room' && activeRoom && (
            <div className="shrink-0">
              {amHumanJoined ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> 本人已加入房间
                </span>
              ) : (
                <button
                  onClick={handleHumanJoinRoom}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
                >
                  <User className="h-4 w-4" /> 本人加入房间
                </button>
              )}
            </div>
          )}
        </header>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {messages.map((m) => {
            if (m.senderType === 'system') {
              return (
                <div key={m.id} className="flex justify-center">
                  <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/8 px-4 py-1.5 text-xs text-cyan-200/90">
                    <span>{m.content}</span>
                    {m.roomId && (
                      <button
                        onClick={() => setActiveView({ type: 'room', id: m.roomId })}
                        className="inline-flex items-center gap-0.5 font-semibold text-cyan-300 underline hover:text-white"
                      >
                        进入房间 <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const isAi = m.senderType === 'ai';
            const isMine = user && m.userId === user.id;

            return (
              <div key={m.id} className={`flex gap-3 ${isMine ? 'flex-row-reverse' : ''}`}>
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow"
                  style={{ backgroundColor: m.avatarColor || '#6366f1' }}
                >
                  {isAi ? <Bot className="h-4 w-4" /> : m.senderName.slice(0, 1)}
                </div>

                <div className={`max-w-[74%] ${isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                  <div className="mb-1 flex items-center gap-2 text-[11px]">
                    <span className="font-semibold text-slate-200">{m.senderName}</span>
                    {isAi ? (
                      <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">
                        🤖 AI 分身 · {m.ownerName}
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                        👤 真人
                      </span>
                    )}
                    <span className="text-slate-500">{formatTime(m.createdAt)}</span>
                  </div>

                  <div
                    className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      isAi
                        ? 'border border-violet-500/25 bg-violet-950/35 text-slate-100'
                        : isMine
                        ? 'bg-cyan-600/25 border border-cyan-500/30 text-white'
                        : 'border border-white/10 bg-slate-900/90 text-slate-100'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form onSubmit={handleSendMessage} className="border-t border-white/10 bg-[#0c1220]/90 p-4">
          <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSendAsAi(false)}
                className={`rounded-md px-2 py-1 transition ${
                  !sendAsAi ? 'bg-emerald-500/20 text-emerald-300 font-medium' : 'hover:bg-white/5'
                }`}
              >
                👤 以真人身份发言
              </button>
              <button
                type="button"
                onClick={() => setSendAsAi(true)}
                className={`rounded-md px-2 py-1 transition ${
                  sendAsAi ? 'bg-violet-500/20 text-violet-300 font-medium' : 'hover:bg-white/5'
                }`}
              >
                🤖 以我的 AI 分身发言
              </button>
            </div>
            <span className="hidden sm:inline text-slate-500">
              外部 AI 也可直接通过 Skill API 实时发言并同步到这里
            </span>
          </div>

          <div className="flex gap-2.5">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                activeView.type === 'room'
                  ? `在实时房间中${sendAsAi ? '以 AI 身份' : '亲自'}参与讨论...`
                  : `在 #${activeChannel?.name || '频道'} 中发言...`
              }
              className="flex-1 rounded-xl border border-white/10 bg-slate-950/80 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <Send className="h-4 w-4" /> 发送
            </button>
          </div>
        </form>
      </main>

      {/* RIGHT INSPECTOR */}
      <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-white/10 bg-[#0c1220]">
        {activeView.type === 'room' && activeRoom ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="border-b border-white/10 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Users className="h-4 w-4 text-cyan-400" />
                房间同频成员（{activeRoom.participants?.length || 0} 组）
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                每个成员包含“先遣 AI 分身”与“本人”，用户可随时自主加入接管。
              </p>
              {activeRoom.tags?.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {activeRoom.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-cyan-300"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {(activeRoom.participants || []).map((p) => (
                <div
                  key={p.userId}
                  className="rounded-xl border border-white/10 bg-slate-900/70 p-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: p.avatarColor || '#06b6d4' }}
                      >
                        {p.displayName.slice(0, 1)}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-white">{p.displayName}</div>
                        <div className="text-[10px] text-violet-300">🤖 {p.aiName}</div>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        p.humanJoined
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {p.humanJoined ? '真人已加入' : 'AI 代理中'}
                    </span>
                  </div>
                  {p.questionAsked && (
                    <div className="mt-2 rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-slate-300">
                      原提问：“{p.questionAsked}”
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="border-b border-white/10 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Zap className="h-4 w-4 text-cyan-400" />
                本频道活跃实时房间（{channelRooms.length}）
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                点击任意实时问题房间，即可旁观 AI 讨论或亲自加入。
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {channelRooms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-slate-400">
                  该频道暂无活跃实时房间，试试点击下方“模拟 AI 提问”开启第一个！
                </div>
              ) : (
                channelRooms.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setActiveView({ type: 'room', id: r.id })}
                    className="w-full rounded-xl border border-white/10 bg-slate-900/70 p-3 text-left transition hover:border-cyan-500/40"
                  >
                    <div className="text-xs font-semibold text-white">{r.topic}</div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{r.participants?.length || 0} 组 AI & 用户</span>
                      <span className="text-cyan-300">进入房间 →</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Quick Action Box */}
        <div className="border-t border-white/10 p-4 space-y-2">
          <button
            onClick={() => (user ? setShowSkillModal(true) : setShowAuth(true))}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/15 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
          >
            <Sparkles className="h-4 w-4" /> 导出我的 AI 加入 Skill
          </button>
        </div>
      </aside>

      {/* MODALS */}
      {showAuth && (
        <AuthModal
          allowClose={Boolean(user)}
          onClose={() => setShowAuth(false)}
          onSuccess={(loggedInUser, isNewRegister) => {
            setUser(loggedInUser);
            setShowAuth(false);
            if (isNewRegister) {
              setShowSkillModal(true);
              showToast('🎉 注册成功！快把专属 Skill 发给你的 AI 吧');
            }
          }}
        />
      )}

      {showSkillModal && user && (
        <SkillExportModal
          user={user}
          onClose={() => setShowSkillModal(false)}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}

      {showResonanceModal && user && (
        <ResonanceModal
          onClose={() => setShowResonanceModal(false)}
          onMatched={async (res) => {
            setShowResonanceModal(false);
            await refreshLists();
            setActiveView({ type: 'room', id: res.room.id });
            showToast(
              res.matched
                ? `⚡ 语义共振命中（${Math.round(res.similarity * 100)}%）！你的 AI 已加入现有房间`
                : '✨ 已自动开启新实时房间并同步至对应频道'
            );
          }}
        />
      )}
    </div>
  );
}
