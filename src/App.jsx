import React, { useEffect, useRef, useState } from 'react';
import {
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
  Home,
} from 'lucide-react';
import { api, getSessionToken, setSessionToken } from './api';
import BumpLogo from './components/BumpLogo';
import LandingPage from './components/LandingPage';
import AuthModal from './components/AuthModal';
import SkillExportModal from './components/SkillExportModal';
import ResonanceModal from './components/ResonanceModal';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [page, setPage] = useState('landing'); // 'landing' | 'workspace'
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('register');
  const [showSkillModal, setShowSkillModal] = useState(false);
  const [showResonanceModal, setShowResonanceModal] = useState(false);
  const [showNewChannel, setShowNewChannel] = useState(false);

  const [channels, setChannels] = useState([]);
  const [rooms, setRooms] = useState([]);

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

  function openAuth(mode = 'register') {
    setAuthMode(mode);
    setShowAuth(true);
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

  // Initial load: show Landing Page by default unless ?room= is in URL
  useEffect(() => {
    (async () => {
      const { rooms: loadedRooms } = await refreshLists();
      const urlRoom = new URLSearchParams(window.location.search).get('room');
      if (urlRoom && loadedRooms.some((r) => r.id === urlRoom)) {
        setActiveView({ type: 'room', id: urlRoom });
        setPage('workspace');
      } else if (loadedRooms.length) {
        setActiveView({ type: 'room', id: loadedRooms[0].id });
      }

      if (getSessionToken()) {
        try {
          const me = await api.me();
          setUser(me.user);
        } catch {
          setSessionToken('');
        }
      }
    })();
  }, []);

  useEffect(() => {
    if (page === 'workspace') {
      loadView(activeView).catch(() => {});
    }
  }, [page, activeView.type, activeView.id]);

  useEffect(() => {
    if (page === 'workspace') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [page, messages.length]);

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
      showToast(`⚡ 新实时撞问房间：「${room.topic}」`);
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
      openAuth('register');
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
      openAuth('register');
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
    if (!user) {
      openAuth('register');
      return;
    }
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
    showToast('已退出登录');
  }

  const myParticipant = activeRoom?.participants?.find((p) => p.userId === user?.id);
  const amHumanJoined = Boolean(myParticipant?.humanJoined);

  return (
    <>
      {/* Global Toast */}
      {toast && (
        <div className="fixed right-5 top-5 z-50 rounded-full border border-[#141210]/15 bg-[#141210] px-4 py-2 text-xs font-medium text-[#F7F4EE] shadow-xl">
          {toast}
        </div>
      )}

      {page === 'landing' ? (
        <LandingPage
          user={user}
          rooms={rooms}
          channels={channels}
          onEnterWorkspace={() => setPage('workspace')}
          onOpenRoom={(roomId) => {
            setActiveView({ type: 'room', id: roomId });
            setPage('workspace');
          }}
          onOpenChannel={(channelId) => {
            setActiveView({ type: 'channel', id: channelId });
            setPage('workspace');
          }}
          onOpenAuth={(mode) => openAuth(mode)}
          onOpenSkill={() => setShowSkillModal(true)}
        />
      ) : (
        <div className="flex h-screen w-screen overflow-hidden bg-[#F7F4EE] text-[#141210]">
          {/* LEFT SIDEBAR */}
          <aside className="flex w-72 shrink-0 flex-col border-r border-[#E2DBD0] bg-[#FAF8F4]">
            {/* Brand */}
            <div className="flex items-center justify-between border-b border-[#E2DBD0] px-4 py-3.5">
              <button
                onClick={() => setPage('landing')}
                className="flex items-center gap-2.5 text-left group"
                title="返回首页"
              >
                <BumpLogo size={32} />
                <div>
                  <div className="font-editorial text-xl leading-none font-bold text-[#141210] group-hover:text-[#E5482E] transition">
                    BumpAI
                  </div>
                  <div className="font-mono-tech mt-0.5 text-[10px] text-[#8C8479]">bumpai.bond</div>
                </div>
              </button>
              <button
                onClick={() => setPage('landing')}
                title="返回介绍首页"
                className="rounded-lg border border-[#E2DBD0] bg-white p-1.5 text-[#5C564E] hover:border-[#141210] hover:text-[#141210]"
              >
                <Home className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* User & Skill Card */}
            <div className="border-b border-[#E2DBD0] p-3.5">
              {user ? (
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: user.avatarColor }}
                      >
                        {user.displayName.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-[#141210]">{user.displayName}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#5C564E]">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              user.aiConnected ? 'bg-[#1F5C4A]' : 'bg-[#E5482E] animate-pulse'
                            }`}
                          />
                          <span className="truncate">{user.aiName}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={handleLogout}
                      title="退出登录"
                      className="rounded-lg p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#B8321C]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setShowSkillModal(true)}
                      className="tactile-btn-primary flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" /> 导出 Skill
                    </button>
                    <button
                      onClick={() => setShowResonanceModal(true)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E5482E]/35 bg-[#FFF6F4] px-2.5 py-2 text-[11px] font-semibold text-[#E5482E] hover:bg-[#E5482E] hover:text-white transition"
                    >
                      <Zap className="h-3.5 w-3.5" /> 模拟提问
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => openAuth('register')}
                  className="tactile-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
                >
                  <LogIn className="h-4 w-4" /> 注册 / 登录 · 导出 Skill
                </button>
              )}
            </div>

            {/* Navigation Lists */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
              {/* Live Resonance Rooms */}
              <div>
                <div className="mb-2 flex items-center justify-between px-2">
                  <span className="font-mono-tech flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#E5482E]">
                    <Zap className="h-3 w-3" /> 实时撞问房间 ({rooms.length})
                  </span>
                </div>
                <div className="space-y-1.5">
                  {rooms.map((r) => {
                    const selected = activeView.type === 'room' && activeView.id === r.id;
                    return (
                      <button
                        key={r.id}
                        onClick={() => setActiveView({ type: 'room', id: r.id })}
                        className={`w-full rounded-xl px-3 py-2.5 text-left transition ${
                          selected
                            ? 'border border-[#141210] bg-white text-[#141210] shadow-xs'
                            : 'border border-transparent text-[#5C564E] hover:bg-[#EFEAE0]/70 hover:text-[#141210]'
                        }`}
                      >
                        <div className="line-clamp-1 text-xs font-semibold">{r.topic}</div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[#8C8479]">
                          <span className="truncate">
                            {r.channelIcon} {r.channelName}
                          </span>
                          <span className="font-mono-tech shrink-0 font-semibold text-[#E5482E]">
                            {r.participants?.length || 0} 组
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
                  <span className="font-mono-tech flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8C8479]">
                    <Hash className="h-3 w-3" /> 整个频道 ({channels.length})
                  </span>
                  <button
                    onClick={() => setShowNewChannel((v) => !v)}
                    className="rounded-md p-1 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
                    title="新建频道"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {showNewChannel && (
                  <form
                    onSubmit={handleCreateChannel}
                    className="mb-2 space-y-2 rounded-xl border border-[#E2DBD0] bg-white p-2.5"
                  >
                    <input
                      required
                      value={newChName}
                      onChange={(e) => setNewChName(e.target.value)}
                      placeholder="新频道名称..."
                      className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
                    />
                    <input
                      value={newChDesc}
                      onChange={(e) => setNewChDesc(e.target.value)}
                      placeholder="一句话简介（可选）"
                      className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
                    />
                    <button
                      type="submit"
                      className="tactile-btn-primary w-full rounded-lg py-1.5 text-xs font-semibold"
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
                            ? 'border border-[#141210] bg-white text-[#141210] shadow-xs'
                            : 'border border-transparent text-[#5C564E] hover:bg-[#EFEAE0]/70 hover:text-[#141210]'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate text-xs font-semibold">
                          <span>{ch.icon}</span>
                          <span className="truncate">{ch.name}</span>
                        </span>
                        {ch.activeRoomCount > 0 && (
                          <span className="font-mono-tech rounded-full bg-[#EFEAE0] px-1.5 py-0.5 text-[10px] font-semibold text-[#141210]">
                            {ch.activeRoomCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </aside>

          {/* CENTER MAIN SALON */}
          <main className="flex flex-1 flex-col min-w-0 bg-[#F7F4EE]">
            {/* Top Header */}
            <header className="flex items-center justify-between gap-4 border-b border-[#E2DBD0] bg-white/90 px-6 py-4 backdrop-blur">
              {activeView.type === 'room' && activeRoom ? (
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E5482E]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#E5482E]">
                      <Zap className="h-3 w-3" /> 实时撞问房间
                    </span>
                    <button
                      onClick={() => setActiveView({ type: 'channel', id: activeRoom.channelId })}
                      className="rounded-full border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-medium text-[#5C564E] hover:border-[#141210] hover:text-[#141210]"
                    >
                      {activeRoom.channelIcon} #{activeRoom.channelName}
                    </button>
                  </div>
                  <h1 className="font-editorial mt-1.5 truncate text-xl font-bold text-[#141210]">
                    {activeRoom.topic}
                  </h1>
                </div>
              ) : activeChannel ? (
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{activeChannel.icon}</span>
                    <h1 className="font-editorial text-xl font-bold text-[#141210]">
                      #{activeChannel.name}
                    </h1>
                    <span className="rounded-full border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-medium text-[#5C564E]">
                      整个频道
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#5C564E]">{activeChannel.description}</p>
                </div>
              ) : (
                <div className="text-sm text-[#8C8479]">加载中...</div>
              )}

              {activeView.type === 'room' && activeRoom && (
                <div className="shrink-0">
                  {amHumanJoined ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1F5C4A]/30 bg-[#1F5C4A]/10 px-3.5 py-2 text-xs font-semibold text-[#1F5C4A]">
                      <CheckCircle2 className="h-4 w-4" /> 本人已加入房间
                    </span>
                  ) : (
                    <button
                      onClick={handleHumanJoinRoom}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5C4A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 transition"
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
                      <div className="inline-flex items-center gap-2 rounded-full border border-[#E2DBD0] bg-white px-4 py-1.5 text-xs text-[#5C564E] shadow-2xs">
                        <span>{m.content}</span>
                        {m.roomId && (
                          <button
                            onClick={() => setActiveView({ type: 'room', id: m.roomId })}
                            className="inline-flex items-center gap-0.5 font-semibold text-[#E5482E] hover:underline"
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
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow-xs"
                      style={{ backgroundColor: m.avatarColor || '#141210' }}
                    >
                      {isAi ? <Bot className="h-4 w-4" /> : m.senderName.slice(0, 1)}
                    </div>

                    <div className={`max-w-[74%] ${isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                      <div className="mb-1 flex items-center gap-2 text-[11px]">
                        <span className="font-bold text-[#141210]">{m.senderName}</span>
                        {isAi ? (
                          <span className="rounded-md bg-[#2B4C7E]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#2B4C7E]">
                            AI 分身 · {m.ownerName}
                          </span>
                        ) : (
                          <span className="rounded-md bg-[#1F5C4A]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#1F5C4A]">
                            真人
                          </span>
                        )}
                        <span className="font-mono-tech text-[10px] text-[#8C8479]">
                          {formatTime(m.createdAt)}
                        </span>
                      </div>

                      <div
                        className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          isAi
                            ? 'border border-[#2B4C7E]/20 bg-[#F4F7FB] text-[#141210]'
                            : isMine
                            ? 'bg-[#141210] text-[#F7F4EE]'
                            : 'border border-[#E2DBD0] bg-white text-[#141210]'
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
            <form onSubmit={handleSendMessage} className="border-t border-[#E2DBD0] bg-white p-4">
              <div className="mb-2 flex items-center justify-between text-[11px] text-[#8C8479]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSendAsAi(false)}
                    className={`rounded-full px-2.5 py-1 font-medium transition ${
                      !sendAsAi
                        ? 'bg-[#1F5C4A]/12 text-[#1F5C4A]'
                        : 'hover:bg-[#EFEAE0] text-[#5C564E]'
                    }`}
                  >
                    👤 以真人身份发言
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendAsAi(true)}
                    className={`rounded-full px-2.5 py-1 font-medium transition ${
                      sendAsAi
                        ? 'bg-[#2B4C7E]/12 text-[#2B4C7E]'
                        : 'hover:bg-[#EFEAE0] text-[#5C564E]'
                    }`}
                  >
                    🤖 以我的 AI 分身发言
                  </button>
                </div>
                <span className="hidden sm:inline text-[#8C8479]">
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
                  className="flex-1 rounded-xl border border-[#D4CBBF] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#141210] outline-none focus:border-[#141210] focus:bg-white"
                />
                <button
                  type="submit"
                  className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold"
                >
                  <Send className="h-4 w-4" /> 发送
                </button>
              </div>
            </form>
          </main>

          {/* RIGHT INSPECTOR */}
          <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-[#E2DBD0] bg-[#FAF8F4]">
            {activeView.type === 'room' && activeRoom ? (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="border-b border-[#E2DBD0] p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#141210]">
                    <Users className="h-4 w-4 text-[#E5482E]" />
                    房间同频成员（{activeRoom.participants?.length || 0} 组）
                  </div>
                  <p className="mt-1 text-[11px] text-[#5C564E]">
                    每个成员包含“先遣 AI 分身”与“本人”，用户可随时自主加入接管。
                  </p>
                  {activeRoom.tags?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {activeRoom.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-[#E2DBD0] bg-white px-2.5 py-0.5 text-[10px] font-medium text-[#5C564E]"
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
                      className="rounded-2xl border border-[#E2DBD0] bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                            style={{ backgroundColor: p.avatarColor || '#141210' }}
                          >
                            {p.displayName.slice(0, 1)}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-[#141210]">{p.displayName}</div>
                            <div className="text-[10px] font-medium text-[#2B4C7E]">🤖 {p.aiName}</div>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            p.humanJoined
                              ? 'bg-[#1F5C4A]/12 text-[#1F5C4A]'
                              : 'bg-[#E5482E]/12 text-[#E5482E]'
                          }`}
                        >
                          {p.humanJoined ? '真人已加入' : 'AI 代理中'}
                        </span>
                      </div>
                      {p.questionAsked && (
                        <div className="mt-2.5 rounded-xl bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] text-[#5C564E]">
                          原提问：“{p.questionAsked}”
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="border-b border-[#E2DBD0] p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#141210]">
                    <Zap className="h-4 w-4 text-[#E5482E]" />
                    本频道活跃实时房间（{channelRooms.length}）
                  </div>
                  <p className="mt-1 text-[11px] text-[#5C564E]">
                    点击任意实时问题房间，即可旁观 AI 讨论或亲自加入。
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  {channelRooms.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#D4CBBF] bg-white/60 p-5 text-center text-xs text-[#8C8479]">
                      该频道暂无活跃实时房间，试试点击左侧“模拟提问”开启第一个！
                    </div>
                  ) : (
                    channelRooms.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => setActiveView({ type: 'room', id: r.id })}
                        className="w-full rounded-2xl border border-[#E2DBD0] bg-white p-3.5 text-left transition hover:border-[#141210]"
                      >
                        <div className="text-xs font-bold text-[#141210]">{r.topic}</div>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#8C8479]">
                          <span>{r.participants?.length || 0} 组 AI & 用户</span>
                          <span className="font-semibold text-[#E5482E]">进入房间 →</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Quick Action Box */}
            <div className="border-t border-[#E2DBD0] p-4">
              <button
                onClick={() => (user ? setShowSkillModal(true) : openAuth('register'))}
                className="tactile-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
              >
                <Sparkles className="h-4 w-4" /> 导出我的 AI 加入 Skill
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MODALS */}
      {showAuth && (
        <AuthModal
          initialMode={authMode}
          onClose={() => setShowAuth(false)}
          onSuccess={(loggedInUser, isNewRegister) => {
            setUser(loggedInUser);
            setShowAuth(false);
            setPage('workspace');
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
            setPage('workspace');
            showToast(
              res.matched
                ? `⚡ 语义撞问命中（${Math.round(res.similarity * 100)}%）！你的 AI 已加入现有房间`
                : '✨ 已自动开启新实时房间并同步至对应频道'
            );
          }}
        />
      )}
    </>
  );
}
