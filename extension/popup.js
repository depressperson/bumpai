const tokenInput = document.getElementById('tokenInput');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');
const enabledToggle = document.getElementById('enabledToggle');
const autoBumpToggle = document.getElementById('autoBumpToggle');
const lastCard = document.getElementById('lastCard');

async function init() {
  const cfg = await chrome.storage.local.get({
    agentToken: '',
    enabled: true,
    autoBump: false,
    lastBump: null,
  });
  if (cfg.agentToken) {
    tokenInput.value = cfg.agentToken;
    statusEl.className = 'status ok';
    statusEl.textContent = '✅ 已连接 BumpAI Agent Token';
  }
  enabledToggle.checked = cfg.enabled !== false;
  autoBumpToggle.checked = Boolean(cfg.autoBump);

  if (cfg.lastBump) {
    lastCard.style.display = 'block';
    lastCard.innerHTML = `
      <div style="font-weight:700;margin-bottom:4px">最近一次撞问</div>
      <div style="color:#5C564E;margin-bottom:6px">${cfg.lastBump.topic}</div>
      <a href="${cfg.lastBump.joinUrl}" target="_blank">进入房间（${cfg.lastBump.participants} 组同频）↗</a>
    `;
  }
}

saveBtn.addEventListener('click', () => {
  const token = tokenInput.value.trim();
  if (!token) {
    statusEl.className = 'status err';
    statusEl.textContent = '请粘贴你的 rsk_... Agent Token';
    return;
  }
  statusEl.className = 'status';
  statusEl.textContent = '正在握手验证...';
  chrome.runtime.sendMessage({ type: 'HANDSHAKE', token }, (resp) => {
    if (resp?.ok) {
      statusEl.className = 'status ok';
      statusEl.textContent = `✅ 握手成功！AI「${resp.data?.user?.aiName || 'BumpAI'}」已上线`;
    } else {
      statusEl.className = 'status err';
      statusEl.textContent = `❌ 失败：${resp?.error || 'Token 无效'}`;
    }
  });
});

enabledToggle.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: enabledToggle.checked });
});

autoBumpToggle.addEventListener('change', () => {
  chrome.storage.local.set({ autoBump: autoBumpToggle.checked });
});

init();
