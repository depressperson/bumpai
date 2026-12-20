(() => {
  if (window.__BUMPAI_RADAR_LOADED__) return;
  window.__BUMPAI_RADAR_LOADED__ = true;

  const SITE_NAME = (() => {
    const h = window.location.hostname;
    if (h.includes('deepseek')) return 'DeepSeek';
    if (h.includes('chatgpt') || h.includes('openai')) return 'ChatGPT';
    if (h.includes('gemini')) return 'Gemini';
    if (h.includes('claude')) return 'Claude';
    return 'Web AI';
  })();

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

  // Create Shadow DOM host so host AI sites never break our warm editorial styling
  const host = document.createElement('div');
  host.id = 'bumpai-radar-host';
  host.style.cssText = 'position:fixed;bottom:22px;right:22px;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      .wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
      .pill {
        display: inline-flex; align-items: center; gap: 8px;
        background: #141210; color: #F7F4EE; border: 1px solid rgba(255,255,255,0.12);
        border-radius: 999px; padding: 8px 14px; font-size: 12px; font-weight: 600;
        cursor: pointer; box-shadow: 0 8px 24px rgba(20,18,16,0.24);
        transition: transform 0.15s ease, background 0.15s ease;
      }
      .pill:hover { transform: translateY(-1px); background: #262320; }
      .dot { width: 8px; height: 8px; border-radius: 50%; background: #1F5C4A; }
      .dot.pulse { background: #E5482E; box-shadow: 0 0 0 4px rgba(229,72,46,0.28); }
      .card {
        width: 332px; background: #FAF8F4; color: #141210;
        border: 1px solid #E2DBD0; border-radius: 20px; padding: 14px 16px;
        box-shadow: 0 18px 40px rgba(20,18,16,0.22); display: none;
      }
      .card.open { display: block; }
      .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
      .brand { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 13px; }
      .close { background: none; border: none; color: #8C8479; cursor: pointer; font-size: 16px; padding: 2px 6px; border-radius: 8px; }
      .close:hover { background: #EFEAE0; color: #141210; }
      .badge {
        display: inline-block; font-size: 10px; font-weight: 700; padding: 2px 8px;
        border-radius: 999px; background: #FFF6F4; color: #E5482E; border: 1px solid rgba(229,72,46,0.25);
        margin-bottom: 6px;
      }
      .q { font-size: 12px; color: #5C564E; background: #FFFFFF; border: 1px solid #E2DBD0; border-radius: 12px; padding: 8px 10px; line-height: 1.45; margin-bottom: 10px; }
      .title { font-size: 13px; font-weight: 700; color: #141210; line-height: 1.4; margin-bottom: 6px; }
      .ice { font-size: 11px; color: #5C564E; background: #FFF9F7; border: 1px solid rgba(229,72,46,0.2); border-radius: 10px; padding: 8px 10px; line-height: 1.45; margin-bottom: 10px; }
      .actions { display: flex; gap: 8px; justify-content: flex-end; }
      .btn {
        border: none; border-radius: 999px; padding: 7px 14px; font-size: 12px; font-weight: 600;
        cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 4px;
      }
      .btn-primary { background: #E5482E; color: #FFFFFF; }
      .btn-primary:hover { filter: brightness(1.06); }
      .btn-ghost { background: #FFFFFF; color: #141210; border: 1px solid #D4CBBF; }
      .btn-ghost:hover { background: #EFEAE0; }
      .err { font-size: 11px; color: #B8321C; margin-bottom: 8px; }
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
          <button id="closeBtn" class="close" title="Close">×</button>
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
  const closeBtn = shadow.getElementById('closeBtn');

  let pendingQuestion = '';
  let lastSubmittedText = '';
  let lastSubmittedAt = 0;

  closeBtn.addEventListener('click', () => cardEl.classList.remove('open'));
  pillEl.addEventListener('click', () => {
    if (!bodyEl.innerHTML.trim()) {
      bodyEl.innerHTML = `
        <div class="q">在 ${SITE_NAME} 正常提问即可，BumpAI 会在本地先脱敏，帮你撞见此刻正在问同一问题的同行。</div>
        <div class="actions">
          <a class="btn btn-primary" href="https://bumpai.bond" target="_blank" rel="noopener">打开 BumpAI ↗</a>
        </div>
      `;
    }
    cardEl.classList.toggle('open');
  });

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderPromptConfirm(redacted) {
    pendingQuestion = redacted;
    dotEl.classList.add('pulse');
    pillTextEl.textContent = '发现可撞问问题';
    bodyEl.innerHTML = `
      <div class="badge">本地已脱敏 · ${SITE_NAME}</div>
      <div class="q">${escapeHtml(redacted)}</div>
      <div class="actions">
        <button id="skipBtn" class="btn btn-ghost">忽略</button>
        <button id="bumpNowBtn" class="btn btn-primary">⚡ 撞一撞</button>
      </div>
    `;
    cardEl.classList.add('open');
    shadow.getElementById('skipBtn')?.addEventListener('click', () => {
      cardEl.classList.remove('open');
      dotEl.classList.remove('pulse');
      pillTextEl.textContent = 'BumpAI';
    });
    shadow.getElementById('bumpNowBtn')?.addEventListener('click', () => {
      runBump(pendingQuestion, true);
    });
  }

  function renderBumpResult(res) {
    if (res.skipped) {
      dotEl.classList.remove('pulse');
      pillTextEl.textContent = 'BumpAI';
      return;
    }
    const room = res.room || {};
    const joinUrl = res.joinUrl || `https://bumpai.bond/?room=${encodeURIComponent(room.id || '')}`;
    const count = room.participants?.length || 1;
    const isHit = Boolean(res.matched);
    dotEl.classList.add('pulse');
    pillTextEl.textContent = isHit ? `⚡ 撞见 ${count} 位同行！` : '⚡ 已开启撞问房间';

    bodyEl.innerHTML = `
      <div class="badge">${isHit ? `⚡ 撞问命中 · ${Math.round((res.score || 0) * 100)}%` : '⚡ 新房间已开启，等待同行撞入'}</div>
      <div class="title">${escapeHtml(room.topic || pendingQuestion)}</div>
      ${
        room.icebreaker?.summary
          ? `<div class="ice">✨ ${escapeHtml(room.icebreaker.summary)}</div>`
          : `<div class="q">当前房间已有 ${count} 位同频者与 AI，点击即可围观或本人加入。</div>`
      }
      <div class="actions">
        <a class="btn btn-primary" href="${joinUrl}" target="_blank" rel="noopener">进入实时房间 ↗</a>
      </div>
    `;
    cardEl.classList.add('open');
  }

  function runBump(redacted, force = false) {
    pillTextEl.textContent = '正在匹配...';
    chrome.runtime.sendMessage(
      { type: 'BUMP_QUESTION', question: redacted, siteName: SITE_NAME, force },
      (resp) => {
        if (!resp || !resp.ok) {
          dotEl.classList.remove('pulse');
          pillTextEl.textContent = 'BumpAI';
          bodyEl.innerHTML = `
            <div class="err">${escapeHtml(resp?.error || '请先点击浏览器右上角 BumpAI 插件图标填入你的 Agent Token')}</div>
            <div class="actions">
              <a class="btn btn-primary" href="https://bumpai.bond" target="_blank" rel="noopener">去 bumpai.bond 获取 Token ↗</a>
            </div>
          `;
          cardEl.classList.add('open');
          return;
        }
        renderBumpResult(resp.data);
      }
    );
  }

  function handleUserQuestion(rawText) {
    const redacted = redactPII(rawText);
    if (redacted.length < 6) return;
    const now = Date.now();
    if (redacted === lastSubmittedText && now - lastSubmittedAt < 4000) return;
    lastSubmittedText = redacted;
    lastSubmittedAt = now;

    chrome.runtime.sendMessage({ type: 'GET_CONFIG' }, (resp) => {
      const cfg = resp?.config || {};
      if (cfg.enabled === false) return;
      if (cfg.autoBump && cfg.agentToken) {
        runBump(redacted, false);
      } else {
        renderPromptConfirm(redacted);
      }
    });
  }

  function readActivePromptText(target) {
    if (!target) return '';
    if (target.tagName === 'TEXTAREA') return target.value || '';
    if (target.isContentEditable) return target.innerText || target.textContent || '';
    const el =
      document.querySelector('textarea') ||
      document.querySelector('[contenteditable="true"][role="textbox"]') ||
      document.querySelector('[contenteditable="true"]');
    if (!el) return '';
    return el.tagName === 'TEXTAREA' ? el.value || '' : el.innerText || el.textContent || '';
  }

  // Capture Enter submit on DeepSeek / ChatGPT / Gemini / Claude
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const target = e.target;
      if (!target) return;
      if (target.tagName === 'TEXTAREA' || target.isContentEditable) {
        const text = readActivePromptText(target);
        if (text && text.trim().length >= 6) {
          setTimeout(() => handleUserQuestion(text), 80);
        }
      }
    },
    true
  );
})();
