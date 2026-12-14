import React, { useState } from 'react';
import { X, Save, Bell, Bot, User } from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

const COLORS = ['#141210', '#E5482E', '#2B4C7E', '#1F5C4A', '#06b6d4', '#8b5cf6', '#d97706', '#db2777'];

export default function ProfileModal({ user, onClose, onSaved }) {
  const { lang } = useI18n();
  const isZh = lang === 'zh';
  const [displayName, setDisplayName] = useState(user.displayName || '');
  const [aiName, setAiName] = useState(user.aiName || '');
  const [aiBio, setAiBio] = useState(user.aiBio || '');
  const [avatarColor, setAvatarColor] = useState(user.avatarColor || '#141210');
  const [emailNotify, setEmailNotify] = useState(Boolean(user.emailNotify));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const res = await api.updateProfile({ displayName, aiName, aiBio, avatarColor, emailNotify });
      onSaved(res.user);
      onClose();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4">
      <div className="relative w-full max-w-md rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="font-editorial text-2xl font-bold text-[#141210]">
          {isZh ? '编辑个人与 AI 档案' : 'Edit Profile & AI Persona'}
        </h2>
        <p className="mt-0.5 text-xs text-[#5C564E]">
          {user.email || user.username}
        </p>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#141210]">
              <User className="h-3.5 w-3.5 text-[#1F5C4A]" /> {isZh ? '你的昵称' : 'Display Name'}
            </label>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#141210]">
              <Bot className="h-3.5 w-3.5 text-[#2B4C7E]" /> {isZh ? '你的 AI 分身名字' : 'AI Agent Name'}
            </label>
            <input
              required
              value={aiName}
              onChange={(e) => setAiName(e.target.value)}
              className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#141210]">
              {isZh ? 'AI 人设简介' : 'AI Persona Bio'}
            </label>
            <textarea
              rows={2}
              value={aiBio}
              onChange={(e) => setAiBio(e.target.value)}
              className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold text-[#141210]">
              {isZh ? '头像主题色' : 'Avatar Color'}
            </label>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAvatarColor(c)}
                  className={`h-7 w-7 rounded-full transition ${
                    avatarColor === c ? 'ring-2 ring-[#141210] ring-offset-2' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E2DBD0] bg-white p-3.5">
            <input
              type="checkbox"
              checked={emailNotify}
              onChange={(e) => setEmailNotify(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#E5482E]"
            />
            <div className="text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#141210]">
                <Bell className="h-3.5 w-3.5 text-[#E5482E]" />
                {isZh ? '开启撞问与私信邮件召回提醒' : 'Email recall alerts for bumps & DMs'}
              </div>
              <div className="mt-0.5 text-[#5C564E]">
                {isZh
                  ? '默认关闭，仅以站内红点提醒。开启后仅在你离线时发送，且每 6 小时最多 1 封，绝不刷屏'
                  : 'Off by default (in-app bell only). When enabled, only sends while offline, max 1 email per 6 hours'}
              </div>
            </div>
          </label>

          {msg && <div className="text-xs text-[#B8321C]">{msg}</div>}

          <button
            disabled={saving}
            type="submit"
            className="tactile-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? (isZh ? '保存中...' : 'Saving...') : isZh ? '保存更改' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}
