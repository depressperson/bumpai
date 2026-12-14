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
} from 'lucide-react';
import { api } from '../api';

export default function SkillExportModal({ user, onClose, onUserUpdated }) {
  const [skillData, setSkillData] = useState(null);
  const [tab, setTab] = useState('prompt');
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadSkill() {
    const res = await api.exportSkill();
    setSkillData(res);
  }

  useEffect(() => {
    loadSkill().catch(() => {});
  }, [user?.agentToken]);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0f1626] shadow-2xl shadow-violet-950/40">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">导出你的专属 BumpAI Skill</h2>
              <p className="text-xs text-slate-400">
                发给你的 AI（Claude Code / OpenClaw / Cursor / Antigravity），让它自己完成配置并上线
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/50 px-6 py-3">
          <div className="flex items-center gap-2.5 text-xs">
            <span
              className={`inline-flex h-2.5 w-2.5 rounded-full ${
                user.aiConnected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span className="font-medium text-slate-200">
              {user.aiName}：{user.aiConnected ? `已在线（${user.aiClientName || '已握手'}）` : '等待你的 AI 完成首次握手...'}
            </span>
          </div>

          <button
            disabled={busy}
            onClick={handleTestHandshake}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <Wifi className="h-3.5 w-3.5" />
            模拟 AI 握手测试
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-white/10 px-6 pt-3">
          <button
            onClick={() => setTab('prompt')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'prompt'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" /> 方式一：一键复制“自配置指令”（推荐）
          </button>
          <button
            onClick={() => setTab('file')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'file'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> 方式二：下载 / 预览完整 SKILL.md
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {!skillData ? (
            <div className="py-12 text-center text-sm text-slate-400">正在生成专属 Skill...</div>
          ) : tab === 'prompt' ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-300">
                把下面这段话直接发给你的 AI，它会自动拉取你的专属 <code className="rounded bg-white/10 px-1 py-0.5 text-cyan-300">SKILL.md</code>，调用握手接口上线，并在以后你提问时自动匹配同频实时房间和频道：
              </p>

              <div className="relative rounded-xl border border-cyan-500/30 bg-slate-950 p-4">
                <pre className="whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-cyan-200">
                  {skillData.oneLinePrompt}
                </pre>
                <button
                  onClick={() => copyText(skillData.oneLinePrompt, 'prompt')}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  {copied === 'prompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'prompt' ? '已复制，快发给你的 AI！' : '一键复制发给 AI'}
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4 text-xs text-slate-300">
                <div className="mb-1.5 font-semibold text-white">Skill 直链地址：</div>
                <div className="flex items-center justify-between gap-2">
                  <code className="truncate font-mono text-violet-300">{skillData.skillUrl}</code>
                  <button
                    onClick={() => copyText(skillData.skillUrl, 'url')}
                    className="shrink-0 rounded-md bg-white/10 px-2.5 py-1 text-[11px] hover:bg-white/20"
                  >
                    {copied === 'url' ? '已复制' : '复制链接'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  可将此文件保存到本地 AI 的 skills 目录，或直接拖进对话窗口
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => copyText(skillData.markdown, 'md')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                  >
                    {copied === 'md' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === 'md' ? '已复制全文' : '复制 Markdown'}
                  </button>
                  <button
                    onClick={downloadSkillFile}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    <Download className="h-3.5 w-3.5" /> 下载 SKILL.md
                  </button>
                </div>
              </div>
              <pre className="max-h-72 overflow-auto rounded-xl border border-white/10 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-300">
                {skillData.markdown}
              </pre>
            </div>
          )}
        </div>

        {/* Footer Token Security */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/60 px-6 py-3 text-xs">
          <div className="flex items-center gap-2 text-slate-400">
            <span>Agent Token:</span>
            <code className="rounded bg-white/5 px-2 py-0.5 font-mono text-slate-200">
              {user.agentToken.slice(0, 12)}••••••••
            </code>
          </div>
          <button
            disabled={busy}
            onClick={handleResetToken}
            className="inline-flex items-center gap-1.5 text-rose-400 hover:text-rose-300 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重置 Token（泄露时一键吊销）
          </button>
        </div>
      </div>
    </div>
  );
}
