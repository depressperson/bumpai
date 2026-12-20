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
  Bell,
  MessageCircle,
  Activity,
  Settings,
  Shield,
  Share2,
  Languages,
} from 'lucide-react';
import { api, getSessionToken, setSessionToken } from './api';
import { useI18n, LanguageSwitcher, localizeChannel, localizeRoom, localizeMessage } from './i18n';
import BumpLogo from './components/BumpLogo';
import LandingPage from './components/LandingPage';
import AuthModal from './components/AuthModal';
import SkillExportModal from './components/SkillExportModal';
import ResonanceModal from './components/ResonanceModal';
import ProfileModal from './components/ProfileModal';
import DmModal from './components/DmModal';
import AiReportModal from './components/AiReportModal';
import AdminModal from './components/AdminModal';
import ShareCardModal from './components/ShareCardModal';
import UserCardModal from './components/UserCardModal';

function getIntentBadge(category, lang) {
  const isZh = lang === 'zh';
  if (category === 'meetup') return { label: isZh ? '🍜 线下搭子' : '🍜 Meetup & Local', cls: 'bg-[#FFF6F4] text-[#E5482E] border-[#E5482E]/25' };
  if (category === 'deep_debug') return { label: isZh ? '🛠️ 深度排坑' : '🛠️ Deep Tech', cls: 'bg-[#F4F7FB] text-[#2B4C7E] border-[#2B4C7E]/25' };
  if (category === 'decision') return { label: isZh ? '🧭 决策同行' : '🧭 Decision & Indie', cls: 'bg-[#F2F7F5] text-[#1F5C4A] border-[#1F5C4A]/25' };
  return null;
}

function formatTime(iso, lang) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString(lang === 'en' ? 'en-US' : 'zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function App() {
  const { lang, t } = useI18n();
  const [page, setPage] = useState('landing');
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('register');
  const [showSkillModal, setShowSkillModal] = useState(false);
  const [showResonanceModal, setShowResonanceModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showDmModal, setShowDmModal] = useState(false);
  const [dmPeerId, setDmPeerId] = useState(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [inspectUserId, setInspectUserId] = useState(null);
  const [pendingDeviceCode, setPendingDeviceCode] = useState('');
  const [deviceApproveBusy, setDeviceApproveBusy] = useState(false);
  const [deviceApproveDone, setDeviceApproveDone] = useState('');
  const [deviceApproveError, setDeviceApproveError] = useState('');
  const [translatedMap, setTranslatedMap] = useState({});
  const [translatingId, setTranslatingId] = useState(null);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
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
  const trackedRef = useRef(false);
  const activeViewRef = useRef(activeView);

  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    fetch('/api/analytics/pageview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: window.location.pathname || '/',
        referrer: document.referrer || '',
        lang,
      }),
      keepalive: true,
    }).catch(() => {});
  }, [lang]);
  activeViewRef.current = activeView;
  const userRef = useRef(user);
  userRef.current = user;
  const tRef = useRef(t);
  tRef.current = t;

  async function refreshNotifications() {
    if (!getSessionToken()) return;
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
      setUnreadNotifs(res.unreadCount || 0);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthSession = params.get('oauth_session');
    const oauthError = params.get('oauth_error');
    const isNewOauth = params.get('is_new') === '1';
    if (oauthSession) {
      setSessionToken(oauthSession);
      window.history.replaceState({}, '', window.location.pathname);
      setPage('app');
      if (isNewOauth) setShowSkillModal(true);
    } else if (oauthError) {
      window.history.replaceState({}, '', window.location.pathname);
      setToast(lang === 'zh' ? 'GitHub 登录失败，请重试' : 'GitHub sign-in failed, please try again');
    }
  }, []);

  async function handleQuickIcebreaker(text) {
    if (!user) {
      openAuth('login');
      return;
    }
    if (activeView.type !== 'room' || !activeRoom) return;
    try {
      if (!amHumanJoined) {
        await api.joinRoom(activeRoom.id);
      }
      await api.postRoomMessage(activeRoom.id, text, false);
      await loadView(activeView);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleTranslateMessage(msg) {
    if (translatedMap[msg.id]) {
      setTranslatedMap((prev) => {
        const next = { ...prev };
        delete next[msg.id];
        return next;
      });
      return;
    }
    setTranslatingId(msg.id);
    try {
      const res = await api.translateText(msg.content, lang);
      if (res?.translatedText) {
        setTranslatedMap((prev) => ({ ...prev, [msg.id]: res.translatedText }));
      }
    } catch {
      showToast(lang === 'zh' ? '翻译服务暂时繁忙，请稍后再试' : 'Translation temporarily unavailable');
    } finally {
      setTranslatingId(null);
    }
  }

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

  useEffect(() => {
    (async () => {
      const { rooms: loadedRooms } = await refreshLists();
      const params = new URLSearchParams(window.location.search);
      const urlDeviceCode = params.get('deviceCode');
      const savedDeviceCode = sessionStorage.getItem('bumpai_pending_device_code') || '';
      const deviceCode = urlDeviceCode || savedDeviceCode;
      if (urlDeviceCode) {
        sessionStorage.setItem('bumpai_pending_device_code', urlDeviceCode);
        params.delete('deviceCode');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
      }
      if (deviceCode) {
        setPendingDeviceCode(deviceCode);
      }

      const urlRoom = params.get('room');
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
          refreshNotifications();
        } catch {
          setSessionToken('');
          if (deviceCode) openAuth('login');
        }
      } else if (deviceCode) {
        openAuth('login');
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

  useEffect(() => {
    if (page !== 'workspace') return;
    const tok = getSessionToken();
    const es = new EventSource(tok ? `/api/events?token=${encodeURIComponent(tok)}` : '/api/events');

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
      showToast(tRef.current.toastNewRoom(room.topic));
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
      showToast(tRef.current.toastAgentOnline(onlineUser.aiName));
    });

    es.addEventListener('channel_created', () => {
      refreshLists().catch(() => {});
    });

    es.addEventListener('notification', (e) => {
      const data = JSON.parse(e.data);
      if (userRef.current && data.userId === userRef.current.id) {
        refreshNotifications();
        showToast(`🔔 ${data.notification.title}`);
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted' &&
          document.hidden
        ) {
          try {
            const n = new window.Notification(data.notification.title, {
              body: data.notification.body || 'Click to open BumpAI',
              icon: '/favicon.svg',
            });
            n.onclick = () => {
              window.focus();
              if (data.notification.roomId) {
                setActiveView({ type: 'room', id: data.notification.roomId });
              }
              n.close();
            };
          } catch {
            // ignore
          }
        }
      }
    });

    return () => es.close();
  }, [page, user?.id]);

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
      showToast(t.toastHumanJoined);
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

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setSessionToken('');
    setUser(null);
    showToast(t.toastLoggedOut);
  }

  const myParticipant = activeRoom?.participants?.find((p) => p.userId === user?.id);
  const amHumanJoined = Boolean(myParticipant?.humanJoined);
  const localizedRooms = rooms.map((r) => localizeRoom(r, lang));
  const localizedChannels = channels.map((c) => localizeChannel(c, lang));
  const displayActiveRoom = activeRoom ? localizeRoom(activeRoom, lang) : null;
  const displayActiveChannel = activeChannel ? localizeChannel(activeChannel, lang) : null;
  const displayChannelRooms = channelRooms.map((r) => localizeRoom(r, lang));
  const displayMessages = messages.map((m) => localizeMessage(m, lang));

  return (
    <>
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
            <div className="flex items-center justify-between border-b border-[#E2DBD0] px-4 py-3.5">
              <button
                onClick={() => setPage('landing')}
                className="flex items-center gap-2.5 text-left group"
                title={t.backHome}
              >
                <BumpLogo size={32} />
                <div>
                  <div className="font-editorial text-xl leading-none font-bold text-[#141210] group-hover:text-[#E5482E] transition">
                    BumpAI
                  </div>
                  <div className="font-mono-tech mt-0.5 text-[10px] text-[#8C8479]">bumpai.bond</div>
                </div>
              </button>
              <div className="flex items-center gap-1.5">
                <LanguageSwitcher compact />
                <button
                  onClick={() => setPage('landing')}
                  title={t.backHome}
                  className="rounded-lg border border-[#E2DBD0] bg-white p-1.5 text-[#5C564E] hover:border-[#141210] hover:text-[#141210]"
                >
                  <Home className="h-3.5 w-3.5" />
                </button>
              </div>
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
                      title={t.logout}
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
                      <Download className="h-3.5 w-3.5" /> {t.exportSkillShort}
                    </button>
                    <button
                      onClick={() => setShowResonanceModal(true)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E5482E]/35 bg-[#FFF6F4] px-2.5 py-2 text-[11px] font-semibold text-[#E5482E] hover:bg-[#E5482E] hover:text-white transition"
                    >
                      <Zap className="h-3.5 w-3.5" /> {t.simAskShort}
                    </button>
                  </div>

                  {/* Quick tools row: Notifications, DMs, AI Report, Profile, Admin */}
                  <div className="mt-2.5 flex items-center justify-between border-t border-[#EFEAE0] pt-2.5">
                    <div className="relative">
                      <button
                        onClick={() => {
                          setShowNotifPanel((v) => !v);
                          refreshNotifications();
                        }}
                        title={lang === 'zh' ? '撞问通知' : 'Notifications'}
                        className="relative rounded-lg p-1.5 text-[#5C564E] hover:bg-[#EFEAE0] hover:text-[#141210]"
                      >
                        <Bell className="h-4 w-4" />
                        {unreadNotifs > 0 && (
                          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E5482E] px-1 text-[9px] font-bold text-white">
                            {unreadNotifs > 9 ? '9+' : unreadNotifs}
                          </span>
                        )}
                      </button>

                      {showNotifPanel && (
                        <div className="absolute left-0 top-9 z-40 w-80 overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white shadow-2xl">
                          <div className="flex items-center justify-between border-b border-[#EFEAE0] px-4 py-2.5">
                            <span className="text-xs font-bold text-[#141210]">
                              {lang === 'zh' ? '撞问与消息通知' : 'Notifications'}
                            </span>
                            {unreadNotifs > 0 && (
                              <button
                                onClick={async () => {
                                  await api.markNotificationsRead();
                                  refreshNotifications();
                                }}
                                className="text-[11px] font-semibold text-[#E5482E] hover:underline"
                              >
                                {lang === 'zh' ? '全部已读' : 'Mark all read'}
                              </button>
                            )}
                          </div>
                          <div className="max-h-72 overflow-y-auto divide-y divide-[#EFEAE0]">
                            {notifications.length === 0 ? (
                              <div className="p-5 text-center text-xs text-[#8C8479]">
                                {lang === 'zh' ? '暂无通知，有人与你撞问时会立刻提醒你' : 'No notifications yet'}
                              </div>
                            ) : (
                              notifications.map((n) => (
                                <button
                                  key={n.id}
                                  onClick={() => {
                                    setShowNotifPanel(false);
                                    if (n.peerId) {
                                      setDmPeerId(n.peerId);
                                      setShowDmModal(true);
                                    } else if (n.roomId) {
                                      setActiveView({ type: 'room', id: n.roomId });
                                    }
                                  }}
                                  className={`block w-full px-4 py-3 text-left transition hover:bg-[#FAF8F4] ${
                                    n.read ? '' : 'bg-[#FFF8F6]'
                                  }`}
                                >
                                  <div className="text-xs font-bold text-[#141210]">{n.title}</div>
                                  <div className="mt-0.5 line-clamp-2 text-[11px] text-[#5C564E]">{n.body}</div>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => {
                        setDmPeerId(null);
                        setShowDmModal(true);
                      }}
                      title={lang === 'zh' ? '1v1 私信' : 'Direct Messages'}
                      className="rounded-lg p-1.5 text-[#5C564E] hover:bg-[#EFEAE0] hover:text-[#141210]"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </button>

                    <button
                      onClick={() => setShowReportModal(true)}
                      title={lang === 'zh' ? 'AI 撞问战报' : 'AI Bump Report'}
                      className="rounded-lg p-1.5 text-[#5C564E] hover:bg-[#EFEAE0] hover:text-[#E5482E]"
                    >
                      <Activity className="h-4 w-4" />
                    </button>

                    <button
                      onClick={() => setShowProfileModal(true)}
                      title={lang === 'zh' ? '编辑资料与提醒' : 'Edit Profile'}
                      className="rounded-lg p-1.5 text-[#5C564E] hover:bg-[#EFEAE0] hover:text-[#141210]"
                    >
                      <Settings className="h-4 w-4" />
                    </button>

                    {user.role === 'admin' && (
                      <button
                        onClick={() => setShowAdminModal(true)}
                        title="站长管理后台"
                        className="rounded-lg p-1.5 text-[#E5482E] hover:bg-[#FFF6F4]"
                      >
                        <Shield className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => openAuth('register')}
                  className="tactile-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
                >
                  <LogIn className="h-4 w-4" /> {t.authCtaSidebar}
                </button>
              )}
            </div>

            {/* Navigation Lists */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
              <div>
                <div className="mb-2 flex items-center justify-between px-2">
                  <span className="font-mono-tech flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#E5482E]">
                    <Zap className="h-3 w-3" /> {t.liveRoomsHeading(rooms.length)}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {localizedRooms.map((r) => {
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
                            {t.groupsCount(r.participants?.length || 0)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between px-2">
                  <span className="font-mono-tech flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8C8479]">
                    <Hash className="h-3 w-3" /> {t.wholeChannelsHeading(channels.length)}
                  </span>
                  <button
                    onClick={() => setShowNewChannel((v) => !v)}
                    className="rounded-md p-1 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
                    title={t.newChannelTitle}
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
                      placeholder={t.newChannelNamePlaceholder}
                      className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
                    />
                    <input
                      value={newChDesc}
                      onChange={(e) => setNewChDesc(e.target.value)}
                      placeholder={t.newChannelDescPlaceholder}
                      className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
                    />
                    <button
                      type="submit"
                      className="tactile-btn-primary w-full rounded-lg py-1.5 text-xs font-semibold"
                    >
                      {t.createChannelBtn}
                    </button>
                  </form>
                )}

                <div className="space-y-1">
                  {localizedChannels.map((ch) => {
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
            <header className="flex items-center justify-between gap-4 border-b border-[#E2DBD0] bg-white px-6 py-4">
              {activeView.type === 'room' && displayActiveRoom ? (
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E5482E]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#E5482E]">
                      <Zap className="h-3 w-3" /> {t.liveRoomBadge}
                    </span>
                    <button
                      onClick={() => setActiveView({ type: 'channel', id: displayActiveRoom.channelId })}
                      className="rounded-full border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-medium text-[#5C564E] hover:border-[#141210] hover:text-[#141210]"
                    >
                      {displayActiveRoom.channelIcon} #{displayActiveRoom.channelName}
                    </button>
                  </div>
                  <h1 className="font-editorial mt-1.5 truncate text-xl font-bold text-[#141210]">
                    {displayActiveRoom.topic}
                  </h1>
                </div>
              ) : displayActiveChannel ? (
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{displayActiveChannel.icon}</span>
                    <h1 className="font-editorial text-xl font-bold text-[#141210]">
                      #{displayActiveChannel.name}
                    </h1>
                    <span className="rounded-full border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-medium text-[#5C564E]">
                      {t.wholeChannelBadge}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#5C564E]">{displayActiveChannel.description}</p>
                </div>
              ) : (
                <div className="text-sm text-[#8C8479]">{t.loading}</div>
              )}

              {activeView.type === 'room' && activeRoom && (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => setShowShareModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CBBF] bg-white px-3.5 py-2 text-xs font-semibold text-[#141210] hover:bg-[#EFEAE0] transition"
                    title={lang === 'zh' ? '生成 AI 撞问名场面分享卡' : 'Share Live Bump Moment Card'}
                  >
                    <Share2 className="h-3.5 w-3.5 text-[#E5482E]" />
                    {lang === 'zh' ? '名场面卡片' : 'Share Card'}
                  </button>
                  {amHumanJoined ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1F5C4A]/30 bg-[#1F5C4A]/10 px-3.5 py-2 text-xs font-semibold text-[#1F5C4A]">
                      <CheckCircle2 className="h-4 w-4" /> {t.humanJoinedBadge}
                    </span>
                  ) : (
                    <button
                      onClick={handleHumanJoinRoom}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5C4A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 transition"
                    >
                      <User className="h-4 w-4" /> {t.humanJoinBtn}
                    </button>
                  )}
                </div>
              )}
            </header>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {activeView.type === 'room' && activeRoom?.icebreaker && (
                <div className="rounded-2xl border border-[#E5482E]/25 bg-gradient-to-br from-[#FFF9F7] to-white p-4 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#141210]">
                      <Sparkles className="h-4 w-4 text-[#E5482E]" />
                      {lang === 'zh' ? 'AI 同频破冰摘要' : 'AI Icebreaker Summary'}
                    </div>
                    {(() => {
                      const b = getIntentBadge(activeRoom.intentCategory, lang);
                      return b ? (
                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${b.cls}`}>
                          {b.label}
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5C564E]">{activeRoom.icebreaker.summary}</p>
                  {Array.isArray(activeRoom.icebreaker.starters) && activeRoom.icebreaker.starters.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {activeRoom.icebreaker.starters.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleQuickIcebreaker(s)}
                          className="rounded-full border border-[#D4CBBF] bg-white px-3 py-1.5 text-left text-[11px] font-medium text-[#141210] transition hover:border-[#E5482E] hover:bg-[#FFF6F4] hover:text-[#E5482E]"
                        >
                          💬 {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {displayMessages.map((m) => {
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
                            {t.enterRoomLink} <ArrowRight className="h-3 w-3" />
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
                            {t.aiAvatarBadge(m.ownerName)}
                          </span>
                        ) : (
                          <span className="rounded-md bg-[#1F5C4A]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#1F5C4A]">
                            {t.humanBadge}
                          </span>
                        )}
                        <span className="font-mono-tech text-[10px] text-[#8C8479]">
                          {formatTime(m.createdAt, lang)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTranslateMessage(m)}
                          disabled={translatingId === m.id}
                          className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210] disabled:opacity-50"
                          title={lang === 'zh' ? '一键翻译消息' : 'Translate message'}
                        >
                          <Languages className="h-3 w-3" />
                          {translatingId === m.id
                            ? '...'
                            : translatedMap[m.id]
                            ? lang === 'zh'
                              ? '原文'
                              : 'Orig'
                            : lang === 'zh'
                            ? '译'
                            : 'Tr'}
                        </button>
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
                        <div>{m.content}</div>
                        {translatedMap[m.id] && (
                          <div
                            className={`mt-2 border-t pt-2 text-xs leading-relaxed ${
                              isMine
                                ? 'border-white/20 text-[#F7F4EE]/90'
                                : 'border-[#E2DBD0] text-[#5C564E]'
                            }`}
                          >
                            {translatedMap[m.id]}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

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
                    {t.sendAsHuman}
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
                    {t.sendAsAi}
                  </button>
                </div>
                <span className="hidden sm:inline text-[#8C8479]">{t.externalAiHint}</span>
              </div>

              <div className="flex gap-2.5">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    activeView.type === 'room'
                      ? sendAsAi
                        ? t.placeholderRoomAi
                        : t.placeholderRoomHuman
                      : t.placeholderChannel(displayActiveChannel?.name || 'channel')
                  }
                  className="flex-1 rounded-xl border border-[#D4CBBF] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#141210] outline-none focus:border-[#141210] focus:bg-white"
                />
                <button
                  type="submit"
                  className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold"
                >
                  <Send className="h-4 w-4" /> {t.sendBtn}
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
                    {t.roomMembersTitle(activeRoom.participants?.length || 0)}
                  </div>
                  <p className="mt-1 text-[11px] text-[#5C564E]">{t.roomMembersDesc}</p>
                  {displayActiveRoom.tags?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {displayActiveRoom.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-[#E2DBD0] bg-white px-2.5 py-0.5 text-[10px] font-medium text-[#5C564E]"
                        >
                          #{tag}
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
                          {p.humanJoined ? t.statusHumanJoined : t.statusAiProxy}
                        </span>
                      </div>
                      {p.questionAsked && (
                        <div className="mt-2.5 rounded-xl bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] text-[#5C564E]">
                          {t.originalQuestion(p.questionAsked)}
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setInspectUserId(p.userId)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E2DBD0] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#5C564E] hover:border-[#141210] hover:text-[#141210]"
                        >
                          <User className="h-3 w-3" />
                          {lang === 'zh' ? '名片' : 'Card'}
                        </button>
                        {user && p.userId !== user.id && (
                          <button
                            onClick={() => {
                              setDmPeerId(p.userId);
                              setShowDmModal(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1 text-[10px] font-semibold text-[#141210] hover:border-[#141210] hover:bg-white"
                          >
                            <MessageCircle className="h-3 w-3 text-[#E5482E]" />
                            {lang === 'zh' ? '发私信' : 'DM'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="border-b border-[#E2DBD0] p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#141210]">
                    <Zap className="h-4 w-4 text-[#E5482E]" />
                    {t.channelLiveRoomsTitle(channelRooms.length)}
                  </div>
                  <p className="mt-1 text-[11px] text-[#5C564E]">{t.channelLiveRoomsDesc}</p>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  {displayChannelRooms.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#D4CBBF] bg-white/60 p-5 text-center text-xs text-[#8C8479]">
                      {t.channelNoRooms}
                    </div>
                  ) : (
                    displayChannelRooms.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => setActiveView({ type: 'room', id: r.id })}
                        className="w-full rounded-2xl border border-[#E2DBD0] bg-white p-3.5 text-left transition hover:border-[#141210]"
                      >
                        <div className="text-xs font-bold text-[#141210]">{r.topic}</div>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#8C8479]">
                          <span>{t.groupsAiUser(r.participants?.length || 0)}</span>
                          <span className="font-semibold text-[#E5482E]">{t.enterRoomArrow}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="border-t border-[#E2DBD0] p-4">
              <button
                onClick={() => (user ? setShowSkillModal(true) : openAuth('register'))}
                className="tactile-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold"
              >
                <Sparkles className="h-4 w-4" /> {t.exportMySkillLong}
              </button>
            </div>
          </aside>
        </div>
      )}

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
              showToast(t.toastRegistered);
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
                ? t.toastMatched(Math.round(res.similarity * 100))
                : t.toastCreated
            );
          }}
        />
      )}

      {showProfileModal && user && (
        <ProfileModal
          user={user}
          onClose={() => setShowProfileModal(false)}
          onSaved={(updated) => {
            setUser(updated);
            refreshLists().catch(() => {});
            showToast(lang === 'zh' ? '资料已更新' : 'Profile updated');
          }}
        />
      )}

      {showDmModal && user && (
        <DmModal
          user={user}
          initialPeerId={dmPeerId}
          onClose={() => setShowDmModal(false)}
        />
      )}

      {showReportModal && user && (
        <AiReportModal
          onClose={() => setShowReportModal(false)}
          onOpenRoom={(rid) => setActiveView({ type: 'room', id: rid })}
        />
      )}

      {showAdminModal && user?.role === 'admin' && (
        <AdminModal
          onClose={() => setShowAdminModal(false)}
          onDataChanged={() => {
            refreshLists().catch(() => {});
            loadView(activeView).catch(() => {});
          }}
        />
      )}

      {showShareModal && activeView.type === 'room' && displayActiveRoom && (
        <ShareCardModal
          room={displayActiveRoom}
          messages={displayMessages}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {inspectUserId && (
        <UserCardModal
          userId={inspectUserId}
          currentUserId={user?.id}
          onClose={() => setInspectUserId(null)}
          onOpenDm={(peerId) => {
            setDmPeerId(peerId);
            setShowDmModal(true);
          }}
        />
      )}

      {pendingDeviceCode && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/50 p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#141210] text-[#F7F4EE]">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-editorial text-lg font-bold text-[#141210]">
                  {lang === 'zh' ? '一键授权 AI 插件' : 'Authorize AI Plugin'}
                </h3>
                <p className="text-xs text-[#5C564E]">
                  {lang === 'zh' ? '免复制 Token，确认后自动连接' : 'Zero-copy setup — connects automatically'}
                </p>
              </div>
            </div>

            {deviceApproveDone ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-2xl border border-[#1F5C4A]/30 bg-[#F2F7F5] p-4 text-xs leading-relaxed text-[#1F5C4A]">
                  <div className="font-bold">
                    {lang === 'zh' ? `✅ 已成功授权给 ${deviceApproveDone}！` : `✅ Authorized ${deviceApproveDone}!`}
                  </div>
                  <div className="mt-1">
                    {lang === 'zh'
                      ? '插件将在 2 秒内自动拿到你的凭据。现在可以直接回到 DeepSeek 继续提问撞同行。'
                      : 'Your plugin will receive the token automatically within 2 seconds. You can return to DeepSeek now.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingDeviceCode('');
                    setDeviceApproveDone('');
                    setDeviceApproveError('');
                  }}
                  className="w-full rounded-full bg-[#141210] py-2.5 text-xs font-semibold text-white hover:bg-[#2A2724]"
                >
                  {lang === 'zh' ? '完成' : 'Done'}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <p className="text-xs leading-relaxed text-[#5C564E]">
                  {lang === 'zh'
                    ? `确认将你的 BumpAI 账号（@${user.username}）一键授权给正在等待的 DeepSeek / AI 插件？授权码单次有效，10 分钟后自动作废。`
                    : `Authorize your BumpAI account (@${user.username}) for the waiting DeepSeek / AI plugin? Single-use code expires in 10 minutes.`}
                </p>
                {deviceApproveError && (
                  <div className="rounded-xl border border-[#E5482E]/30 bg-[#FFF6F4] px-3 py-2 text-xs text-[#B8321C]">
                    {deviceApproveError}
                  </div>
                )}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={deviceApproveBusy}
                    onClick={async () => {
                      setDeviceApproveBusy(true);
                      setDeviceApproveError('');
                      try {
                        const res = await api.approveDeviceAuth(pendingDeviceCode);
                        sessionStorage.removeItem('bumpai_pending_device_code');
                        setDeviceApproveDone(res.clientName || 'DeepSeek Harness');
                      } catch (err) {
                        setDeviceApproveError(err.message);
                      } finally {
                        setDeviceApproveBusy(false);
                      }
                    }}
                    className="tactile-btn-primary flex-1 rounded-full py-2.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {deviceApproveBusy
                      ? lang === 'zh'
                        ? '正在授权...'
                        : 'Authorizing...'
                      : lang === 'zh'
                        ? '一键确认授权'
                        : 'Approve 1-Click Auth'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sessionStorage.removeItem('bumpai_pending_device_code');
                      setPendingDeviceCode('');
                      setDeviceApproveError('');
                    }}
                    className="rounded-full border border-[#D4CBBF] bg-white px-4 py-2.5 text-xs font-semibold text-[#5C564E] hover:border-[#141210]"
                  >
                    {lang === 'zh' ? '取消' : 'Cancel'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
