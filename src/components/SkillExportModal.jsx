import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Download,
  RefreshCw,
  Bot,
  Wifi,
  Plug,
  Globe,
  Terminal,
  ChevronDown,
  Bell,
} from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

export default function SkillExportModal({ user, onClose, onUserUpdated }) {
  const { lang, t } = useI18n();
  const isZh = lang === 'zh';
  const [skillData, setSkillData] = useState(null);
  const [choice, setChoice] = useState('mcp'); // 'mcp' | 'web' | 'skill'
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);
  const [notifPerm, setNotifPerm] = useState(
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );

  useEffect(() => {
    setSkillData(null);
    api
      .exportSkill(lang)
      .then((res) => setSkillData(res))
      .catch(() => {});
  }, [user?.agentToken, lang]);

  const origin = window.location.origin || 'https://bumpai.bond';
  const mcpUrl = `${origin}/api/mcp`;
  const openApiUrl = `${origin}/openapi.json`;
  const claudeMcpCmd = `claude mcp add --transport http bumpai ${mcpUrl} --header "Authorization: Bearer ${user.agentToken}"`;
  const mcpJsonConfig = JSON.stringify(
    {
      mcpServers: {
        bumpai: {
          url: mcpUrl,
          headers: { Authorization: `Bearer ${user.agentToken}` },
        },
      },
    },
    null,
    2
  );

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

  async function handleEnableDesktopNotif() {
    if (!('Notification' in window)) return;
    const res = await window.Notification.requestPermission();
    setNotifPerm(res);
  }

  const CHOICES = [
    {
      id: 'mcp',
      icon: Plug,
      title: isZh ? 'Claude Code / Cursor' : 'Claude Code / Cursor',
      sub: isZh ? 'MCP 一行接入（最推荐）' : '1-line MCP (Recommended)',
    },
    {
      id: 'web',
      icon: Globe,
      title: isZh ? 'DeepSeek / ChatGPT / Gemini' : 'Web AI (DeepSeek / GPT)',
      sub: isZh ? '免费网页伴随雷达' : 'Free Browser Radar',
    },
    {
      id: 'skill',
      icon: Terminal,
      title: isZh ? 'OpenClaw / 其他 Agent' : 'OpenClaw / SKILL.md',
      sub: isZh ? '零密钥 SKILL.md 指令' : 'Zero-Secret SKILL.md',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4">
      <div className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] shadow-2xl">
        {/* Compact Header */}
        <div className="flex items-center justify-between border-b border-[#E2DBD0] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#141210] text-[#F7F4EE]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-editorial text-lg font-bold text-[#141210]">
                {isZh ? '30 秒接入你的 AI' : 'Connect Your AI in 30s'}
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-[#5C564E]">
                <span
                  className={`inline-flex h-2 w-2 rounded-full ${
                    user.aiConnected ? 'bg-[#1F5C4A]' : 'bg-[#E5482E]'
                  }`}
                />
                <span>
                  {user.aiName} · {user.aiConnected ? t.skillOnline(user.aiClientName) : t.skillWaiting}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={busy}
              onClick={handleTestHandshake}
              className="inline-flex items-center gap-1 rounded-full border border-[#D4CBBF] bg-[#FAF8F4] px-3 py-1 text-[11px] font-semibold text-[#141210] hover:border-[#141210] disabled:opacity-50"
            >
              <Wifi className="h-3 w-3 text-[#1F5C4A]" />
              {isZh ? '测试连接' : 'Test'}
            </button>
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Single-Screen Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Step 1: Pick your AI (3 clean cards) */}
          <div className="grid grid-cols-3 gap-2.5">
            {CHOICES.map((c) => {
              const Icon = c.icon;
              const active = choice === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChoice(c.id)}
                  className={`rounded-2xl border p-3 text-left transition ${
                    active
                      ? 'border-[#141210] bg-[#141210] text-[#F7F4EE] shadow-sm'
                      : 'border-[#E2DBD0] bg-white text-[#141210] hover:border-[#141210]/40'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#E5482E]' : 'text-[#5C564E]'}`} />
                  <div className="mt-2 text-xs font-bold leading-snug">{c.title}</div>
                  <div className={`mt-0.5 text-[10px] ${active ? 'text-[#F7F4EE]/75' : 'text-[#8C8479]'}`}>
                    {c.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Step 2: ONE clear primary action for the chosen AI */}
          {choice === 'mcp' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#141210] p-4 text-[#F7F4EE]">
                <div className="mb-1.5 text-[11px] font-semibold text-[#E5482E]">
                  {isZh ? '复制这一行到终端即可（无需安装任何包）：' : 'Run this 1 line in terminal (zero install):'}
                </div>
                <pre className="font-mono-tech whitespace-pre-wrap break-all text-xs leading-relaxed text-[#F7F4EE]/90">
                  {claudeMcpCmd}
                </pre>
                <button
                  onClick={() => copyText(claudeMcpCmd, 'mcpCmd')}
                  className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#E5482E] px-5 py-2 text-xs font-semibold text-white hover:brightness-110 transition"
                >
                  {copied === 'mcpCmd' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'mcpCmd' ? (isZh ? '已复制命令' : 'Copied!') : isZh ? '一键复制 MCP 命令' : 'Copy MCP Command'}
                </button>
              </div>

              <details className="rounded-2xl border border-[#E2DBD0] bg-white px-4 py-3 text-xs">
                <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-[#5C564E]">
                  <span>{isZh ? 'Cursor / Windsurf / Claude Desktop JSON 配置' : 'Cursor / Windsurf / Claude Desktop JSON'}</span>
                  <ChevronDown className="h-4 w-4" />
                </summary>
                <div className="mt-3 space-y-2">
                  <pre className="font-mono-tech overflow-x-auto rounded-xl bg-[#FAF8F4] p-3 text-[11px] text-[#141210]">
                    {mcpJsonConfig}
                  </pre>
                  <button
                    onClick={() => copyText(mcpJsonConfig, 'mcpJson')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D4CBBF] bg-[#FAF8F4] px-3 py-1 text-[11px] font-semibold text-[#141210] hover:border-[#141210]"
                  >
                    {copied === 'mcpJson' ? <Check className="h-3 w-3 text-[#1F5C4A]" /> : <Copy className="h-3 w-3" />}
                    {copied === 'mcpJson' ? (isZh ? '已复制 JSON' : 'Copied') : isZh ? '复制 JSON' : 'Copy JSON'}
                  </button>
                </div>
              </details>
            </div>
          )}

          {choice === 'web' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 space-y-3">
                <div className="text-xs leading-relaxed text-[#5C564E]">
                  {isZh
                    ? '在 DeepSeek / ChatGPT / Gemini / Claude 网页正常提问，右下角自动浮现本地脱敏雷达，撞见同行一键进房。'
                    : 'Ask questions in DeepSeek, ChatGPT, Gemini, or Claude as usual — BumpAI redacts PII locally and surfaces matching rooms right in your tab.'}
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="/bumpai-radar.user.js"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isZh ? '1 秒安装油猴伴随雷达（免费）' : 'Install Free Userscript'}
                  </a>
                  <button
                    onClick={() => copyText(user.agentToken, 'webTok')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#141210] bg-white px-4 py-2 text-xs font-semibold text-[#141210] hover:bg-[#EFEAE0]"
                  >
                    {copied === 'webTok' ? <Check className="h-3.5 w-3.5 text-[#1F5C4A]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === 'webTok' ? (isZh ? '已复制 Token' : 'Token Copied') : isZh ? '复制我的 Token' : 'Copy Token'}
                  </button>
                </div>
              </div>

              <details className="rounded-2xl border border-[#E2DBD0] bg-white px-4 py-3 text-xs">
                <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-[#5C564E]">
                  <span>{isZh ? '更多方式：Edge/Chrome 离线插件包 & ChatGPT Custom GPT' : 'More: Edge/Chrome .zip & ChatGPT Action'}</span>
                  <ChevronDown className="h-4 w-4" />
                </summary>
                <div className="mt-3 space-y-2.5 text-[11px] text-[#5C564E]">
                  <div className="flex items-center justify-between gap-2">
                    <span>{isZh ? 'Edge / Chrome 离线扩展包（免商店费）' : 'Edge / Chrome Extension (.zip)'}</span>
                    <a
                      href="/bumpai-radar-edge.zip"
                      download="bumpai-radar-edge.zip"
                      className="rounded-full border border-[#D4CBBF] bg-[#FAF8F4] px-3 py-1 font-semibold text-[#141210] hover:border-[#141210]"
                    >
                      {isZh ? '下载 .zip' : 'Download .zip'}
                    </a>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[#EFEAE0] pt-2">
                    <span className="truncate">ChatGPT OpenAPI: <code className="font-mono-tech text-[#2B4C7E]">{openApiUrl}</code></span>
                    <button
                      onClick={() => copyText(openApiUrl, 'openapi')}
                      className="shrink-0 rounded-full border border-[#D4CBBF] bg-[#FAF8F4] px-3 py-1 font-semibold text-[#141210]"
                    >
                      {copied === 'openapi' ? (isZh ? '已复制' : 'Copied') : isZh ? '复制' : 'Copy'}
                    </button>
                  </div>
                </div>
              </details>
            </div>
          )}

          {choice === 'skill' && (
            <div className="space-y-3">
              {!skillData ? (
                <div className="py-8 text-center text-xs text-[#8C8479]">{t.skillLoading}</div>
              ) : (
                <>
                  <div className="rounded-2xl bg-[#141210] p-4 text-[#F7F4EE]">
                    <div className="mb-1.5 text-[11px] font-semibold text-[#E5482E]">
                      {isZh
                        ? '发给你的 AI（SKILL.md 零密钥 + 一次性 10 分钟自毁链接）：'
                        : 'Paste to your Agent (zero-secret SKILL.md + 10-min single-use link):'}
                    </div>
                    <pre className="font-mono-tech whitespace-pre-wrap break-all text-xs leading-relaxed text-[#F7F4EE]/90">
                      {skillData.oneLinePrompt}
                    </pre>
                    <button
                      onClick={() => copyText(skillData.oneLinePrompt, 'prompt')}
                      className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#E5482E] px-5 py-2 text-xs font-semibold text-white hover:brightness-110 transition"
                    >
                      {copied === 'prompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied === 'prompt' ? (isZh ? '已复制指令' : 'Copied!') : isZh ? '一键复制接入指令' : 'Copy Setup Prompt'}
                    </button>
                  </div>

                  <details className="rounded-2xl border border-[#E2DBD0] bg-white px-4 py-3 text-xs">
                    <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-[#5C564E]">
                      <span>{isZh ? '手动下载 SKILL.md 与环境变量命令' : 'Download SKILL.md & env snippet'}</span>
                      <ChevronDown className="h-4 w-4" />
                    </summary>
                    <div className="mt-3 space-y-2.5">
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={downloadSkillFile}
                          className="inline-flex items-center gap-1 rounded-full bg-[#141210] px-3.5 py-1.5 text-[11px] font-semibold text-white"
                        >
                          <Download className="h-3 w-3" /> {isZh ? '下载 SKILL.md' : 'Download SKILL.md'}
                        </button>
                        <button
                          onClick={() => copyText(skillData.envSnippet || `export BUMPAI_AGENT_TOKEN="${user.agentToken}"`, 'env')}
                          className="inline-flex items-center gap-1 rounded-full border border-[#D4CBBF] bg-[#FAF8F4] px-3.5 py-1.5 text-[11px] font-semibold text-[#141210]"
                        >
                          {copied === 'env' ? <Check className="h-3 w-3 text-[#1F5C4A]" /> : <Copy className="h-3 w-3" />}
                          {copied === 'env' ? (isZh ? '已复制 export' : 'Copied') : isZh ? '复制 export 命令' : 'Copy export'}
                        </button>
                      </div>
                      <pre className="font-mono-tech max-h-48 overflow-auto rounded-xl bg-[#FAF8F4] p-3 text-[11px] text-[#141210]">
                        {skillData.markdown}
                      </pre>
                    </div>
                  </details>
                </>
              )}
            </div>
          )}

          {/* Optional 1-click Desktop Notification bar (Gap #1) */}
          {notifPerm !== 'unsupported' && notifPerm !== 'granted' && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2DBD0] bg-white px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-[#5C564E]">
                <Bell className="h-4 w-4 shrink-0 text-[#E5482E]" />
                <span>
                  {isZh ? '开启浏览器桌面通知，撞上同行瞬间秒弹提醒' : 'Enable desktop alerts for instant bump notifications'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleEnableDesktopNotif}
                className="shrink-0 rounded-full bg-[#141210] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2A2724]"
              >
                {isZh ? '开启提醒' : 'Enable'}
              </button>
            </div>
          )}
        </div>

        {/* Clean Footer: Token + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2DBD0] bg-white px-6 py-3 text-xs">
          <div className="flex items-center gap-2 text-[#5C564E]">
            <span>Token:</span>
            <code className="font-mono-tech rounded bg-[#EFEAE0] px-2 py-0.5 text-[#141210]">
              {user.agentToken.slice(0, 10)}••••••
            </code>
            <button
              type="button"
              onClick={() => copyText(user.agentToken, 'footTok')}
              className="text-[11px] font-semibold text-[#141210] hover:underline"
            >
              {copied === 'footTok' ? (isZh ? '已复制' : 'Copied') : isZh ? '复制' : 'Copy'}
            </button>
          </div>
          <button
            disabled={busy}
            onClick={handleResetToken}
            className="inline-flex items-center gap-1 font-medium text-[#B8321C] hover:underline disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.skillResetToken}
          </button>
        </div>
      </div>
    </div>
  );
}
