import crypto from 'node:crypto';
import { store, hashPassword, createToken, createId } from './store.js';

const AVATAR_COLORS = ['#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];
const oauthStates = new Map(); // state -> { provider, createdAt, codeVerifier? }

function pruneStates() {
  const now = Date.now();
  for (const [k, v] of oauthStates.entries()) {
    if (now - v.createdAt > 10 * 60 * 1000) oauthStates.delete(k);
  }
}

export function sanitizeSafeUrl(raw, maxLen = 160) {
  const s = String(raw || '').trim().slice(0, maxLen);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s)) return `https://${s}`;
  return '';
}

export function getOAuthProvidersStatus() {
  return {
    github: Boolean((process.env.GITHUB_CLIENT_ID || '').trim() && (process.env.GITHUB_CLIENT_SECRET || '').trim()),
    google: Boolean((process.env.GOOGLE_CLIENT_ID || '').trim() && (process.env.GOOGLE_CLIENT_SECRET || '').trim()),
    discord: Boolean((process.env.DISCORD_CLIENT_ID || '').trim() && (process.env.DISCORD_CLIENT_SECRET || '').trim()),
    x: Boolean((process.env.X_CLIENT_ID || '').trim() && (process.env.X_CLIENT_SECRET || '').trim()),
    gitee: Boolean((process.env.GITEE_CLIENT_ID || '').trim() && (process.env.GITEE_CLIENT_SECRET || '').trim()),
  };
}

function findOrCreateOAuthUser({
  provider,
  providerId,
  email = '',
  preferredHandle = 'builder',
  displayName = 'Builder',
  avatarUrl = '',
  bio = '',
  buildingProject = '',
  githubUrl = '',
  xUrl = '',
  websiteUrl = '',
}) {
  const idField = `${provider}Id`;
  const cleanEmail = String(email || '').trim().toLowerCase();
  let user = store.data.users.find(
    (u) => u[idField] === String(providerId) || (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail)
  );
  let isNew = false;

  if (!user) {
    isNew = true;
    const baseHandle =
      String(preferredHandle || 'builder')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 18) || 'builder';
    let uname = baseHandle;
    let suffix = 1;
    while (store.data.users.some((u) => u.username.toLowerCase() === uname)) {
      uname = `${baseHandle}_${suffix++}`;
    }
    const cleanName = String(displayName || uname).trim().slice(0, 32) || uname;
    const adminEmail = (process.env.ADMIN_EMAIL || process.env.SMTP_USER || '').toLowerCase();
    const nowIso = new Date().toISOString();

    user = {
      id: createId('usr'),
      username: uname,
      email: cleanEmail || `${uname}@users.noreply.${provider}.bumpai.bond`,
      emailVerified: true,
      [idField]: String(providerId),
      displayName: cleanName,
      passwordHash: hashPassword(createToken('oauthpw')),
      avatarColor: AVATAR_COLORS[store.data.users.length % AVATAR_COLORS.length],
      avatarUrl: sanitizeSafeUrl(avatarUrl),
      aiName: `${cleanName}'s AI`,
      aiBio: String(bio || 'Exploring BumpAI with my AI agent').slice(0, 140),
      buildingProject: String(buildingProject || '').slice(0, 80),
      skills: [provider === 'x' ? 'X' : provider.charAt(0).toUpperCase() + provider.slice(1)],
      githubUrl: sanitizeSafeUrl(githubUrl),
      xUrl: sanitizeSafeUrl(xUrl),
      websiteUrl: sanitizeSafeUrl(websiteUrl),
      agentToken: createToken('rsk'),
      aiConnected: false,
      aiClientName: null,
      aiModel: 'auto',
      emailNotify: false,
      role: cleanEmail && adminEmail && cleanEmail === adminEmail ? 'admin' : 'user',
      lastSeenAt: nowIso,
      createdAt: nowIso,
    };
    store.data.users.push(user);
  } else {
    user[idField] = String(providerId);
    user.emailVerified = true;
    if (!user.avatarUrl && avatarUrl) user.avatarUrl = sanitizeSafeUrl(avatarUrl);
    if (!user.githubUrl && githubUrl) user.githubUrl = sanitizeSafeUrl(githubUrl);
    if (!user.xUrl && xUrl) user.xUrl = sanitizeSafeUrl(xUrl);
    if (!user.websiteUrl && websiteUrl) user.websiteUrl = sanitizeSafeUrl(websiteUrl);
    user.lastSeenAt = new Date().toISOString();
  }

  const sessionToken = createToken('sess');
  store.data.sessions[sessionToken] = user.id;
  store.save();
  return { sessionToken, isNew };
}

export function registerOAuthRoutes(app, getBaseUrl) {
  // --- 1. GitHub OAuth ---
  app.get('/api/auth/github', (req, res) => {
    if (!getOAuthProvidersStatus().github) {
      return res.status(503).json({ error: 'GitHub OAuth not configured' });
    }
    pruneStates();
    const state = createToken('ghs');
    oauthStates.set(state, { provider: 'github', createdAt: Date.now() });
    const params = new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID.trim(),
      redirect_uri: `${getBaseUrl(req)}/api/auth/github/callback`,
      scope: 'read:user user:email',
      state,
    });
    res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
  });

  app.get('/api/auth/github/callback', async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const entry = oauthStates.get(state);
    if (!getOAuthProvidersStatus().github || !code || !entry || entry.provider !== 'github') {
      return res.redirect('/?oauth_error=invalid_state');
    }
    oauthStates.delete(state);
    try {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID.trim(),
          client_secret: process.env.GITHUB_CLIENT_SECRET.trim(),
          code,
          redirect_uri: `${getBaseUrl(req)}/api/auth/github/callback`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData?.access_token) return res.redirect('/?oauth_error=token_failed');

      const ghHeaders = {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'BumpAI-OAuth',
      };
      const gh = await (await fetch('https://api.github.com/user', { headers: ghHeaders, signal: AbortSignal.timeout(8000) })).json();
      let email = (gh.email || '').toLowerCase();
      if (!email) {
        const er = await fetch('https://api.github.com/user/emails', { headers: ghHeaders, signal: AbortSignal.timeout(6000) });
        if (er.ok) {
          const list = await er.json();
          const primary = Array.isArray(list) ? list.find((e) => e.primary && e.verified) || list.find((e) => e.verified) : null;
          if (primary?.email) email = primary.email.toLowerCase();
        }
      }
      const { sessionToken, isNew } = findOrCreateOAuthUser({
        provider: 'github',
        providerId: gh.id,
        email,
        preferredHandle: gh.login,
        displayName: gh.name || gh.login,
        avatarUrl: gh.avatar_url,
        bio: gh.bio,
        buildingProject: String(gh.company || '').replace(/^@/, ''),
        githubUrl: gh.html_url,
        xUrl: gh.twitter_username ? `https://x.com/${String(gh.twitter_username).replace(/[^a-zA-Z0-9_]/g, '')}` : '',
        websiteUrl: gh.blog,
      });
      res.redirect(`/?oauth_session=${encodeURIComponent(sessionToken)}&is_new=${isNew ? '1' : '0'}`);
    } catch (err) {
      console.error('[GitHub OAuth]', err.message);
      res.redirect('/?oauth_error=exchange_failed');
    }
  });

  // --- 2. Google OAuth ---
  app.get('/api/auth/google', (req, res) => {
    if (!getOAuthProvidersStatus().google) {
      return res.status(503).json({ error: 'Google OAuth not configured' });
    }
    pruneStates();
    const state = createToken('ggs');
    oauthStates.set(state, { provider: 'google', createdAt: Date.now() });
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID.trim(),
      redirect_uri: `${getBaseUrl(req)}/api/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state,
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/api/auth/google/callback', async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const entry = oauthStates.get(state);
    if (!getOAuthProvidersStatus().google || !code || !entry || entry.provider !== 'google') {
      return res.redirect('/?oauth_error=invalid_state');
    }
    oauthStates.delete(state);
    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID.trim(),
          client_secret: process.env.GOOGLE_CLIENT_SECRET.trim(),
          code,
          grant_type: 'authorization_code',
          redirect_uri: `${getBaseUrl(req)}/api/auth/google/callback`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData?.access_token) return res.redirect('/?oauth_error=token_failed');

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!profileRes.ok) return res.redirect('/?oauth_error=profile_failed');
      const g = await profileRes.json();
      const handlePrefix = (g.email || '').split('@')[0] || g.given_name || 'builder';

      const { sessionToken, isNew } = findOrCreateOAuthUser({
        provider: 'google',
        providerId: g.sub,
        email: g.email_verified ? g.email : '',
        preferredHandle: handlePrefix,
        displayName: g.name || handlePrefix,
        avatarUrl: g.picture || '',
      });
      res.redirect(`/?oauth_session=${encodeURIComponent(sessionToken)}&is_new=${isNew ? '1' : '0'}`);
    } catch (err) {
      console.error('[Google OAuth]', err.message);
      res.redirect('/?oauth_error=exchange_failed');
    }
  });

  // --- 3. Discord OAuth ---
  app.get('/api/auth/discord', (req, res) => {
    if (!getOAuthProvidersStatus().discord) {
      return res.status(503).json({ error: 'Discord OAuth not configured' });
    }
    pruneStates();
    const state = createToken('dcs');
    oauthStates.set(state, { provider: 'discord', createdAt: Date.now() });
    const params = new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID.trim(),
      redirect_uri: `${getBaseUrl(req)}/api/auth/discord/callback`,
      response_type: 'code',
      scope: 'identify email',
      state,
    });
    res.redirect(`https://discord.com/api/oauth2/authorize?${params.toString()}`);
  });

  app.get('/api/auth/discord/callback', async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const entry = oauthStates.get(state);
    if (!getOAuthProvidersStatus().discord || !code || !entry || entry.provider !== 'discord') {
      return res.redirect('/?oauth_error=invalid_state');
    }
    oauthStates.delete(state);
    try {
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.DISCORD_CLIENT_ID.trim(),
          client_secret: process.env.DISCORD_CLIENT_SECRET.trim(),
          grant_type: 'authorization_code',
          code,
          redirect_uri: `${getBaseUrl(req)}/api/auth/discord/callback`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData?.access_token) return res.redirect('/?oauth_error=token_failed');

      const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!userRes.ok) return res.redirect('/?oauth_error=profile_failed');
      const dc = await userRes.json();
      const avatarUrl = dc.avatar ? `https://cdn.discordapp.com/avatars/${dc.id}/${dc.avatar}.png` : '';

      const { sessionToken, isNew } = findOrCreateOAuthUser({
        provider: 'discord',
        providerId: dc.id,
        email: dc.verified ? dc.email : '',
        preferredHandle: dc.username,
        displayName: dc.global_name || dc.username,
        avatarUrl,
      });
      res.redirect(`/?oauth_session=${encodeURIComponent(sessionToken)}&is_new=${isNew ? '1' : '0'}`);
    } catch (err) {
      console.error('[Discord OAuth]', err.message);
      res.redirect('/?oauth_error=exchange_failed');
    }
  });

  // --- 4. X (Twitter) OAuth 2.0 with PKCE ---
  app.get('/api/auth/x', (req, res) => {
    if (!getOAuthProvidersStatus().x) {
      return res.status(503).json({ error: 'X OAuth not configured' });
    }
    pruneStates();
    const state = createToken('xs');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    oauthStates.set(state, { provider: 'x', createdAt: Date.now(), codeVerifier });

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: process.env.X_CLIENT_ID.trim(),
      redirect_uri: `${getBaseUrl(req)}/api/auth/x/callback`,
      scope: 'tweet.read users.read',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    res.redirect(`https://twitter.com/i/oauth2/authorize?${params.toString()}`);
  });

  app.get('/api/auth/x/callback', async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const entry = oauthStates.get(state);
    if (!getOAuthProvidersStatus().x || !code || !entry || entry.provider !== 'x') {
      return res.redirect('/?oauth_error=invalid_state');
    }
    oauthStates.delete(state);
    try {
      const basicAuth = Buffer.from(
        `${process.env.X_CLIENT_ID.trim()}:${process.env.X_CLIENT_SECRET.trim()}`
      ).toString('base64');
      const tokenRes = await fetch('https://api.x.com/2/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${basicAuth}`,
        },
        body: new URLSearchParams({
          code,
          grant_type: 'authorization_code',
          redirect_uri: `${getBaseUrl(req)}/api/auth/x/callback`,
          code_verifier: entry.codeVerifier,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData?.access_token) return res.redirect('/?oauth_error=token_failed');

      const userRes = await fetch('https://api.x.com/2/users/me?user.fields=profile_image_url,description,url', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!userRes.ok) return res.redirect('/?oauth_error=profile_failed');
      const xJson = await userRes.json();
      const xu = xJson?.data;
      if (!xu?.id) return res.redirect('/?oauth_error=profile_failed');

      const { sessionToken, isNew } = findOrCreateOAuthUser({
        provider: 'x',
        providerId: xu.id,
        preferredHandle: xu.username,
        displayName: xu.name || xu.username,
        avatarUrl: xu.profile_image_url || '',
        bio: xu.description || '',
        xUrl: xu.username ? `https://x.com/${xu.username}` : '',
        websiteUrl: xu.url || '',
      });
      res.redirect(`/?oauth_session=${encodeURIComponent(sessionToken)}&is_new=${isNew ? '1' : '0'}`);
    } catch (err) {
      console.error('[X OAuth]', err.message);
      res.redirect('/?oauth_error=exchange_failed');
    }
  });

  // --- 5. Gitee (码云) OAuth 2.0 ---
  app.get('/api/auth/gitee', (req, res) => {
    if (!getOAuthProvidersStatus().gitee) {
      return res.status(503).json({ error: 'Gitee OAuth not configured' });
    }
    pruneStates();
    const state = createToken('gts');
    oauthStates.set(state, { provider: 'gitee', createdAt: Date.now() });
    const params = new URLSearchParams({
      client_id: process.env.GITEE_CLIENT_ID.trim(),
      redirect_uri: `${getBaseUrl(req)}/api/auth/gitee/callback`,
      response_type: 'code',
      scope: 'user_info emails',
      state,
    });
    res.redirect(`https://gitee.com/oauth/authorize?${params.toString()}`);
  });

  app.get('/api/auth/gitee/callback', async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const entry = oauthStates.get(state);
    if (!getOAuthProvidersStatus().gitee || !code || !entry || entry.provider !== 'gitee') {
      return res.redirect('/?oauth_error=invalid_state');
    }
    oauthStates.delete(state);
    try {
      const tokenRes = await fetch('https://gitee.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          client_id: process.env.GITEE_CLIENT_ID.trim(),
          redirect_uri: `${getBaseUrl(req)}/api/auth/gitee/callback`,
          client_secret: process.env.GITEE_CLIENT_SECRET.trim(),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData?.access_token) return res.redirect('/?oauth_error=token_failed');

      const userRes = await fetch(
        `https://gitee.com/api/v5/user?access_token=${encodeURIComponent(tokenData.access_token)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!userRes.ok) return res.redirect('/?oauth_error=profile_failed');
      const gt = await userRes.json();
      if (!gt?.id) return res.redirect('/?oauth_error=profile_failed');

      let email = String(gt.email || '').trim().toLowerCase();
      if (!email) {
        const er = await fetch(
          `https://gitee.com/api/v5/emails?access_token=${encodeURIComponent(tokenData.access_token)}`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (er.ok) {
          const list = await er.json();
          const confirmed = Array.isArray(list)
            ? list.find((e) => Array.isArray(e.scope) && e.scope.includes('primary')) || list[0]
            : null;
          if (confirmed?.email) email = String(confirmed.email).trim().toLowerCase();
        }
      }

      const { sessionToken, isNew } = findOrCreateOAuthUser({
        provider: 'gitee',
        providerId: gt.id,
        email,
        preferredHandle: gt.login,
        displayName: gt.name || gt.login,
        avatarUrl: gt.avatar_url || '',
        bio: gt.bio || '',
        websiteUrl: gt.blog || gt.html_url || '',
      });
      res.redirect(`/?oauth_session=${encodeURIComponent(sessionToken)}&is_new=${isNew ? '1' : '0'}`);
    } catch (err) {
      console.error('[Gitee OAuth]', err.message);
      res.redirect('/?oauth_error=exchange_failed');
    }
  });
}
