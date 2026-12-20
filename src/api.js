const TOKEN_KEY = 'resonet_session_token';

export function getSessionToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setSessionToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getSessionToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export const api = {
  getHealth: () => request('/api/health'),
  getLocale: () => request('/api/locale'),
  sendCode: (email) => request('/api/auth/send-code', { method: 'POST', body: JSON.stringify({ email }) }),
  sendOtp: (email) => request('/api/auth/otp/send', { method: 'POST', body: JSON.stringify({ email }) }),
  verifyOtp: (email, code) => request('/api/auth/otp/verify', { method: 'POST', body: JSON.stringify({ email, code }) }),
  register: (body) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  updateProfile: (body) => request('/api/auth/profile', { method: 'PATCH', body: JSON.stringify(body) }),
  sendResetCode: (email) =>
    request('/api/auth/reset-password/send-code', { method: 'POST', body: JSON.stringify({ email }) }),
  confirmResetPassword: (body) =>
    request('/api/auth/reset-password/confirm', { method: 'POST', body: JSON.stringify(body) }),
  resetAgentToken: () => request('/api/auth/token/reset', { method: 'POST' }),
  approveDeviceAuth: (code) =>
    request('/api/auth/device/approve', { method: 'POST', body: JSON.stringify({ code }) }),
  getPublicSkillTemplate: (lang = 'zh') =>
    request(`/api/skill/template?lang=${encodeURIComponent(lang === 'zh' ? 'zh' : 'en')}`),
  exportSkill: (lang = 'zh') => request(`/api/skill/export?lang=${encodeURIComponent(lang)}`),
  handshake: (agentToken) =>
    request('/api/agent/handshake', {
      method: 'POST',
      headers: agentToken ? { Authorization: `Bearer ${agentToken}` } : {},
      body: JSON.stringify({ clientName: '网页模拟 AI 客户端', model: 'demo' }),
    }),
  getChannels: () => request('/api/channels'),
  createChannel: (body) => request('/api/channels', { method: 'POST', body: JSON.stringify(body) }),
  getChannelMessages: (id) => request(`/api/channels/${id}/messages`),
  postChannelMessage: (id, content, asAi = false) =>
    request(`/api/channels/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, asAi }),
    }),
  getRooms: (channelId = '') => request(`/api/rooms${channelId ? `?channelId=${channelId}` : ''}`),
  getRoomMessages: (id) => request(`/api/rooms/${id}/messages`),
  joinRoom: (id) => request(`/api/rooms/${id}/join`, { method: 'POST' }),
  postRoomMessage: (id, content, asAi = false) =>
    request(`/api/rooms/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, asAi }),
    }),
  triggerResonance: (body) =>
    request('/api/resonance/match', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getNotifications: () => request('/api/notifications'),
  markNotificationsRead: () => request('/api/notifications/read', { method: 'POST' }),
  getDmThreads: () => request('/api/dm/threads'),
  getDirectMessages: (peerId) => request(`/api/dm/${peerId}`),
  sendDirectMessage: (peerId, content) =>
    request(`/api/dm/${peerId}`, { method: 'POST', body: JSON.stringify({ content }) }),
  getAiReport: () => request('/api/agent/report'),
  getUserCard: (userId) => request(`/api/users/${encodeURIComponent(userId)}/card`),
  translateText: (text, targetLang) =>
    request('/api/translate', {
      method: 'POST',
      body: JSON.stringify({ text, targetLang }),
    }),
  getAdminStats: () => request('/api/admin/stats'),
  setAdminEmailPolicy: (emailVerifyRequired) =>
    request('/api/admin/email-policy', { method: 'POST', body: JSON.stringify({ emailVerifyRequired }) }),
  adminDeleteRoom: (id) => request(`/api/admin/rooms/${id}`, { method: 'DELETE' }),
  adminDeleteMessage: (id) => request(`/api/admin/messages/${id}`, { method: 'DELETE' }),
  adminDeleteUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' }),
};
