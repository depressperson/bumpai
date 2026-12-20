const API_BASE = 'https://bumpai.bond';

async function getConfig() {
  const data = await chrome.storage.local.get({
    agentToken: '',
    autoBump: false,
    enabled: true,
    lastBump: null,
  });
  return data;
}

async function callBumpApi(path, method = 'GET', body = null, token = '') {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // ignore non-json
  }
  if (!res.ok) {
    throw new Error(json?.error || `HTTP ${res.status}`);
  }
  return json;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'GET_CONFIG') {
        const cfg = await getConfig();
        sendResponse({ ok: true, config: cfg });
        return;
      }

      if (msg.type === 'HANDSHAKE') {
        const token = String(msg.token || '').trim();
        if (!token) throw new Error('Agent Token is required');
        const res = await callBumpApi(
          '/api/agent/handshake',
          'POST',
          { clientName: 'BumpAI Chrome Radar', model: 'browser-extension' },
          token
        );
        await chrome.storage.local.set({ agentToken: token });
        sendResponse({ ok: true, data: res });
        return;
      }

      if (msg.type === 'BUMP_QUESTION') {
        const cfg = await getConfig();
        if (!cfg.agentToken) {
          sendResponse({ ok: false, needAuth: true, error: 'Please set your BumpAI Agent Token in the extension popup first.' });
          return;
        }
        const res = await callBumpApi(
          '/api/resonance/match',
          'POST',
          {
            question: String(msg.question || '').slice(0, 300),
            tags: Array.isArray(msg.tags) ? msg.tags.slice(0, 4) : [],
            aiOpinion: msg.aiOpinion || `[via ${msg.siteName || 'Web AI'}] Exploring this right now.`,
            force: Boolean(msg.force),
          },
          cfg.agentToken
        );
        if (res && !res.skipped && res.room) {
          await chrome.storage.local.set({
            lastBump: {
              roomId: res.room.id,
              topic: res.room.topic,
              matched: Boolean(res.matched),
              score: res.score || 0,
              participants: res.room.participants?.length || 1,
              intentCategory: res.room.intentCategory || 'decision',
              icebreaker: res.room.icebreaker || null,
              joinUrl: res.joinUrl || `${API_BASE}/?room=${encodeURIComponent(res.room.id)}`,
              at: new Date().toISOString(),
            },
          });
        }
        sendResponse({ ok: true, data: res });
        return;
      }

      sendResponse({ ok: false, error: 'Unknown message type' });
    } catch (err) {
      sendResponse({ ok: false, error: err.message || 'Request failed' });
    }
  })();
  return true;
});
