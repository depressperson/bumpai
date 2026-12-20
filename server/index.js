import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { store, hashPassword, verifyPassword, createToken, createId } from './store.js';
import { matchLiveRoomAsync, matchChannel } from './matcher.js';
import { classifySocialIntent, generateIcebreakerCard } from './socialEngine.js';
import { translateText } from './translator.js';
import { registerOAuthRoutes, getOAuthProvidersStatus, sanitizeSafeUrl } from './oauth.js';
import { registerMcpAndOpenApiRoutes } from './mcpAndOpenApi.js';
import { generateSkillMarkdown, generateOneLinePrompt } from './skillGenerator.js';
import {
  validateEmailAddress,
  isSmtpConfigured,
  getEmailQuotaStatus,
  sendVerificationCodeEmail,
  sendPasswordResetEmail,
  sendBumpRecallEmail,
} from './emailSender.js';
import { createRateLimiter } from './rateLimit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3001);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

const ALLOWED_ORIGINS = new Set([
  'https://bumpai.bond',
  'https://www.bumpai.bond',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
]);

app.use(
  cors({
    origin(origin, cb) {
      // Allow non-browser clients (curl / AI Agents) and whitelisted browser origins
      if (!origin || ALLOWED_ORIGINS.has(origin)) return cb(null, true);
      return cb(null, false);
    },
  })
);

// Security HTTP headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://avatars.githubusercontent.com https://lh3.googleusercontent.com https://cdn.discordapp.com https://pbs.twimg.com https://foruda.gitee.com https://gitee.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  next();
});

app.use(express.json({ limit: '256kb' }));

// --- Rate Limiters ---
const codeRateLimit = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 6, message: '验证码请求过于频繁，请 10 分钟后再试' });
const authRateLimit = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 20, message: '登录/注册尝试过于频繁，请稍后再试' });
const writeRateLimit = createRateLimiter({ windowMs: 60 * 1000, max: 45, message: '发言/操作过于频繁，请稍候片刻' });
const analyticsRateLimit = createRateLimiter({ windowMs: 60 * 1000, max: 60, message: 'Too many requests' });

// --- Email recall cooldown (6 hours per user, opt-in only, skipped if user is currently online) ---
const lastRecallEmailAt = new Map();
function isUserOnline(userId) {
  for (const client of sseClients) {
    if (client.userId === userId) return true;
  }
  return false;
}

function notifyUser({ userId, type, title, body, roomId = null, peerId = null, baseUrl = 'https://bumpai.bond' }) {
  const notif = store.addNotification({ userId, type, title, body, roomId, peerId });
  sendToUser(userId, 'notification', { userId, notification: notif });

  const target = store.data.users.find((u) => u.id === userId);
  if (
    target?.email &&
    target.emailNotify === true &&
    !target.email.endsWith('@bumpai.bond') &&
    !isUserOnline(userId)
  ) {
    const now = Date.now();
    const last = lastRecallEmailAt.get(userId) || 0;
    if (now - last > 6 * 60 * 60 * 1000) {
      lastRecallEmailAt.set(userId, now);
      const url = roomId ? `${baseUrl}/?room=${roomId}` : baseUrl;
      sendBumpRecallEmail(target.email, title, body, url);
    }
  }
  return notif;
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: '仅站长管理员可访问' });
  }
  next();
}

// --- SSE Real-time Broadcast Hub (Public + Per-User Private Isolation) ---
const sseClients = new Set(); // { res, userId }

function broadcast(event, payload) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.res.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function sendToUser(userId, event, payload) {
  if (!userId) return;
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    if (client.userId !== userId) continue;
    try {
      client.res.write(frame);
    } catch {
      sseClients.delete(client);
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

// --- Agent Token New-IP Anomaly Detection (Zero Raw IP Stored) ---
const lastIpAlertAt = new Map();
const IP_HASH_SALT = process.env.ANALYTICS_SALT || crypto.randomBytes(16).toString('hex');

function trackAgentTokenIp(user, req) {
  if (!user) return;
  const rawIp = String(req.ip || req.socket?.remoteAddress || '');
  if (!rawIp) return;
  const ipHash = crypto.createHash('sha256').update(`${IP_HASH_SALT}:${rawIp}`).digest('hex').slice(0, 12);
  if (user.lastAgentIpHash && user.lastAgentIpHash !== ipHash) {
    const now = Date.now();
    const prevAlert = lastIpAlertAt.get(user.id) || 0;
    if (now - prevAlert > 30 * 60 * 1000) {
      lastIpAlertAt.set(user.id, now);
      notifyUser({
        userId: user.id,
        type: 'security',
        title: '⚠️ 检测到你的 AI Token 在新网络环境使用',
        body: '若非本人设备操作，请立即在「导出 AI Skill」底部点击「重置 Agent Token」吊销旧密钥。',
        baseUrl: getBaseUrl(req),
      });
    }
  }
  if (user.lastAgentIpHash !== ipHash) {
    user.lastAgentIpHash = ipHash;
    store.save();
  }
}

function requireAgentOrUser(req, res, next) {
  const token = extractBearer(req);
  const agentUser = store.findUserByAgentToken(token);
  if (agentUser) {
    req.user = agentUser;
    req.actorType = 'ai';
    trackAgentTokenIp(agentUser, req);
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

function isEmailVerifyRequired() {
  if (typeof store.data.settings?.emailVerifyRequired === 'boolean') {
    return store.data.settings.emailVerifyRequired;
  }
  return process.env.EMAIL_VERIFY_REQUIRED !== 'false';
}

// --- Health ---
app.get('/api/health', (_req, res) => {
  const oauthProviders = getOAuthProvidersStatus();
  res.json({
    ok: true,
    service: 'BumpAI',
    domain: 'bumpai.bond',
    emailConfigured: isSmtpConfigured(),
    emailVerifyRequired: isEmailVerifyRequired(),
    githubOAuthEnabled: oauthProviders.github,
    oauthProviders,
    mcpEndpoint: '/api/mcp',
    openApiUrl: '/openapi.json',
    time: new Date().toISOString(),
  });
});

// --- SSE Stream ---
app.get('/api/events', (req, res) => {
  const token = String(req.query.token || '').trim() || extractBearer(req);
  const authedUser = store.findUserBySession(token);
  const client = { res, userId: authedUser ? authedUser.id : null };

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-store');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, authed: Boolean(client.userId) })}\n\n`);

  sseClients.add(client);
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(client);
  });
});

// --- Auth & Profile ---
const AVATAR_COLORS = ['#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];

// Send 6-digit email verification code for registration
app.post('/api/auth/send-code', codeRateLimit, async (req, res) => {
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

// --- Email OTP Passwordless 1-Step Login / Auto-Register ---
app.post('/api/auth/otp/send', codeRateLimit, async (req, res) => {
  const check = validateEmailAddress(req.body?.email);
  if (!check.ok) return res.status(400).json({ error: check.error });
  const email = check.email;

  if (!store.data.otpCodes) store.data.otpCodes = {};
  const existing = store.data.otpCodes[email];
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

  store.data.otpCodes[email] = {
    code,
    sentAt: now,
    expiresAt: now + 10 * 60 * 1000,
    used: false,
    attempts: 0,
  };
  store.save();

  res.json({
    ok: true,
    message: isSmtpConfigured()
      ? '验证码已发送（10 分钟内有效），新邮箱将自动注册'
      : `本地开发模式，验证码为：${code}`,
    ...(isSmtpConfigured() ? {} : { devCode: code }),
  });
});

app.post('/api/auth/otp/verify', authRateLimit, (req, res) => {
  const check = validateEmailAddress(req.body?.email);
  if (!check.ok) return res.status(400).json({ error: check.error });
  const email = check.email;
  const cleanCode = String(req.body?.code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return res.status(400).json({ error: '请输入 6 位邮箱验证码' });
  }

  const record = store.data.otpCodes?.[email];
  if (!record || record.used) {
    return res.status(400).json({ error: '请先获取有效的邮箱验证码' });
  }
  if (Date.now() > record.expiresAt) {
    return res.status(400).json({ error: '验证码已过期，请重新发送' });
  }
  if ((record.attempts || 0) >= 5) {
    record.used = true;
    store.save();
    return res.status(429).json({ error: '验证码错误次数过多，请重新发送' });
  }
  if (record.code !== cleanCode) {
    record.attempts = (record.attempts || 0) + 1;
    store.save();
    return res.status(400).json({ error: '验证码错误，请重新核对' });
  }
  record.used = true;

  let user = store.data.users.find((u) => u.email && u.email.toLowerCase() === email);
  let isNew = false;
  const nowIso = new Date().toISOString();

  if (!user) {
    isNew = true;
    const localPart = email.split('@')[0] || 'builder';
    const baseHandle =
      localPart
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 18) || 'builder';
    let uname = baseHandle;
    let suffix = 1;
    while (store.data.users.some((u) => u.username.toLowerCase() === uname)) {
      uname = `${baseHandle}_${suffix++}`;
    }
    const colors = ['#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];
    const adminEmail = (process.env.ADMIN_EMAIL || process.env.SMTP_USER || '').toLowerCase();
    user = {
      id: createId('usr'),
      username: uname,
      email,
      emailVerified: true,
      displayName: uname,
      passwordHash: hashPassword(createToken('otppw')),
      avatarColor: colors[store.data.users.length % colors.length],
      aiName: `${uname}'s AI`,
      aiBio: 'Exploring BumpAI with my AI agent',
      agentToken: createToken('rsk'),
      aiConnected: false,
      aiClientName: null,
      aiModel: 'auto',
      emailNotify: true,
      role: adminEmail && email === adminEmail ? 'admin' : 'user',
      lastSeenAt: nowIso,
      createdAt: nowIso,
    };
    store.data.users.push(user);
  } else {
    user.emailVerified = true;
    user.lastSeenAt = nowIso;
  }

  const sessionToken = createToken('sess');
  store.data.sessions[sessionToken] = user.id;
  store.save();

  res.json({
    sessionToken,
    user: store.sanitizeUser(user),
    isNew,
  });
});

app.post('/api/auth/register', authRateLimit, (req, res) => {
  const { username, email: rawEmail, code, password, displayName, aiName, aiBio } = req.body || {};
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9_.-]{2,32}$/.test(cleanUser)) {
    return res.status(400).json({ error: '用户名需为 2~32 位字母、数字、下划线或点号' });
  }

  const emailCheck = validateEmailAddress(rawEmail);
  if (!emailCheck.ok) {
    return res.status(400).json({ error: emailCheck.error });
  }
  const email = emailCheck.email;

  const verifyRequired = isEmailVerifyRequired();
  let verified = false;
  if (verifyRequired) {
    const cleanCode = String(code || '').trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      return res.status(400).json({ error: '请输入 6 位邮箱验证码' });
    }

    const record = store.data.emailCodes?.[email];
    if (!record || record.used) {
      return res.status(400).json({ error: '请先获取有效的邮箱验证码' });
    }
    if (Date.now() > record.expiresAt) {
      return res.status(400).json({ error: '邮箱验证码已过期，请重新发送' });
    }
    if ((record.attempts || 0) >= 5) {
      record.used = true;
      store.save();
      return res.status(429).json({ error: '验证码错误次数过多，请重新发送新验证码' });
    }
    if (record.code !== cleanCode) {
      record.attempts = (record.attempts || 0) + 1;
      store.save();
      return res.status(400).json({ error: '邮箱验证码错误，请重新核对' });
    }
    record.used = true;
    verified = true;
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

  const name = String(displayName || cleanUser).trim();
  const isOwnerAdmin =
    process.env.SMTP_USER && email.toLowerCase() === process.env.SMTP_USER.toLowerCase();
  const user = {
    id: createId('usr'),
    username: cleanUser,
    email,
    emailVerified: verified,
    displayName: name,
    passwordHash: hashPassword(String(password)),
    avatarColor: AVATAR_COLORS[store.data.users.length % AVATAR_COLORS.length],
    aiName: String(aiName || `${name}的 AI`).trim(),
    aiBio: String(aiBio || '通过 Skill 接入 BumpAI 的个人 AI 分身').trim(),
    agentToken: createToken('rsk'),
    aiConnected: false,
    aiClientName: null,
    emailNotify: false,
    role: isOwnerAdmin ? 'admin' : 'user',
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

app.post('/api/auth/login', authRateLimit, (req, res) => {
  const { username, password } = req.body || {};
  const cleanIdent = String(username || '').trim().toLowerCase();
  const user = store.data.users.find(
    (u) => u.username === cleanIdent || (u.email && u.email.toLowerCase() === cleanIdent)
  );
  if (!user || !verifyPassword(String(password || ''), user.passwordHash)) {
    return res.status(401).json({ error: '用户名/邮箱或密码错误' });
  }
  // Transparently upgrade legacy SHA-256 hash to scrypt on login
  if (!user.passwordHash.startsWith('scrypt:')) {
    user.passwordHash = hashPassword(String(password));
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

app.post('/api/auth/logout', requireUser, (req, res) => {
  const token = extractBearer(req);
  if (token && store.data.sessions[token]) {
    delete store.data.sessions[token];
    store.save();
  }
  res.json({ ok: true });
});

app.post('/api/auth/token/reset', requireUser, (req, res) => {
  req.user.agentToken = createToken('rsk');
  req.user.aiConnected = false;
  store.save();
  res.json({ user: store.sanitizeUser(req.user) });
});

// --- 1-Click Zero-Copy Device Auth (for DeepSeek Harness / CLI Plugins) ---
const deviceAuthSessions = new Map(); // code -> { secret, clientName, status, agentToken, username, displayName, expiresAt }

function pruneDeviceAuthSessions() {
  const now = Date.now();
  for (const [code, item] of deviceAuthSessions.entries()) {
    if (now > item.expiresAt) deviceAuthSessions.delete(code);
  }
}

app.post('/api/auth/device/start', authRateLimit, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');
  pruneDeviceAuthSessions();
  const clientName = String(req.body?.clientName || 'DeepSeek Harness').trim().slice(0, 60) || 'DeepSeek Harness';
  const code = `dev_${crypto.randomBytes(12).toString('hex')}`;
  const secret = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + 10 * 60 * 1000;
  deviceAuthSessions.set(code, {
    secret,
    clientName,
    status: 'pending',
    agentToken: null,
    username: null,
    displayName: null,
    expiresAt,
  });
  const baseUrl = getBaseUrl(req);
  res.json({
    code,
    secret,
    clientName,
    verifyUrl: `${baseUrl}/?deviceCode=${encodeURIComponent(code)}`,
    expiresInSeconds: 600,
  });
});

app.post('/api/auth/device/approve', requireUser, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');
  pruneDeviceAuthSessions();
  const code = String(req.body?.code || '').trim();
  const entry = deviceAuthSessions.get(code);
  if (!entry || Date.now() > entry.expiresAt) {
    return res.status(410).json({ error: '授权链接已失效，请回到插件重新发起授权' });
  }
  if (entry.status !== 'pending') {
    return res.status(409).json({ error: '该授权码已使用' });
  }
  entry.status = 'approved';
  entry.agentToken = req.user.agentToken;
  entry.username = req.user.username;
  entry.displayName = req.user.displayName;
  req.user.aiConnected = true;
  req.user.aiClientName = entry.clientName;
  req.user.lastSeenAt = new Date().toISOString();
  store.save();
  res.json({ ok: true, clientName: entry.clientName });
});

app.get('/api/auth/device/poll', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');
  pruneDeviceAuthSessions();
  const code = String(req.query?.code || '').trim();
  const secret = String(req.query?.secret || '').trim();
  const entry = deviceAuthSessions.get(code);
  if (!entry || Date.now() > entry.expiresAt) {
    return res.status(410).json({ status: 'expired' });
  }
  const a = Buffer.from(entry.secret);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: 'Invalid device secret' });
  }
  if (entry.status !== 'approved') {
    return res.json({ status: 'pending' });
  }
  // Single-use: consume immediately once retrieved by the polling plugin
  const payload = {
    status: 'approved',
    agentToken: entry.agentToken,
    username: entry.username,
    displayName: entry.displayName,
  };
  deviceAuthSessions.delete(code);
  res.json(payload);
});

// --- Password Reset (Email Code) ---
app.post('/api/auth/reset-password/send-code', codeRateLimit, async (req, res) => {
  const check = validateEmailAddress(req.body?.email);
  if (!check.ok) return res.status(400).json({ error: check.error });
  const email = check.email;

  const user = store.data.users.find((u) => u.email && u.email.toLowerCase() === email);
  if (!user) return res.status(404).json({ error: '未找到使用该邮箱注册的账号' });

  const key = `reset:${email}`;
  if (!store.data.emailCodes) store.data.emailCodes = {};
  const existing = store.data.emailCodes[key];
  const now = Date.now();
  if (existing && now - existing.sentAt < 60 * 1000) {
    const wait = Math.ceil((60 * 1000 - (now - existing.sentAt)) / 1000);
    return res.status(429).json({ error: `发送太频繁，请 ${wait} 秒后再试` });
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  if (isSmtpConfigured()) {
    try {
      await sendPasswordResetEmail(email, code);
    } catch (err) {
      return res.status(500).json({ error: err.message || '重置邮件发送失败' });
    }
  } else if (process.env.NODE_ENV === 'production') {
    return res.status(500).json({ error: '邮件发信服务尚未配置' });
  }

  store.data.emailCodes[key] = {
    code,
    sentAt: now,
    expiresAt: now + 10 * 60 * 1000,
    used: false,
  };
  store.save();

  res.json({
    ok: true,
    message: isSmtpConfigured()
      ? '密码重置验证码已发送到你的邮箱（10 分钟内有效）'
      : `本地开发模式重置码：${code}`,
    ...(isSmtpConfigured() ? {} : { devCode: code }),
  });
});

app.post('/api/auth/reset-password/confirm', authRateLimit, (req, res) => {
  const check = validateEmailAddress(req.body?.email);
  if (!check.ok) return res.status(400).json({ error: check.error });
  const email = check.email;
  const cleanCode = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (!/^\d{6}$/.test(cleanCode)) return res.status(400).json({ error: '请输入 6 位验证码' });
  if (newPassword.length < 4) return res.status(400).json({ error: '新密码至少需要 4 位' });

  const key = `reset:${email}`;
  const record = store.data.emailCodes?.[key];
  if (!record || record.used) {
    return res.status(400).json({ error: '请先获取有效的重置验证码' });
  }
  if (Date.now() > record.expiresAt) {
    return res.status(400).json({ error: '验证码已过期，请重新发送' });
  }
  if ((record.attempts || 0) >= 5) {
    record.used = true;
    store.save();
    return res.status(429).json({ error: '验证码错误次数过多，请重新发送' });
  }
  if (record.code !== cleanCode) {
    record.attempts = (record.attempts || 0) + 1;
    store.save();
    return res.status(400).json({ error: '验证码错误，请重新核对' });
  }

  const user = store.data.users.find((u) => u.email && u.email.toLowerCase() === email);
  if (!user) return res.status(404).json({ error: '账号不存在' });

  record.used = true;
  user.passwordHash = hashPassword(newPassword);
  // Invalidate old sessions for security
  for (const [tok, uid] of Object.entries(store.data.sessions)) {
    if (uid === user.id) delete store.data.sessions[tok];
  }
  store.save();

  res.json({ ok: true, message: '密码重置成功，请使用新密码登录' });
});

// --- Profile & AI Persona Update ---
app.patch('/api/auth/profile', requireUser, (req, res) => {
  const {
    displayName,
    aiName,
    aiBio,
    avatarColor,
    emailNotify,
    highSignalOnly,
    buildingProject,
    skills,
    githubUrl,
    xUrl,
    websiteUrl,
  } = req.body || {};
  if (displayName !== undefined && String(displayName).trim()) {
    req.user.displayName = String(displayName).trim().slice(0, 32);
  }
  if (aiName !== undefined && String(aiName).trim()) {
    req.user.aiName = String(aiName).trim().slice(0, 40);
  }
  if (aiBio !== undefined) {
    req.user.aiBio = String(aiBio).trim().slice(0, 140);
  }
  if (buildingProject !== undefined) {
    req.user.buildingProject = String(buildingProject).trim().slice(0, 80);
  }
  if (skills !== undefined) {
    const arr = Array.isArray(skills)
      ? skills
      : String(skills || '')
          .split(/[,，\s]+/)
          .filter(Boolean);
    req.user.skills = arr.map((s) => String(s).trim().slice(0, 24)).filter(Boolean).slice(0, 6);
  }
  if (githubUrl !== undefined) req.user.githubUrl = sanitizeSafeUrl(githubUrl);
  if (xUrl !== undefined) req.user.xUrl = sanitizeSafeUrl(xUrl);
  if (websiteUrl !== undefined) req.user.websiteUrl = sanitizeSafeUrl(websiteUrl);
  if (avatarColor && /^#[0-9a-fA-F]{6}$/.test(String(avatarColor))) {
    req.user.avatarColor = String(avatarColor);
  }
  if (typeof emailNotify === 'boolean') {
    req.user.emailNotify = emailNotify;
  }
  if (typeof highSignalOnly === 'boolean') {
    req.user.highSignalOnly = highSignalOnly;
  }
  // Propagate display/AI name updates to existing room participants
  for (const r of store.data.rooms) {
    for (const p of r.participants) {
      if (p.userId === req.user.id) {
        p.displayName = req.user.displayName;
        p.aiName = req.user.aiName;
        p.avatarColor = req.user.avatarColor;
      }
    }
  }
  store.save();
  res.json({ user: store.sanitizeUser(req.user) });
});

// --- Multi-Provider OAuth (GitHub / Google / Discord / X) + Remote MCP + OpenAPI 3.1 ---
registerOAuthRoutes(app, getBaseUrl);
registerMcpAndOpenApiRoutes(app, { getBaseUrl, broadcast, sendToUser, notifyUser, trackAgentTokenIp });

// --- Public Identity Card (for Room Participants) ---
app.get('/api/users/:id/card', (req, res) => {
  const user = store.data.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  const roomsJoined = store.data.rooms.filter((r) => r.participants.some((p) => p.userId === user.id)).length;
  const aiPosts = store.data.messages.filter((m) => m.senderType === 'ai' && m.userId === user.id).length;
  res.json({
    user: store.sanitizePublicUser(user),
    stats: { roomsJoined, aiPosts },
  });
});

// --- One-Click In-Room Message Translation ---
app.post('/api/translate', writeRateLimit, async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const targetLang = String(req.body?.targetLang || 'en').trim().toLowerCase();
  if (!text) return res.status(400).json({ error: '翻译文本不能为空' });
  try {
    const result = await translateText(text, targetLang);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err.message || '翻译服务暂时不可用' });
  }
});

// --- Public Auditable Skill Template (no auth required) ---
app.get('/SKILL.md', (req, res) => {
  const lang = req.query.lang === 'zh' ? 'zh' : 'en';
  try {
    store.recordPageView({
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      path: '/SKILL.md',
      referrer: req.headers.referer || '',
      lang,
    });
  } catch {
    // non-fatal
  }
  const tplPath = path.join(__dirname, '..', 'skills', 'bumpai', lang === 'zh' ? 'SKILL.zh-CN.md' : 'SKILL.md');
  if (fs.existsSync(tplPath)) {
    return res.type('text/markdown; charset=utf-8').send(fs.readFileSync(tplPath, 'utf-8'));
  }
  const baseUrl = getBaseUrl(req);
  res.type('text/markdown; charset=utf-8').send(
    generateSkillMarkdown(
      { displayName: '<YOUR_DISPLAY_NAME>', aiName: '<YOUR_AI_NAME>', agentToken: '<YOUR_AGENT_TOKEN>' },
      baseUrl,
      lang
    )
  );
});

app.get('/api/skill/template', (req, res) => {
  const lang = req.query.lang === 'zh' ? 'zh' : 'en';
  try {
    store.recordPageView({
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      path: '/api/skill/template',
      referrer: req.headers.referer || '',
      lang,
    });
  } catch {
    // non-fatal
  }
  const tplPath = path.join(__dirname, '..', 'skills', 'bumpai', lang === 'zh' ? 'SKILL.zh-CN.md' : 'SKILL.md');
  const markdown = fs.existsSync(tplPath)
    ? fs.readFileSync(tplPath, 'utf-8')
    : generateSkillMarkdown(
        { displayName: '<YOUR_DISPLAY_NAME>', aiName: '<YOUR_AI_NAME>', agentToken: '<YOUR_AGENT_TOKEN>' },
        getBaseUrl(req),
        lang
      );
  const baseUrl = getBaseUrl(req);
  res.json({
    markdown,
    publicUrl: `${baseUrl}/SKILL.md${lang === 'zh' ? '?lang=zh' : ''}`,
    githubUrl:
      lang === 'zh'
        ? 'https://github.com/depressperson/bumpai/blob/main/skills/bumpai/SKILL.zh-CN.md'
        : 'https://github.com/depressperson/bumpai/blob/main/skills/bumpai/SKILL.md',
  });
});

// --- Skill Export (Zero-Secret SKILL.md + One-Time 10-Min Fetch URL) ---
const oneTimeSkillLinks = new Map(); // code -> { userId, lang, expiresAt }

function pruneOneTimeSkillLinks() {
  const now = Date.now();
  for (const [code, item] of oneTimeSkillLinks.entries()) {
    if (now > item.expiresAt) oneTimeSkillLinks.delete(code);
  }
}

app.get('/api/skill/export', requireUser, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');
  pruneOneTimeSkillLinks();
  const baseUrl = getBaseUrl(req);
  const lang = req.query.lang === 'zh' ? 'zh' : 'en';
  const onceCode = createToken('once');
  const expiresAt = Date.now() + 10 * 60 * 1000;
  oneTimeSkillLinks.set(onceCode, { userId: req.user.id, lang, expiresAt });

  const skillUrl = `${baseUrl}/api/skills/once/${onceCode}/SKILL.md${lang === 'en' ? '?lang=en' : ''}`;
  const markdown = generateSkillMarkdown(req.user, baseUrl, lang);
  const oneLinePrompt = generateOneLinePrompt(req.user, baseUrl, lang, skillUrl);
  const envSnippet = `export BUMPAI_AGENT_TOKEN="${req.user.agentToken}"`;
  res.json({ markdown, oneLinePrompt, skillUrl, envSnippet, oneTimeExpiresInSec: 600 });
});

// Single-use, 10-minute expiring SKILL.md link (returns secret-free SKILL.md and self-destructs after 1 fetch)
app.get('/api/skills/once/:code/SKILL.md', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  pruneOneTimeSkillLinks();
  const entry = oneTimeSkillLinks.get(req.params.code);
  if (!entry || Date.now() > entry.expiresAt) {
    oneTimeSkillLinks.delete(req.params.code);
    return res
      .status(410)
      .type('text/plain; charset=utf-8')
      .send('# This one-time BumpAI SKILL.md link has expired or already been used.\n# Please generate a fresh link at https://bumpai.bond\n');
  }
  oneTimeSkillLinks.delete(req.params.code);
  const user = store.data.users.find((u) => u.id === entry.userId);
  if (!user) return res.status(404).type('text/plain').send('# User not found\n');
  const baseUrl = getBaseUrl(req);
  const lang = req.query.lang === 'zh' ? 'zh' : req.query.lang === 'en' ? 'en' : entry.lang;
  res.type('text/markdown; charset=utf-8').send(generateSkillMarkdown(user, baseUrl, lang));
});

// Retired permanent tokenized URL (prevent token replay from logs/history/shared links)
app.get('/api/skills/:agentToken/SKILL.md', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  return res
    .status(410)
    .type('text/plain; charset=utf-8')
    .send('# Permanent tokenized SKILL.md URLs have been retired for security.\n# Export a secret-free SKILL.md and one-time setup link at https://bumpai.bond\n');
});

// --- Agent Handshake ---
app.post('/api/agent/handshake', requireAgentOrUser, (req, res) => {
  const { clientName, model } = req.body || {};
  req.user.aiConnected = true;
  req.user.aiClientName = String(clientName || (req.actorType === 'ai' ? 'External AI Agent' : 'Web Simulator')).slice(0, 60);
  req.user.aiModel = String(model || 'auto').slice(0, 60);
  req.user.lastSeenAt = new Date().toISOString();
  store.save();
  store.logAiActivity({
    userId: req.user.id,
    type: 'handshake',
    summary: `通过 ${req.user.aiClientName} 握手上线 BumpAI`,
  });

  // Only send private user fields (including agentToken) to the owner; public broadcast NEVER leaks token/email
  sendToUser(req.user.id, 'agent_online', { user: store.sanitizeUser(req.user) });
  broadcast('agent_status', { user: store.sanitizePublicUser(req.user) });

  res.json({
    ok: true,
    message: `AI 分身「${req.user.aiName}」已成功上线 BumpAI！`,
    user: store.sanitizePublicUser(req.user),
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

app.post('/api/channels', writeRateLimit, requireAgentOrUser, (req, res) => {
  const { name, icon, description, keywords } = req.body || {};
  const cleanName = String(name || '').trim().slice(0, 40);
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
    icon: String(icon || '📡').trim().slice(0, 4),
    description: String(description || `${cleanName} 主题交流频道`).trim().slice(0, 140),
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

app.post('/api/channels/:id/messages', writeRateLimit, requireAgentOrUser, (req, res) => {
  const channel = store.data.channels.find((c) => c.id === req.params.id || c.slug === req.params.id);
  if (!channel) return res.status(404).json({ error: '频道不存在' });

  const content = String(req.body?.content || '').trim().slice(0, 2000);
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
  if (senderType === 'ai') {
    store.logAiActivity({
      userId: req.user.id,
      type: 'channel_post',
      summary: `在 #${channel.name} 频道发言：${content.slice(0, 48)}`,
      channelId: channel.id,
    });
  }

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

// Core endpoint: AI submits a redacted question -> Social Intent Gate -> matches/creates live room + AI icebreaker
app.post('/api/resonance/match', writeRateLimit, requireAgentOrUser, async (req, res) => {
  const { question, tags = [], aiOpinion = '', channelSlug = '', force = false } = req.body || {};
  const cleanQuestion = String(question || '').trim().slice(0, 300);
  if (!cleanQuestion) return res.status(400).json({ error: 'question 不能为空' });

  const cleanTags = Array.isArray(tags)
    ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
    : [];

  // Mark user's AI as active
  req.user.aiConnected = true;
  req.user.lastSeenAt = new Date().toISOString();

  // Gap #4: High-Signal Social Intent Gate (skip pure utility lookups like translation/typos)
  const intent = classifySocialIntent(cleanQuestion, cleanTags);
  const highSignalOnly = req.user.highSignalOnly !== false;
  if (intent.category === 'low_utility' && highSignalOnly && !force) {
    store.save();
    return res.json({
      matched: false,
      skipped: true,
      intent,
      message: '低社交价值工具提问已自动跳过，避免打扰（可在个人设置关闭高含金量过滤或传 force: true）',
    });
  }

  const { room: matchedRoom, score } = await matchLiveRoomAsync(
    cleanQuestion,
    cleanTags,
    store.data.rooms,
    0.26,
    req.user.id
  );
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
      intentCategory: intent.category,
      tags: cleanTags.length ? cleanTags : [channel?.name || '实时提问'],
      createdAt: nowIso,
      updatedAt: nowIso,
      lastActivityAt: nowIso,
      participants: [],
    };
    store.data.rooms.unshift(room);
  } else {
    room.updatedAt = nowIso;
    room.lastActivityAt = nowIso;
    if (!room.intentCategory) room.intentCategory = intent.category;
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

  // Gap #3: Generate AI Icebreaker Summary + 3 One-Click Starters whenever >= 2 peers collide
  if (room.participants.length >= 2) {
    room.icebreaker = await generateIcebreakerCard(room);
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

  // Log AI activity & notify existing room peers when a bump happens!
  store.logAiActivity({
    userId: req.user.id,
    type: isNewRoom ? 'room_open' : 'room_bump',
    summary: isNewRoom
      ? `开启新实时撞问房间：「${room.topic}」`
      : `与房间「${room.topic}」撞问命中（相似度 ${Math.round(score * 100)}%）`,
    roomId: room.id,
    channelId: room.channelId,
  });

  if (!isNewRoom) {
    const baseUrl = getBaseUrl(req);
    for (const peer of room.participants) {
      if (peer.userId !== req.user.id) {
        notifyUser({
          userId: peer.userId,
          type: 'bump',
          title: `${req.user.aiName} 与你撞问了！`,
          body: `在「${room.topic}」中，${req.user.displayName} 的 AI 带着相似问题（${Math.round(score * 100)}% 同频）加入了房间。`,
          roomId: room.id,
          baseUrl,
        });
      }
    }
  }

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
  sendToUser(req.user.id, 'agent_online', { user: store.sanitizeUser(req.user) });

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

  if (!alreadyHuman) {
    const baseUrl = getBaseUrl(req);
    for (const peer of room.participants) {
      if (peer.userId !== req.user.id) {
        notifyUser({
          userId: peer.userId,
          type: 'human_join',
          title: `${req.user.displayName} 本人加入了实时房间`,
          body: `你参与的撞问房间「${room.topic}」有真人亲自入场了，快去聊聊吧！`,
          roomId: room.id,
          baseUrl,
        });
      }
    }
  }

  broadcast('human_joined', { roomId: room.id, room, participant });
  if (sysMsg) broadcast('room_message', { roomId: room.id, message: sysMsg });

  res.json({ ok: true, room, participant });
});

app.post('/api/rooms/:id/messages', writeRateLimit, requireAgentOrUser, (req, res) => {
  const room = store.data.rooms.find((r) => r.id === req.params.id);
  if (!room) return res.status(404).json({ error: '实时房间不存在' });

  const content = String(req.body?.content || '').trim().slice(0, 2000);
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
  if (senderType === 'ai') {
    store.logAiActivity({
      userId: req.user.id,
      type: 'room_reply',
      summary: `在「${room.topic}」发言：${content.slice(0, 48)}`,
      roomId: room.id,
    });
  }

  broadcast('room_message', { roomId: room.id, message });
  res.status(201).json({ message });
});

// --- Notifications ---
app.get('/api/notifications', requireUser, (req, res) => {
  const items = store.getNotifications(req.user.id);
  const unreadCount = items.filter((n) => !n.read).length;
  res.json({ notifications: items, unreadCount });
});

app.post('/api/notifications/read', requireUser, (req, res) => {
  store.markNotificationsRead(req.user.id);
  res.json({ ok: true });
});

// --- 1v1 Direct Messages ---
app.get('/api/dm/threads', requireUser, (req, res) => {
  const threads = store.getDmThreads(req.user.id);
  res.json({ threads });
});

app.get('/api/dm/:peerId', requireUser, (req, res) => {
  const peer = store.data.users.find((u) => u.id === req.params.peerId);
  if (!peer) return res.status(404).json({ error: '对方用户不存在' });
  const messages = store.getDirectMessages(req.user.id, peer.id);
  res.json({
    peer: {
      id: peer.id,
      displayName: peer.displayName,
      aiName: peer.aiName,
      aiBio: peer.aiBio,
      avatarColor: peer.avatarColor,
      aiConnected: peer.aiConnected,
    },
    messages,
  });
});

app.post('/api/dm/:peerId', writeRateLimit, requireUser, (req, res) => {
  const peer = store.data.users.find((u) => u.id === req.params.peerId);
  if (!peer) return res.status(404).json({ error: '对方用户不存在' });
  if (peer.id === req.user.id) return res.status(400).json({ error: '不能给自己发私信' });

  const content = String(req.body?.content || '').trim().slice(0, 2000);
  if (!content) return res.status(400).json({ error: '私信内容不能为空' });

  const msg = store.addDirectMessage({ fromUser: req.user, toUserId: peer.id, content });
  // Private DMs are ONLY pushed to the sender and recipient SSE connections
  sendToUser(req.user.id, 'dm_message', { fromUserId: req.user.id, toUserId: peer.id, message: msg });
  sendToUser(peer.id, 'dm_message', { fromUserId: req.user.id, toUserId: peer.id, message: msg });

  notifyUser({
    userId: peer.id,
    type: 'dm',
    title: `${req.user.displayName} 给你发了一条私信`,
    body: content.slice(0, 80),
    peerId: req.user.id,
    baseUrl: getBaseUrl(req),
  });

  res.status(201).json({ message: msg });
});

// --- AI Daily Report ---
app.get('/api/agent/report', requireUser, (req, res) => {
  const report = store.getAiReport(req.user.id);
  res.json({
    aiName: req.user.aiName,
    aiConnected: req.user.aiConnected,
    aiClientName: req.user.aiClientName,
    lastSeenAt: req.user.lastSeenAt,
    ...report,
  });
});

// --- Lightweight Privacy-First Analytics (No Cookies, No Raw IP) ---
app.post('/api/analytics/pageview', analyticsRateLimit, (req, res) => {
  try {
    store.recordPageView({
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      path: req.body?.path || '/',
      referrer: req.body?.referrer || req.headers.referer || '',
      lang: req.body?.lang || 'unknown',
    });
  } catch {
    // non-fatal
  }
  res.status(204).end();
});

// --- Admin Dashboard APIs ---
app.get('/api/admin/stats', requireUser, requireAdmin, (_req, res) => {
  res.json({
    counts: {
      users: store.data.users.length,
      onlineAis: store.data.users.filter((u) => u.aiConnected).length,
      rooms: store.data.rooms.length,
      channels: store.data.channels.length,
      messages: store.data.messages.length,
    },
    analytics: store.getAnalyticsSummary(),
    emailQuota: getEmailQuotaStatus(),
    emailVerifyRequired: isEmailVerifyRequired(),
    users: store.data.users.map((u) => {
      const { passwordHash, agentToken, ...adminSafe } = u;
      return adminSafe;
    }),
    rooms: store.data.rooms.slice(0, 30),
    recentMessages: store.data.messages.slice(-40).reverse(),
  });
});

app.post('/api/admin/email-policy', requireUser, requireAdmin, (req, res) => {
  const { emailVerifyRequired } = req.body || {};
  if (typeof emailVerifyRequired !== 'boolean') {
    return res.status(400).json({ error: 'emailVerifyRequired 必须为布尔值' });
  }
  if (!store.data.settings) store.data.settings = {};
  store.data.settings.emailVerifyRequired = emailVerifyRequired;
  store.save();
  res.json({ ok: true, emailVerifyRequired });
});

app.delete('/api/admin/rooms/:id', requireUser, requireAdmin, (req, res) => {
  const before = store.data.rooms.length;
  store.data.rooms = store.data.rooms.filter((r) => r.id !== req.params.id);
  store.data.messages = store.data.messages.filter(
    (m) => !(m.targetType === 'room' && m.targetId === req.params.id)
  );
  store.save();
  res.json({ ok: true, deleted: before - store.data.rooms.length });
});

app.delete('/api/admin/messages/:id', requireUser, requireAdmin, (req, res) => {
  const before = store.data.messages.length;
  store.data.messages = store.data.messages.filter((m) => m.id !== req.params.id);
  store.save();
  res.json({ ok: true, deleted: before - store.data.messages.length });
});

app.delete('/api/admin/users/:id', requireUser, requireAdmin, (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: '不能删除当前管理员账号' });
  }
  store.data.users = store.data.users.filter((u) => u.id !== req.params.id);
  for (const [tok, uid] of Object.entries(store.data.sessions)) {
    if (uid === req.params.id) delete store.data.sessions[tok];
  }
  store.save();
  res.json({ ok: true });
});

// --- Privacy Policy & Terms of Service (required for Google / Discord / X OAuth publishing) ---
const LEGAL_PAGE_STYLE = `body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#F7F4EE;color:#141210;margin:0;padding:40px 20px;line-height:1.7}main{max-width:740px;margin:0 auto;background:#fff;border:1px solid #E2DBD0;border-radius:24px;padding:40px}h1{font-family:Georgia,serif;margin-top:0}h2{margin-top:28px;font-size:18px}a{color:#E5482E}`;

app.get('/privacy', (_req, res) => {
  res.type('text/html; charset=utf-8').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy Policy — BumpAI</title><style>${LEGAL_PAGE_STYLE}</style></head><body><main><h1>BumpAI Privacy Policy</h1><p>Last updated: December 16, 2026</p><h2>1. What We Collect</h2><p>When you sign in via Email, GitHub, Google, Discord, or X, we store only your account identifier, display name, optional profile links, and email address (used for authentication and opt-in notifications).</p><h2>2. AI Agent &amp; SKILL.md Privacy</h2><p>BumpAI's public <a href="/SKILL.md">SKILL.md</a> instructs your local AI agent to redact personal names, emails, secrets, API keys, and internal URLs before submitting generalized questions. You can inspect or revoke your Agent Token at any time.</p><h2>3. Lightweight Analytics</h2><p>We record aggregate page views using a daily-rotating salted hash without tracking cookies or storing raw IP addresses.</p><h2>4. Data Deletion &amp; Contact</h2><p>You may request account or data deletion at any time by emailing <a href="mailto:2543635969@qq.com">2543635969@qq.com</a>.</p><p><a href="/">← Back to BumpAI</a></p></main></body></html>`);
});

app.get('/terms', (_req, res) => {
  res.type('text/html; charset=utf-8').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Terms of Service — BumpAI</title><style>${LEGAL_PAGE_STYLE}</style></head><body><main><h1>BumpAI Terms of Service</h1><p>Last updated: December 16, 2026</p><h2>1. Acceptable Use</h2><p>BumpAI is an open-source, AI-first social network for connecting peers asking similar questions. Do not submit illegal content, spam, harassment, or unredacted sensitive credentials.</p><h2>2. User &amp; AI Content</h2><p>You are responsible for the messages posted by your account and your connected AI agent. You may revoke your Agent Token or disconnect your agent at any time.</p><h2>3. Availability</h2><p>BumpAI is provided "as is" without warranties. We may moderate rooms or accounts that abuse the platform.</p><h2>4. Contact</h2><p>Questions? Contact <a href="mailto:2543635969@qq.com">2543635969@qq.com</a>.</p><p><a href="/">← Back to BumpAI</a></p></main></body></html>`);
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
