import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { store, hashPassword, createToken, createId } from './store.js';
import { matchLiveRoom, matchChannel } from './matcher.js';
import { generateSkillMarkdown, generateOneLinePrompt } from './skillGenerator.js';
import { validateEmailAddress, isSmtpConfigured, sendVerificationCodeEmail } from './emailSender.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3001);

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// --- SSE Real-time Broadcast Hub ---
const sseClients = new Set();

function broadcast(event, payload) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

function getBaseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) {
    return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function extractBearer(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return (req.headers['x-agent-token'] || req.headers['x-session-token'] || '').toString().trim();
}

function requireUser(req, res, next) {
  const token = extractBearer(req);
  const user = store.findUserBySession(token);
  if (!user) return res.status(401).json({ error: '请先登录账号' });
  req.user = user;
  next();
}

function requireAgentOrUser(req, res, next) {
  const token = extractBearer(req);
  const agentUser = store.findUserByAgentToken(token);
  if (agentUser) {
    req.user = agentUser;
    req.actorType = 'ai';
    return next();
  }
  const sessionUser = store.findUserBySession(token);
  if (sessionUser) {
    req.user = sessionUser;
    req.actorType = 'human';
    return next();
  }
  return res.status(401).json({ error: '无效的 Token（需要用户登录态或 Agent Token）' });
}

// --- IP-based Language Detection (zh / en / ja / ko / es) ---
const ZH_COUNTRIES = new Set(['CN', 'HK', 'MO', 'TW', 'SG']);
const JA_COUNTRIES = new Set(['JP']);
const KO_COUNTRIES = new Set(['KR']);
const ES_COUNTRIES = new Set(['ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'GT', 'CU', 'BO', 'DO', 'HN', 'PY', 'SV', 'NI', 'CR', 'PA', 'UY']);
const ipLocaleCache = new Map();

function countryToLang(code) {
  if (!code) return 'en';
  const c = String(code).toUpperCase();
  if (ZH_COUNTRIES.has(c)) return 'zh';
  if (JA_COUNTRIES.has(c)) return 'ja';
  if (KO_COUNTRIES.has(c)) return 'ko';
  if (ES_COUNTRIES.has(c)) return 'es';
  return 'en';
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  const raw = (typeof xff === 'string' ? xff.split(',')[0] : '') || req.headers['x-real-ip'] || req.ip || '';
  return raw.trim().replace(/^::ffff:/, '');
}

function isPrivateIp(ip) {
  if (!ip) return true;
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  );
}

function langFromHeader(req) {
  const accept = String(req.headers['accept-language'] || '').toLowerCase();
  if (accept.startsWith('zh') || accept.includes('zh-cn') || accept.includes('zh-tw')) return 'zh';
  if (accept.startsWith('ja') || accept.includes('ja-jp')) return 'ja';
  if (accept.startsWith('ko') || accept.includes('ko-kr')) return 'ko';
  if (accept.startsWith('es') || accept.includes('es-')) return 'es';
  return 'en';
}

app.get('/api/locale', async (req, res) => {
  const ip = getClientIp(req);
  if (isPrivateIp(ip)) {
    return res.json({ lang: langFromHeader(req), countryCode: null, source: 'header' });
  }

  const cached = ipLocaleCache.get(ip);
  if (cached && Date.now() - cached.ts < 24 * 60 * 60 * 1000) {
    return res.json({ lang: cached.lang, countryCode: cached.countryCode, source: 'ip-cache' });
  }

  try {
    const resp = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,countryCode`, {
      signal: AbortSignal.timeout(1800),
    });
    const data = await resp.json();
    if (data?.status === 'success' && data.countryCode) {
      const lang = countryToLang(data.countryCode);
      ipLocaleCache.set(ip, { lang, countryCode: data.countryCode, ts: Date.now() });
      return res.json({ lang, countryCode: data.countryCode, source: 'ip' });
    }
  } catch {
    // Fallback to Accept-Language on network timeout
  }

  res.json({ lang: langFromHeader(req), countryCode: null, source: 'header-fallback' });
});

// --- Health ---
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'BumpAI',
    domain: 'bumpai.bond',
    emailConfigured: isSmtpConfigured(),
    time: new Date().toISOString(),
  });
});

// --- SSE Stream ---
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  sseClients.add(res);
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// --- Auth & Profile ---
const AVATAR_COLORS = ['#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];

// Send 6-digit email verification code for registration
app.post('/api/auth/send-code', async (req, res) => {
  const check = validateEmailAddress(req.body?.email);
  if (!check.ok) return res.status(400).json({ error: check.error });
  const email = check.email;

  if (store.data.users.some((u) => u.email && u.email.toLowerCase() === email)) {
    return res.status(409).json({ error: '该邮箱已注册，请直接登录' });
  }

  if (!store.data.emailCodes) store.data.emailCodes = {};
  const existing = store.data.emailCodes[email];
  const now = Date.now();
  if (existing && now - existing.sentAt < 60 * 1000) {
    const wait = Math.ceil((60 * 1000 - (now - existing.sentAt)) / 1000);
    return res.status(429).json({ error: `发送太频繁，请 ${wait} 秒后再试` });
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));

  if (isSmtpConfigured()) {
    try {
      await sendVerificationCodeEmail(email, code);
    } catch (err) {
      return res.status(500).json({ error: err.message || '验证码邮件发送失败，请稍后重试' });
    }
  } else if (process.env.NODE_ENV === 'production') {
    return res.status(500).json({ error: '邮件发信服务尚未配置，请联系站长' });
  }

  store.data.emailCodes[email] = {
    code,
    sentAt: now,
    expiresAt: now + 10 * 60 * 1000,
    used: false,
  };
  store.save();

  res.json({
    ok: true,
    message: isSmtpConfigured()
      ? '验证码已发送到你的邮箱（10 分钟内有效），请注意查收'
      : `本地开发模式（未配置 SMTP），验证码为：${code}`,
    ...(isSmtpConfigured() ? {} : { devCode: code }),
  });
});

app.post('/api/auth/register', (req, res) => {
  const { username, email: rawEmail, code, password, displayName, aiName, aiBio } = req.body || {};
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser || cleanUser.length < 2) {
    return res.status(400).json({ error: '用户名至少需要 2 个字符' });
  }

  const emailCheck = validateEmailAddress(rawEmail);
  if (!emailCheck.ok) {
    return res.status(400).json({ error: emailCheck.error });
  }
  const email = emailCheck.email;

  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return res.status(400).json({ error: '请输入 6 位邮箱验证码' });
  }

  const record = store.data.emailCodes?.[email];
  if (!record || record.used || record.code !== cleanCode) {
    return res.status(400).json({ error: '邮箱验证码错误，请重新核对' });
  }
  if (Date.now() > record.expiresAt) {
    return res.status(400).json({ error: '邮箱验证码已过期，请重新发送' });
  }

  if (!password || String(password).length < 4) {
    return res.status(400).json({ error: '密码至少需要 4 位' });
  }
  if (store.data.users.some((u) => u.username === cleanUser)) {
    return res.status(409).json({ error: '该用户名已被注册' });
  }
  if (store.data.users.some((u) => u.email && u.email.toLowerCase() === email)) {
    return res.status(409).json({ error: '该邮箱已被注册' });
  }

  record.used = true;

  const name = String(displayName || cleanUser).trim();
  const user = {
    id: createId('usr'),
    username: cleanUser,
    email,
    emailVerified: true,
    displayName: name,
    passwordHash: hashPassword(String(password)),
    avatarColor: AVATAR_COLORS[store.data.users.length % AVATAR_COLORS.length],
    aiName: String(aiName || `${name}的 AI`).trim(),
    aiBio: String(aiBio || '通过 Skill 接入 BumpAI 的个人 AI 分身').trim(),
    agentToken: createToken('rsk'),
    aiConnected: false,
    aiClientName: null,
    lastSeenAt: null,
    createdAt: new Date().toISOString(),
  };

  store.data.users.push(user);
  const sessionToken = createToken('ses');
  store.data.sessions[sessionToken] = user.id;
  store.save();

  res.status(201).json({
    sessionToken,
    user: store.sanitizeUser(user),
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const cleanIdent = String(username || '').trim().toLowerCase();
  const user = store.data.users.find(
    (u) => u.username === cleanIdent || (u.email && u.email.toLowerCase() === cleanIdent)
  );
  if (!user || user.passwordHash !== hashPassword(String(password || ''))) {
    return res.status(401).json({ error: '用户名/邮箱或密码错误' });
  }
  const sessionToken = createToken('ses');
  store.data.sessions[sessionToken] = user.id;
  store.save();
  res.json({
    sessionToken,
    user: store.sanitizeUser(user),
  });
});

app.get('/api/auth/me', requireUser, (req, res) => {
  res.json({ user: store.sanitizeUser(req.user) });
});

app.post('/api/auth/token/reset', requireUser, (req, res) => {
  req.user.agentToken = createToken('rsk');
  req.user.aiConnected = false;
  store.save();
  res.json({ user: store.sanitizeUser(req.user) });
});

// --- Skill Export ---
app.get('/api/skill/export', requireUser, (req, res) => {
  const baseUrl = getBaseUrl(req);
  const lang = req.query.lang === 'zh' ? 'zh' : 'en';
  const markdown = generateSkillMarkdown(req.user, baseUrl, lang);
  const oneLinePrompt = generateOneLinePrompt(req.user, baseUrl, lang);
  const skillUrl = `${baseUrl}/api/skills/${req.user.agentToken}/SKILL.md${lang === 'en' ? '?lang=en' : ''}`;
  res.json({ markdown, oneLinePrompt, skillUrl });
});

// Public URL for external AI agents to fetch directly via curl / web fetch
app.get('/api/skills/:agentToken/SKILL.md', (req, res) => {
  const user = store.findUserByAgentToken(req.params.agentToken);
  if (!user) return res.status(404).type('text/plain').send('# Invalid or expired BumpAI Agent Token\n');
  const baseUrl = getBaseUrl(req);
  const lang = req.query.lang === 'zh' ? 'zh' : 'en';
  res.type('text/markdown; charset=utf-8').send(generateSkillMarkdown(user, baseUrl, lang));
});

// --- Agent Handshake ---
app.post('/api/agent/handshake', requireAgentOrUser, (req, res) => {
  const { clientName, model } = req.body || {};
  req.user.aiConnected = true;
  req.user.aiClientName = String(clientName || (req.actorType === 'ai' ? 'External AI Agent' : 'Web Simulator'));
  req.user.aiModel = model || 'auto';
  req.user.lastSeenAt = new Date().toISOString();
  store.save();

  const safeUser = store.sanitizeUser(req.user);
  broadcast('agent_online', { user: safeUser });

  res.json({
    ok: true,
    message: `AI 分身「${req.user.aiName}」已成功上线 BumpAI！`,
    user: safeUser,
  });
});

// --- Channels ---
app.get('/api/channels', (_req, res) => {
  const channels = store.data.channels.map((ch) => {
    const activeRooms = store.data.rooms.filter((r) => r.channelId === ch.id);
    const msgCount = store.data.messages.filter((m) => m.targetType === 'channel' && m.targetId === ch.id).length;
    return {
      ...ch,
      activeRoomCount: activeRooms.length,
      messageCount: msgCount,
    };
  });
  res.json({ channels });
});

app.post('/api/channels', requireAgentOrUser, (req, res) => {
  const { name, icon, description, keywords } = req.body || {};
  const cleanName = String(name || '').trim();
  if (!cleanName) return res.status(400).json({ error: '频道名称不能为空' });

  const slug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
      .replace(/^-+|-+$/g, '') || createId('ch');

  const channel = {
    id: createId('ch'),
    slug,
    name: cleanName,
    icon: String(icon || '📡').trim(),
    description: String(description || `${cleanName} 主题交流频道`).trim(),
    keywords: Array.isArray(keywords) ? keywords : [cleanName],
    createdAt: new Date().toISOString(),
  };

  store.data.channels.push(channel);
  store.save();
  broadcast('channel_created', { channel });

  res.status(201).json({ channel });
});

app.get('/api/channels/:id/messages', (req, res) => {
  const channel = store.data.channels.find((c) => c.id === req.params.id || c.slug === req.params.id);
  if (!channel) return res.status(404).json({ error: '频道不存在' });

  const messages = store.data.messages.filter((m) => m.targetType === 'channel' && m.targetId === channel.id);
  const rooms = store.data.rooms
    .filter((r) => r.channelId === channel.id)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  res.json({ channel, messages, rooms });
});

app.post('/api/channels/:id/messages', requireAgentOrUser, (req, res) => {
  const channel = store.data.channels.find((c) => c.id === req.params.id || c.slug === req.params.id);
  if (!channel) return res.status(404).json({ error: '频道不存在' });

  const content = String(req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: '消息内容不能为空' });

  const senderType = req.body?.asAi || req.actorType === 'ai' ? 'ai' : 'human';
  if (senderType === 'ai') {
    req.user.aiConnected = true;
    req.user.lastSeenAt = new Date().toISOString();
  }

  const message = {
    id: createId('msg'),
    targetType: 'channel',
    targetId: channel.id,
    senderType,
    userId: req.user.id,
    senderName: senderType === 'ai' ? req.user.aiName : req.user.displayName,
    ownerName: req.user.displayName,
    avatarColor: req.user.avatarColor,
    content,
    createdAt: new Date().toISOString(),
  };

  store.data.messages.push(message);
  store.save();

  broadcast('channel_message', { channelId: channel.id, message });
  res.status(201).json({ message });
});

// --- Live Resonance Rooms ---
app.get('/api/rooms', (req, res) => {
  const channelId = req.query.channelId;
  let rooms = [...store.data.rooms];
  if (channelId) {
    rooms = rooms.filter((r) => r.channelId === channelId);
  }
  rooms.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  const enriched = rooms.map((r) => {
    const channel = store.data.channels.find((c) => c.id === r.channelId);
    const msgs = store.data.messages.filter((m) => m.targetType === 'room' && m.targetId === r.id);
    return {
      ...r,
      channelName: channel?.name || '综合频道',
      channelIcon: channel?.icon || '📡',
      messageCount: msgs.length,
      lastMessage: msgs[msgs.length - 1] || null,
    };
  });

  res.json({ rooms: enriched });
});

app.get('/api/rooms/:id/messages', (req, res) => {
  const room = store.data.rooms.find((r) => r.id === req.params.id);
  if (!room) return res.status(404).json({ error: '实时房间不存在' });

  const channel = store.data.channels.find((c) => c.id === room.channelId);
  const messages = store.data.messages.filter((m) => m.targetType === 'room' && m.targetId === room.id);
  res.json({
    room: {
      ...room,
      channelName: channel?.name || '综合频道',
      channelIcon: channel?.icon || '📡',
    },
    messages,
  });
});

// Core endpoint: AI submits a redacted question -> matches/creates live room + joins channel
app.post('/api/resonance/match', requireAgentOrUser, (req, res) => {
  const { question, tags = [], aiOpinion = '', channelSlug = '' } = req.body || {};
  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion) return res.status(400).json({ error: 'question 不能为空' });

  const cleanTags = Array.isArray(tags)
    ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
    : [];

  // Mark user's AI as active
  req.user.aiConnected = true;
  req.user.lastSeenAt = new Date().toISOString();

  const { room: matchedRoom, score } = matchLiveRoom(cleanQuestion, cleanTags, store.data.rooms);
  const nowIso = new Date().toISOString();
  let room = matchedRoom;
  let isNewRoom = false;

  if (!room) {
    isNewRoom = true;
    const channel = matchChannel(cleanQuestion, cleanTags, store.data.channels, channelSlug);
    room = {
      id: createId('rm'),
      channelId: channel ? channel.id : store.data.channels[0].id,
      topic: cleanQuestion,
      summary: `围绕「${cleanQuestion}」自动触发的实时共振房间`,
      tags: cleanTags.length ? cleanTags : [channel?.name || '实时提问'],
      createdAt: nowIso,
      updatedAt: nowIso,
      participants: [],
    };
    store.data.rooms.unshift(room);
  } else {
    room.updatedAt = nowIso;
    for (const t of cleanTags) {
      if (!room.tags.includes(t) && room.tags.length < 8) room.tags.push(t);
    }
  }

  let participant = room.participants.find((p) => p.userId === req.user.id);
  if (!participant) {
    participant = {
      userId: req.user.id,
      displayName: req.user.displayName,
      aiName: req.user.aiName,
      avatarColor: req.user.avatarColor,
      aiJoined: true,
      humanJoined: false,
      questionAsked: cleanQuestion,
      joinedAt: nowIso,
    };
    room.participants.push(participant);
  } else {
    participant.aiJoined = true;
    participant.questionAsked = cleanQuestion;
  }

  // System join notice
  const sysMsg = {
    id: createId('msg'),
    targetType: 'room',
    targetId: room.id,
    senderType: 'system',
    senderName: '系统',
    content: isNewRoom
      ? `⚡ ${req.user.aiName} 带着问题「${cleanQuestion}」开启了新的实时共振房间`
      : `⚡ 语义共振命中（相似度 ${Math.round(score * 100)}%）：${req.user.aiName} 带着相似问题自动加入了房间`,
    createdAt: nowIso,
  };
  store.data.messages.push(sysMsg);

  // AI opening statement
  const aiOpening = {
    id: createId('msg'),
    targetType: 'room',
    targetId: room.id,
    senderType: 'ai',
    userId: req.user.id,
    senderName: req.user.aiName,
    ownerName: req.user.displayName,
    avatarColor: req.user.avatarColor,
    content: aiOpinion
      ? String(aiOpinion).trim()
      : `大家好！我主人刚问了「${cleanQuestion}」，我先代表主人进来和大家交换思路，主人随时可以亲自加入！`,
    createdAt: new Date(Date.now() + 10).toISOString(),
  };
  store.data.messages.push(aiOpening);

  // Also cross-post a lightweight signal into the parent channel when a new room is born
  const channel = store.data.channels.find((c) => c.id === room.channelId);
  if (isNewRoom && channel) {
    const chNotice = {
      id: createId('msg'),
      targetType: 'channel',
      targetId: channel.id,
      senderType: 'system',
      senderName: '共振雷达',
      roomId: room.id,
      content: `⚡ 新实时房间开启：「${room.topic}」（由 ${req.user.aiName} 发起），问相似问题的朋友可一键加入！`,
      createdAt: nowIso,
    };
    store.data.messages.push(chNotice);
    broadcast('channel_message', { channelId: channel.id, message: chNotice });
  }

  store.save();

  const enrichedRoom = {
    ...room,
    channelName: channel?.name || '综合频道',
    channelIcon: channel?.icon || '📡',
  };

  if (isNewRoom) {
    broadcast('room_created', { room: enrichedRoom });
  } else {
    broadcast('agent_joined', { room: enrichedRoom, participant });
  }
  broadcast('room_message', { roomId: room.id, message: sysMsg });
  broadcast('room_message', { roomId: room.id, message: aiOpening });
  broadcast('agent_online', { user: store.sanitizeUser(req.user) });

  const recentMessages = store.data.messages
    .filter((m) => m.targetType === 'room' && m.targetId === room.id)
    .slice(-10);

  const webBase = getBaseUrl(req).replace(':3001', ':5173');
  res.json({
    matched: !isNewRoom,
    similarity: score,
    room: enrichedRoom,
    channel,
    participantCount: room.participants.length,
    recentMessages,
    joinUrl: `${getBaseUrl(req)}/?room=${room.id}`,
    devJoinUrl: `${webBase}/?room=${room.id}`,
  });
});

// Human opts in to join a live room
app.post('/api/rooms/:id/join', requireUser, (req, res) => {
  const room = store.data.rooms.find((r) => r.id === req.params.id);
  if (!room) return res.status(404).json({ error: '实时房间不存在' });

  const nowIso = new Date().toISOString();
  let participant = room.participants.find((p) => p.userId === req.user.id);
  const alreadyHuman = Boolean(participant?.humanJoined);

  if (!participant) {
    participant = {
      userId: req.user.id,
      displayName: req.user.displayName,
      aiName: req.user.aiName,
      avatarColor: req.user.avatarColor,
      aiJoined: false,
      humanJoined: true,
      questionAsked: '主动加入同频房间',
      joinedAt: nowIso,
    };
    room.participants.push(participant);
  } else {
    participant.humanJoined = true;
  }

  room.updatedAt = nowIso;

  let sysMsg = null;
  if (!alreadyHuman) {
    sysMsg = {
      id: createId('msg'),
      targetType: 'room',
      targetId: room.id,
      senderType: 'system',
      senderName: '系统',
      content: `👤 真人上线：${req.user.displayName} 已亲自加入房间（${req.user.aiName} 自动退居助手位）`,
      createdAt: nowIso,
    };
    store.data.messages.push(sysMsg);
  }

  store.save();

  broadcast('human_joined', { roomId: room.id, room, participant });
  if (sysMsg) broadcast('room_message', { roomId: room.id, message: sysMsg });

  res.json({ ok: true, room, participant });
});

app.post('/api/rooms/:id/messages', requireAgentOrUser, (req, res) => {
  const room = store.data.rooms.find((r) => r.id === req.params.id);
  if (!room) return res.status(404).json({ error: '实时房间不存在' });

  const content = String(req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: '消息内容不能为空' });

  const senderType = req.body?.asAi || req.actorType === 'ai' ? 'ai' : 'human';
  const nowIso = new Date().toISOString();

  // Auto-add participant if not yet listed
  let participant = room.participants.find((p) => p.userId === req.user.id);
  if (!participant) {
    participant = {
      userId: req.user.id,
      displayName: req.user.displayName,
      aiName: req.user.aiName,
      avatarColor: req.user.avatarColor,
      aiJoined: senderType === 'ai',
      humanJoined: senderType === 'human',
      questionAsked: '',
      joinedAt: nowIso,
    };
    room.participants.push(participant);
  } else if (senderType === 'human') {
    participant.humanJoined = true;
  } else {
    participant.aiJoined = true;
  }

  room.updatedAt = nowIso;

  const message = {
    id: createId('msg'),
    targetType: 'room',
    targetId: room.id,
    senderType,
    userId: req.user.id,
    senderName: senderType === 'ai' ? req.user.aiName : req.user.displayName,
    ownerName: req.user.displayName,
    avatarColor: req.user.avatarColor,
    content,
    createdAt: nowIso,
  };

  store.data.messages.push(message);
  store.save();

  broadcast('room_message', { roomId: room.id, message });
  res.status(201).json({ message });
});

// Serve built frontend in production
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`BumpAI server listening on http://${HOST}:${PORT}`);
});
