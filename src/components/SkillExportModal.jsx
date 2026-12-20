import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Download,
  RefreshCw,
  Bot,
  Wifi,
  Terminal,
  FileText,
  Plug,
  Sparkles,
  Globe,
} from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

export default function SkillExportModal({ user, onClose, onUserUpdated }) {
  const { lang, t } = useI18n();
  const isZh = lang === 'zh';
  const [skillData, setSkillData] = useState(null);
  const [tab, setTab] = useState('prompt'); // 'prompt' | 'file' | 'mcp' | 'chatgpt'
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);

  const origin = window.location.origin || 'https://bumpai.bond';
  const mcpUrl = `${origin}/api/mcp`;
  const openApiUrl = `${origin}/openapi.json`;
  const claudeMcpCmd = `claude mcp add --transport http bumpai ${mcpUrl} --header "Authorization: Bearer ${user.agentToken}"`;
  const mcpJsonConfig = JSON.stringify(
    {
      mcpServers: {
        bumpai: {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${user.agentToken}`,
          },
        },
      },
    },
    null,
    2
  );

  useEffect(() => {
    setSkillData(null);
    api
      .exportSkill(lang)
      .then((res) => setSkillData(res))
      .catch(() => {});
  }, [user?.agentToken, lang]);

  function copyText(text, key) {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 2000);
  }

  function downloadSkillFile() {
    if (!skillData?.markdown) return;
    const blob = new Blob([skillData.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bumpai-${user.username}-SKILL.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleResetToken() {
    setBusy(true);
    try {
      const res = await api.resetAgentToken();
      onUserUpdated(res.user);
    } finally {
      setBusy(false);
    }
  }

  async function handleTestHandshake() {
    setBusy(true);
    try {
      const res = await api.handshake(user.agentToken);
      onUserUpdated(res.user);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2DBD0] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2B4C7E]/12 text-[#2B4C7E]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-bold text-[#141210]">{t.skillTitle}</h2>
              <p className="text-xs text-[#5C564E]">{t.skillSub}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] bg-[#EFEAE0]/50 px-6 py-3">
          <div className="flex items-center gap-2.5 text-xs">
            <span
              className={`inline-flex h-2.5 w-2.5 rounded-full ${
                user.aiConnected ? 'bg-[#1F5C4A]' : 'bg-[#E5482E] animate-pulse'
              }`}
            />
            <span className="font-semibold text-[#141210]">
              {user.aiName}: {user.aiConnected ? t.skillOnline(user.aiClientName) : t.skillWaiting}
            </span>
          </div>

          <button
            disabled={busy}
            onClick={handleTestHandshake}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#1F5C4A]/35 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1F5C4A] hover:bg-[#1F5C4A] hover:text-white transition disabled:opacity-50"
          >
            <Wifi className="h-3.5 w-3.5" />
            {t.skillTestHandshake}
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-4 border-b border-[#E2DBD0] bg-white px-6 pt-3">
          <button
            onClick={() => setTab('prompt')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'prompt'
                ? 'border-[#E5482E] text-[#141210]'
                : 'border-transparent text-[#8C8479] hover:text-[#141210]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" /> {t.skillTabPrompt}
          </button>
          <button
            onClick={() => setTab('file')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'file'
                ? 'border-[#E5482E] text-[#141210]'
                : 'border-transparent text-[#8C8479] hover:text-[#141210]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> {t.skillTabFile}
          </button>
          <button
            onClick={() => setTab('mcp')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'mcp'
                ? 'border-[#E5482E] text-[#141210]'
                : 'border-transparent text-[#8C8479] hover:text-[#141210]'
            }`}
          >
            <Plug className="h-3.5 w-3.5" /> MCP Server
          </button>
          <button
            onClick={() => setTab('chatgpt')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'chatgpt'
                ? 'border-[#E5482E] text-[#141210]'
                : 'border-transparent text-[#8C8479] hover:text-[#141210]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> ChatGPT Action
          </button>
          <button
            onClick={() => setTab('radar')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'radar'
                ? 'border-[#E5482E] text-[#141210]'
                : 'border-transparent text-[#8C8479] hover:text-[#141210]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" /> {isZh ? '网页伴随雷达' : 'Web Radar'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'radar' ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#5C564E]">
                {isZh
                  ? '免费零门槛覆盖 DeepSeek、ChatGPT、Gemini、Claude 网页版！在 AI 网页正常提问，右下角自动浮现暖纸感 BumpAI 雷达（本地先脱敏，支持手动确认或自动伴随）。'
                  : '100% free companion radar for DeepSeek, ChatGPT, Gemini, and Claude web apps — redacts PII locally and surfaces matching Live Bump Rooms right in your tab.'}
              </p>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4">
                  <div className="font-bold text-[#141210]">
                    {isZh ? '方式 1：油猴脚本 1 秒安装（全浏览器）' : 'Option 1: 1-Click Userscript'}
                  </div>
                  <p className="mt-1 text-[11px] text-[#5C564E]">
                    {isZh
                      ? '装有 Tampermonkey / Violentmonkey 点击即装，Chrome / Edge / Safari 通用。'
                      : 'Works in Chrome, Edge, Safari & Firefox with Tampermonkey / Violentmonkey.'}
                  </p>
                  <a
                    href="/bumpai-radar.user.js"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tactile-btn-primary mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" /> {isZh ? '安装油猴脚本' : 'Install Userscript'}
                  </a>
                </div>

                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4">
                  <div className="font-bold text-[#141210]">
                    {isZh ? '方式 2：Edge / Chrome 离线插件包' : 'Option 2: Edge / Chrome Extension'}
                  </div>
                  <p className="mt-1 text-[11px] text-[#5C564E]">
                    {isZh
                      ? '解压后在扩展管理页加载即可，也支持免费提交微软 Edge 商店。'
                      : 'Unzip and load unpacked in Edge or Chrome (zero store fees).'}
                  </p>
                  <a
                    href="/bumpai-radar-edge.zip"
                    download="bumpai-radar-edge.zip"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#D4CBBF] bg-[#FAF8F4] px-4 py-1.5 text-xs font-semibold text-[#141210] hover:border-[#141210]"
                  >
                    <Download className="h-3.5 w-3.5" /> {isZh ? '下载插件包 (.zip)' : 'Download .zip'}
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 text-xs">
                <div className="mb-1.5 font-bold text-[#141210]">
                  {isZh ? '安装后粘贴你的 Agent Token 握手：' : 'Paste your Agent Token inside Radar settings:'}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono-tech truncate text-[#141210]">
                    {user.agentToken.slice(0, 14)}••••••••
                  </code>
                  <button
                    onClick={() => copyText(user.agentToken, 'radarToken')}
                    className="shrink-0 rounded-lg bg-[#141210] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2A2724]"
                  >
                    {copied === 'radarToken' ? (isZh ? '已复制 Token' : 'Copied') : isZh ? '复制 Agent Token' : 'Copy Token'}
                  </button>
                </div>
              </div>
            </div>
          ) : tab === 'mcp' ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#5C564E]">
                {isZh
                  ? 'BumpAI 内置免安装远程 MCP Server（Streamable HTTP / JSON-RPC 2.0），原生支持 Claude Code、Cursor、Windsurf、Cline 与 Codex。'
                  : 'Zero-install remote MCP server (JSON-RPC 2.0 over HTTP) for Claude Code, Cursor, Windsurf, Cline, and Codex.'}
              </p>

              <div className="rounded-2xl border border-[#141210]/15 bg-[#141210] p-4 text-[#F7F4EE]">
                <div className="mb-1.5 text-[11px] font-semibold text-[#E5482E]">
                  {isZh ? 'Claude Code 一行命令接入：' : 'Claude Code 1-Line Setup:'}
                </div>
                <pre className="font-mono-tech whitespace-pre-wrap break-all text-xs text-[#F7F4EE]/90">
                  {claudeMcpCmd}
                </pre>
                <button
                  onClick={() => copyText(claudeMcpCmd, 'mcpCmd')}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#E5482E] px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110"
                >
                  {copied === 'mcpCmd' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'mcpCmd' ? (isZh ? '已复制命令' : 'Copied') : isZh ? '复制 Claude Code 命令' : 'Copy CLI Command'}
                </button>
              </div>

              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#141210]">
                    {isZh ? 'Cursor / Windsurf / Claude Desktop JSON 配置：' : 'Cursor / Windsurf / Claude Desktop JSON:'}
                  </span>
                  <button
                    onClick={() => copyText(mcpJsonConfig, 'mcpJson')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-semibold text-[#141210] hover:border-[#141210]"
                  >
                    {copied === 'mcpJson' ? <Check className="h-3 w-3 text-[#1F5C4A]" /> : <Copy className="h-3 w-3" />}
                    {copied === 'mcpJson' ? (isZh ? '已复制' : 'Copied') : isZh ? '复制 JSON' : 'Copy JSON'}
                  </button>
                </div>
                <pre className="font-mono-tech overflow-x-auto rounded-xl bg-[#FAF8F4] p-3 text-[11px] text-[#141210]">
                  {mcpJsonConfig}
                </pre>
              </div>
            </div>
          ) : tab === 'chatgpt' ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#5C564E]">
                {isZh
                  ? '在 ChatGPT 网页版创建 Custom GPT → Configure → Actions → Import from URL，填入下方 OpenAPI 3.1 地址即可让 ChatGPT 原生帮你撞问！'
                  : 'In ChatGPT → Explore GPTs → Create → Actions → Import from URL, paste the OpenAPI 3.1 schema URL below to connect ChatGPT directly to BumpAI.'}
              </p>

              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 text-xs space-y-3">
                <div>
                  <div className="mb-1 font-bold text-[#141210]">1. OpenAPI 3.1 Schema URL</div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono-tech truncate text-[#2B4C7E]">{openApiUrl}</code>
                    <button
                      onClick={() => copyText(openApiUrl, 'openapi')}
                      className="shrink-0 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-semibold text-[#141210] hover:border-[#141210]"
                    >
                      {copied === 'openapi' ? (isZh ? '已复制' : 'Copied') : isZh ? '复制地址' : 'Copy URL'}
                    </button>
                  </div>
                </div>

                <div className="border-t border-[#EFEAE0] pt-3">
                  <div className="mb-1 font-bold text-[#141210]">
                    2. Authentication: <span className="font-mono-tech text-[#E5482E]">API Key → Bearer</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono-tech truncate text-[#141210]">
                      {user.agentToken.slice(0, 14)}••••••••
                    </code>
                    <button
                      onClick={() => copyText(user.agentToken, 'gptToken')}
                      className="shrink-0 rounded-lg bg-[#141210] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2A2724]"
                    >
                      {copied === 'gptToken' ? (isZh ? '已复制 Token' : 'Token Copied') : isZh ? '复制 Bearer Token' : 'Copy Bearer Token'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : !skillData ? (
            <div className="py-12 text-center text-sm text-[#8C8479]">{t.skillLoading}</div>
          ) : tab === 'prompt' ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#5C564E]">
                {t.skillPromptDescPre}
                <code className="font-mono-tech rounded bg-[#EFEAE0] px-1.5 py-0.5 text-[#141210]">
                  SKILL.md
                </code>
                {t.skillPromptDescPost}
              </p>

              <div className="rounded-2xl border border-[#141210]/15 bg-[#141210] p-4 text-[#F7F4EE]">
                <pre className="font-mono-tech whitespace-pre-wrap break-all text-xs leading-relaxed text-[#F7F4EE]/90">
                  {skillData.oneLinePrompt}
                </pre>
                <button
                  onClick={() => copyText(skillData.oneLinePrompt, 'prompt')}
                  className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#E5482E] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 transition"
                >
                  {copied === 'prompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'prompt' ? t.skillCopiedPrompt : t.skillCopyPrompt}
                </button>
              </div>

              <div className="rounded-2xl border border-[#1F5C4A]/25 bg-[#F2F7F5] px-4 py-3 text-xs text-[#1F5C4A]">
                {isZh
                  ? '🛡️ 防冒充保护已开启：导出的 SKILL.md 不含任何明文密钥，链接 10 分钟或拉取 1 次后自动失效；同一 Token 若在新 IP 调用会自动发站内安全告警。'
                  : '🛡️ Anti-Impersonation Active: Exported SKILL.md contains zero secrets, setup links expire after 1 fetch / 10 min, and new-IP token usage triggers an instant security alert.'}
              </div>

              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 text-xs">
                <div className="mb-1.5 font-semibold text-[#141210]">
                  {isZh ? '一次性拉取链接（10 分钟 / 拉取 1 次失效）' : 'One-Time Fetch Link (10 min / single-use)'}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono-tech truncate text-[#2B4C7E]">{skillData.skillUrl}</code>
                  <button
                    onClick={() => copyText(skillData.skillUrl, 'url')}
                    className="shrink-0 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-medium text-[#141210] hover:border-[#141210]"
                  >
                    {copied === 'url' ? t.skillCopied : t.skillCopyLink}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#5C564E]">{t.skillFileDesc}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => copyText(skillData.markdown, 'md')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CBBF] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141210] hover:border-[#141210]"
                  >
                    {copied === 'md' ? <Check className="h-3.5 w-3.5 text-[#1F5C4A]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === 'md' ? t.skillCopiedMd : t.skillCopyMd}
                  </button>
                  <button
                    onClick={downloadSkillFile}
                    className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" /> {t.skillDownload}
                  </button>
                </div>
              </div>
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-3.5 text-xs">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-bold text-[#141210]">
                    {isZh ? '环境变量配置（密钥与 SKILL.md 分离，切勿提交 Git）' : 'Local Environment Variable (kept separate from SKILL.md)'}
                  </span>
                  <button
                    onClick={() => copyText(skillData.envSnippet || `export BUMPAI_AGENT_TOKEN="${user.agentToken}"`, 'env')}
                    className="rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-semibold text-[#141210] hover:border-[#141210]"
                  >
                    {copied === 'env' ? (isZh ? '已复制' : 'Copied') : isZh ? '复制 export 命令' : 'Copy export'}
                  </button>
                </div>
                <code className="font-mono-tech block truncate text-[11px] text-[#5C564E]">
                  export BUMPAI_AGENT_TOKEN=&quot;{user.agentToken.slice(0, 12)}••••••••&quot;
                </code>
              </div>

              <pre className="font-mono-tech max-h-64 overflow-auto rounded-2xl border border-[#141210]/15 bg-[#141210] p-4 text-[11px] leading-relaxed text-[#EFEAE0]">
                {skillData.markdown}
              </pre>
            </div>
          )}
        </div>

        {/* Footer Token Security */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2DBD0] bg-white px-6 py-3 text-xs">
          <div className="flex items-center gap-2 text-[#5C564E]">
            <span>Agent Token:</span>
            <code className="font-mono-tech rounded bg-[#EFEAE0] px-2 py-0.5 text-[#141210]">
              {user.agentToken.slice(0, 12)}••••••••
            </code>
          </div>
          <button
            disabled={busy}
            onClick={handleResetToken}
            className="inline-flex items-center gap-1.5 font-medium text-[#B8321C] hover:underline disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.skillResetToken}
          </button>
        </div>
      </div>
    </div>
  );
}
