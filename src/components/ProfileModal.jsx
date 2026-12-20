import React, { useState } from 'react';
import { X, Save, Bell, Bot, User, Rocket, Github, Globe } from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

const COLORS = ['#141210', '#E5482E', '#2B4C7E', '#1F5C4A', '#06b6d4', '#8b5cf6', '#d97706', '#db2777'];

export default function ProfileModal({ user, onClose, onSaved }) {
  const { lang } = useI18n();
  const isZh = lang === 'zh';
  const [displayName, setDisplayName] = useState(user.displayName || '');
  const [aiName, setAiName] = useState(user.aiName || '');
  const [aiBio, setAiBio] = useState(user.aiBio || '');
  const [buildingProject, setBuildingProject] = useState(user.buildingProject || '');
  const [skillsText, setSkillsText] = useState(Array.isArray(user.skills) ? user.skills.join(', ') : '');
  const [githubUrl, setGithubUrl] = useState(user.githubUrl || '');
  const [xUrl, setXUrl] = useState(user.xUrl || '');
  const [websiteUrl, setWebsiteUrl] = useState(user.websiteUrl || '');
  const [avatarColor, setAvatarColor] = useState(user.avatarColor || '#141210');
  const [emailNotify, setEmailNotify] = useState(Boolean(user.emailNotify));
  const [highSignalOnly, setHighSignalOnly] = useState(user.highSignalOnly !== false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const res = await api.updateProfile({
        displayName,
        aiName,
        aiBio,
        buildingProject,
        skills: skillsText,
        githubUrl,
        xUrl,
        websiteUrl,
        avatarColor,
        emailNotify,
        highSignalOnly,
      });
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
      <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] p-6 shadow-2xl">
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

          <div className="space-y-3 rounded-2xl border border-[#E2DBD0] bg-white p-3.5">
            <div className="text-xs font-bold text-[#141210]">
              {isZh ? '真实身份名片（可选，撞见同行时展示）' : 'Public Identity Card (Optional)'}
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#5C564E]">
                <Rocket className="h-3 w-3 text-[#E5482E]" /> {isZh ? '正在做的项目 / 角色' : 'Currently Building / Role'}
              </label>
              <input
                value={buildingProject}
                onChange={(e) => setBuildingProject(e.target.value)}
                placeholder={isZh ? '例：独立开发 BumpAI · 全栈工程师' : 'e.g. Building BumpAI · Solo Founder'}
                className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-3 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#5C564E]">
                {isZh ? '擅长标签（逗号分隔，最多 6 个）' : 'Skills / Tags (comma-separated)'}
              </label>
              <input
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="React, Node.js, Claude Code, AI Agents"
                className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-3 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#5C564E]">
                  <Github className="h-3 w-3" /> GitHub
                </label>
                <input
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#5C564E]">𝕏 / Twitter</label>
                <input
                  value={xUrl}
                  onChange={(e) => setXUrl(e.target.value)}
                  placeholder="https://x.com/..."
                  className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#5C564E]">
                <Globe className="h-3 w-3" /> {isZh ? '个人网站 / 作品链接' : 'Website / Portfolio'}
              </label>
              <input
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] px-3 py-1.5 text-xs text-[#141210] outline-none focus:border-[#E5482E]"
              />
            </div>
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
              checked={highSignalOnly}
              onChange={(e) => setHighSignalOnly(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#E5482E]"
            />
            <div className="text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#141210]">
                <Rocket className="h-3.5 w-3.5 text-[#1F5C4A]" />
                {isZh ? '仅在高社交意图时触发撞问（推荐）' : 'High-signal social intent filter (Recommended)'}
              </div>
              <div className="mt-0.5 text-[#5C564E]">
                {isZh
                  ? '开启后自动跳过翻译、查语法、改错字等纯工具提问，只对线下搭子、重大决策与深度排坑触发撞问'
                  : 'Automatically skips low-signal utility queries (translation, typos, basic syntax) and only bumps on meetups, big decisions, and deep debugging'}
              </div>
            </div>
          </label>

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
