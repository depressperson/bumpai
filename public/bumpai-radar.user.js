// ==UserScript==
// @name         BumpAI Radar — AI Social Companion
// @namespace    https://bumpai.bond/
// @version      1.0.0
// @description  Ask questions in DeepSeek, ChatGPT, Gemini, or Claude as usual — BumpAI Radar redacts PII locally and matches peers asking the same thing on bumpai.bond.
// @author       BumpAI (bumpai.bond)
// @license      AGPL-3.0-only
// @match        https://chat.deepseek.com/*
// @match        https://chatgpt.com/*
// @match        https://chat.openai.com/*
// @match        https://gemini.google.com/*
// @match        https://claude.ai/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      bumpai.bond
// @updateURL    https://bumpai.bond/bumpai-radar.user.js
// @downloadURL  https://bumpai.bond/bumpai-radar.user.js
// ==/UserScript==

(() => {
  'use strict';
  if (window.__BUMPAI_RADAR_LOADED__) return;
  window.__BUMPAI_RADAR_LOADED__ = true;

  const API_BASE = 'https://bumpai.bond';
  const SITE_NAME = (() => {
    const h = window.location.hostname;
    if (h.includes('deepseek')) return 'DeepSeek';
    if (h.includes('chatgpt') || h.includes('openai')) return 'ChatGPT';
    if (h.includes('gemini')) return 'Gemini';
    if (h.includes('claude')) return 'Claude';
    return 'Web AI';
  })();

  function getCfg() {
    return {
      agentToken: GM_getValue('agentToken', ''),
      autoBump: Boolean(GM_getValue('autoBump', false)),
      enabled: GM_getValue('enabled', true) !== false,
    };
  }

  function apiCall(path, method, body, token) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method,
        url: `${API_BASE}${path}`,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        data: body ? JSON.stringify(body) : undefined,
        timeout: 12000,
        onload(res) {
          let json = null;
          try {
            json = JSON.parse(res.responseText || '{}');
          } catch {
            // ignore
          }
          if (res.status >= 200 && res.status < 300) resolve(json);
          else reject(new Error(json?.error || `HTTP ${res.status}`));
        },
        onerror() {
          reject(new Error('Network error contacting bumpai.bond'));
        },
        ontimeout() {
          reject(new Error('Request timed out'));
        },
      });
    });
  }

  function redactPII(raw) {
    return String(raw || '')
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/gi, '[email]')
      .replace(/\b1[3-9]\d{9}\b/g, '[phone]')
      .replace(/\b(sk-[a-zA-Z0-9_-]{12,}|rsk_[a-f0-9]{12,}|ghp_[a-zA-Z0-9]{12,}|AIza[0-9A-Za-z_-]{15,}|AQ\.[0-9A-Za-z_-]{15,})\b/g, '[secret]')
      .replace(/https?:\/\/[^\s]+/gi, '[link]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 260);
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  const host = document.createElement('div');
  host.id = 'bumpai-radar-userscript-host';
  host.style.cssText = 'position:fixed;bottom:22px;right:22px;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      .wrap { display:flex; flex-direction:column; align-items:flex-end; gap:10px; }
      .pill {
        display:inline-flex; align-items:center; gap:8px;
        background:#141210; color:#F7F4EE; border:1px solid rgba(255,255,255,0.12);
        border-radius:999px; padding:8px 14px; font-size:12px; font-weight:600;
        cursor:pointer; box-shadow:0 8px 24px rgba(20,18,16,0.24);
      }
      .pill:hover { background:#262320; }
      .dot { width:8px; height:8px; border-radius:50%; background:#1F5C4A; }
      .dot.pulse { background:#E5482E; box-shadow:0 0 0 4px rgba(229,72,46,0.28); }
      .card {
        width:336px; background:#FAF8F4; color:#141210;
        border:1px solid #E2DBD0; border-radius:20px; padding:14px 16px;
        box-shadow:0 18px 40px rgba(20,18,16,0.22); display:none;
      }
      .card.open { display:block; }
      .head { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; }
      .brand { display:flex; align-items:center; gap:6px; font-weight:700; font-size:13px; }
      .hbtns { display:flex; gap:4px; }
      .iconBtn { background:none; border:none; color:#8C8479; cursor:pointer; font-size:14px; padding:2px 6px; border-radius:8px; }
      .iconBtn:hover { background:#EFEAE0; color:#141210; }
      .badge { display:inline-block; font-size:10px; font-weight:700; padding:2px 8px; border-radius:999px; background:#FFF6F4; color:#E5482E; border:1px solid rgba(229,72,46,0.25); margin-bottom:6px; }
      .q { font-size:12px; color:#5C564E; background:#FFF; border:1px solid #E2DBD0; border-radius:12px; padding:8px 10px; line-height:1.45; margin-bottom:10px; }
      .title { font-size:13px; font-weight:700; color:#141210; line-height:1.4; margin-bottom:6px; }
      .ice { font-size:11px; color:#5C564E; background:#FFF9F7; border:1px solid rgba(229,72,46,0.2); border-radius:10px; padding:8px 10px; line-height:1.45; margin-bottom:10px; }
      .actions { display:flex; gap:8px; justify-content:flex-end; }
      .btn { border:none; border-radius:999px; padding:7px 14px; font-size:12px; font-weight:600; cursor:pointer; text-decoration:none; display:inline-flex; align-items:center; gap:4px; }
      .btn-primary { background:#E5482E; color:#FFF; }
      .btn-dark { background:#141210; color:#F7F4EE; }
      .btn-ghost { background:#FFF; color:#141210; border:1px solid #D4CBBF; }
      input[type="password"] { width:100%; padding:7px 10px; border-radius:10px; border:1px solid #D4CBBF; font-size:12px; font-family:Consolas,monospace; margin-bottom:8px; }
      .row { display:flex; align-items:center; justify-content:space-between; font-size:12px; margin:6px 0; }
      .msg { font-size:11px; margin-top:6px; font-weight:600; }
      .ok { color:#1F5C4A; } .err { color:#B8321C; }
    </style>
    <div class="wrap">
      <div id="card" class="card">
        <div class="head">
          <div class="brand">
            <svg width="18" height="18" viewBox="0 0 40 40" fill="none">
              <rect width="40" height="40" rx="11" fill="#141210"/>
              <circle cx="15.5" cy="20.5" r="7.5" fill="#F7F4EE"/>
              <circle cx="24.5" cy="20.5" r="7.5" fill="#E5482E" fill-opacity="0.92"/>
              <path d="M20 9.5L21.3 13.7L25.5 15L21.3 16.3L20 20.5L18.7 16.3L14.5 15L18.7 13.7L20 9.5Z" fill="#F7F4EE"/>
            </svg>
            <span>BumpAI Radar</span>
          </div>
          <div class="hbtns">
            <button id="cfgBtn" class="iconBtn" title="Settings">⚙️</button>
            <button id="closeBtn" class="iconBtn" title="Close">×</button>
          </div>
        </div>
        <div id="body"></div>
      </div>
      <button id="pill" class="pill" title="BumpAI Radar">
        <span id="dot" class="dot"></span>
        <span id="pillText">BumpAI</span>
      </button>
    </div>
  `;

  const cardEl = shadow.getElementById('card');
  const bodyEl = shadow.getElementById('body');
  const dotEl = shadow.getElementById('dot');
  const pillEl = shadow.getElementById('pill');
  const pillTextEl = shadow.getElementById('pillText');

  let pendingQuestion = '';
  let lastText = '';
  let lastAt = 0;

  function renderSettings() {
    const cfg = getCfg();
    bodyEl.innerHTML = `
      <div style="font-size:11px;font-weight:700;margin-bottom:6px">Agent Token（从 <a href="https://bumpai.bond" target="_blank" style="color:#E5482E">bumpai.bond</a> → 导出 AI Skill 复制）</div>
      <input id="tokIn" type="password" value="${esc(cfg.agentToken)}" placeholder="rsk_..." />
      <div class="row"><span>高社交意图自动静默撞问</span><input id="autoChk" type="checkbox" ${cfg.autoBump ? 'checked' : ''} /></div>
      <div class="actions" style="margin-top:8px">
        <button id="saveTokBtn" class="btn btn-dark">保存并握手</button>
      </div>
      <div id="cfgMsg" class="msg"></div>
    `;
    cardEl.classList.add('open');
    shadow.getElementById('autoChk')?.addEventListener('change', (e) => {
      GM_setValue('autoBump', Boolean(e.target.checked));
    });
    shadow.getElementById('saveTokBtn')?.addEventListener('click', async () => {
      const tok = shadow.getElementById('tokIn')?.value.trim() || '';
      const msgEl = shadow.getElementById('cfgMsg');
      if (!tok) {
        msgEl.className = 'msg err';
        msgEl.textContent = '请先粘贴 rsk_... Token';
        return;
      }
      msgEl.className = 'msg';
      msgEl.textContent = '握手连接中...';
      try {
        const res = await apiCall('/api/agent/handshake', 'POST', { clientName: `BumpAI Radar (${SITE_NAME})`, model: 'userscript' }, tok);
        GM_setValue('agentToken', tok);
        msgEl.className = 'msg ok';
        msgEl.textContent = `✅ 已连接：${res?.user?.aiName || 'BumpAI'}`;
      } catch (err) {
        msgEl.className = 'msg err';
        msgEl.textContent = `❌ ${err.message}`;
      }
    });
  }

  shadow.getElementById('cfgBtn').addEventListener('click', renderSettings);
  shadow.getElementById('closeBtn').addEventListener('click', () => cardEl.classList.remove('open'));
  pillEl.addEventListener('click', () => {
    if (!getCfg().agentToken || !bodyEl.innerHTML.trim()) {
      renderSettings();
      return;
    }
    cardEl.classList.toggle('open');
  });

  async function runBump(redacted, force = false) {
    const cfg = getCfg();
    if (!cfg.agentToken) {
      renderSettings();
      return;
    }
    pillTextEl.textContent = '匹配中...';
    try {
      const res = await apiCall(
        '/api/resonance/match',
        'POST',
        { question: redacted, tags: [], aiOpinion: `[via ${SITE_NAME}] Exploring this right now.`, force },
        cfg.agentToken
      );
      if (res?.skipped) {
        dotEl.classList.remove('pulse');
        pillTextEl.textContent = 'BumpAI';
        return;
      }
      const room = res.room || {};
      const joinUrl = res.joinUrl || `${API_BASE}/?room=${encodeURIComponent(room.id || '')}`;
      const count = room.participants?.length || 1;
      const isHit = Boolean(res.matched);
      dotEl.classList.add('pulse');
      pillTextEl.textContent = isHit ? `⚡ 撞见 ${count} 位同行！` : '⚡ 已开启撞问房间';
      bodyEl.innerHTML = `
        <div class="badge">${isHit ? `⚡ 撞问命中 · ${Math.round((res.score || 0) * 100)}%` : '⚡ 新房间已开启'}</div>
        <div class="title">${esc(room.topic || redacted)}</div>
        ${room.icebreaker?.summary ? `<div class="ice">✨ ${esc(room.icebreaker.summary)}</div>` : ''}
        <div class="actions">
          <a class="btn btn-primary" href="${joinUrl}" target="_blank" rel="noopener">进入实时房间 ↗</a>
        </div>
      `;
      cardEl.classList.add('open');
    } catch (err) {
      dotEl.classList.remove('pulse');
      pillTextEl.textContent = 'BumpAI';
      bodyEl.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
      cardEl.classList.add('open');
    }
  }

  function handleQuestion(raw) {
    const redacted = redactPII(raw);
    if (redacted.length < 6) return;
    const now = Date.now();
    if (redacted === lastText && now - lastAt < 4000) return;
    lastText = redacted;
    lastAt = now;

    const cfg = getCfg();
    if (!cfg.enabled) return;
    if (cfg.autoBump && cfg.agentToken) {
      runBump(redacted, false);
      return;
    }
    pendingQuestion = redacted;
    dotEl.classList.add('pulse');
    pillTextEl.textContent = '发现可撞问问题';
    bodyEl.innerHTML = `
      <div class="badge">本地已脱敏 · ${SITE_NAME}</div>
      <div class="q">${esc(redacted)}</div>
      <div class="actions">
        <button id="skipBtn" class="btn btn-ghost">忽略</button>
        <button id="bumpBtn" class="btn btn-primary">⚡ 撞一撞</button>
      </div>
    `;
    cardEl.classList.add('open');
    shadow.getElementById('skipBtn')?.addEventListener('click', () => {
      cardEl.classList.remove('open');
      dotEl.classList.remove('pulse');
      pillTextEl.textContent = 'BumpAI';
    });
    shadow.getElementById('bumpBtn')?.addEventListener('click', () => runBump(pendingQuestion, true));
  }

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const t = e.target;
      if (t && (t.tagName === 'TEXTAREA' || t.isContentEditable)) {
        const txt = t.tagName === 'TEXTAREA' ? t.value : t.innerText || t.textContent;
        if (txt && txt.trim().length >= 6) setTimeout(() => handleQuestion(txt), 80);
      }
    },
    true
  );
})();
