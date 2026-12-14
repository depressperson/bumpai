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
import { useI18n } from '../i18n';

export default function SkillExportModal({ user, onClose, onUserUpdated }) {
  const { lang, t } = useI18n();
  const [skillData, setSkillData] = useState(null);
  const [tab, setTab] = useState('prompt');
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);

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
        <div className="flex gap-4 border-b border-[#E2DBD0] bg-white px-6 pt-3">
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
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {!skillData ? (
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

              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 text-xs">
                <div className="mb-1.5 font-semibold text-[#141210]">{t.skillDirectLink}</div>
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
              <pre className="font-mono-tech max-h-72 overflow-auto rounded-2xl border border-[#141210]/15 bg-[#141210] p-4 text-[11px] leading-relaxed text-[#EFEAE0]">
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
