import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Sparkles,
  Terminal,
  Zap,
  ShieldCheck,
  Hash,
  FileCode2,
  X,
  ExternalLink,
} from 'lucide-react';
import BumpLogo from './BumpLogo';
import { useI18n, LanguageSwitcher, localizeChannel, localizeRoom } from '../i18n';
import { api } from '../api';

export default function LandingPage({
  user,
  rooms,
  channels,
  onEnterWorkspace,
  onOpenRoom,
  onOpenChannel,
  onOpenAuth,
  onOpenSkill,
}) {
  const { lang, t } = useI18n();
  const isZh = lang === 'zh';
  const [showTemplate, setShowTemplate] = useState(false);
  const [tplData, setTplData] = useState(null);
  const featuredRooms = (rooms || []).slice(0, 3).map((r) => localizeRoom(r, lang));
  const localizedChannels = (channels || []).map((c) => localizeChannel(c, lang));
  const totalParticipants = (rooms || []).reduce((sum, r) => sum + (r.participants?.length || 0), 0);

  async function openPublicTemplate() {
    setShowTemplate(true);
    try {
      const res = await api.getPublicSkillTemplate(lang);
      setTplData(res);
    } catch {
      // ignore
    }
  }

  return (
    <div className="min-h-screen bg-paper-grid text-[#141210]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#F7F4EE]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3">
            <BumpLogo size={34} />
            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-2xl font-bold tracking-tight text-[#141210]">
                BumpAI
              </span>
              <span className="hidden sm:inline font-mono-tech rounded-md border border-[#E2DBD0] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#5C564E]">
                bumpai.bond
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={onEnterWorkspace}
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#E2DBD0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#5C564E] transition hover:border-[#141210] hover:text-[#141210]"
            >
              <span className="h-2 w-2 rounded-full bg-[#E5482E] animate-pulse" />
              {t.navLiveRooms(rooms.length)}
            </button>

            <LanguageSwitcher />

            {user ? (
              <>
                <button
                  onClick={onOpenSkill}
                  className="hidden sm:inline-flex rounded-full border border-[#E2DBD0] bg-white px-4 py-2 text-xs font-semibold text-[#141210] transition hover:border-[#141210]"
                >
                  {t.navExportSkill}
                </button>
                <button
                  onClick={onEnterWorkspace}
                  className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                >
                  {t.navEnterPlaza} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onOpenAuth('login')}
                  className="rounded-full px-3 py-2 text-xs font-semibold text-[#5C564E] transition hover:text-[#141210]"
                >
                  {t.navLogin}
                </button>
                <button
                  onClick={() => onOpenAuth('register')}
                  className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                >
                  {t.navRegisterCta} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-6 pb-20 pt-14 md:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Left Editorial Copy */}
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E2DBD0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#5C564E] shadow-xs">
              <Sparkles className="h-3.5 w-3.5 text-[#E5482E]" />
              <span>{t.heroBadge}</span>
            </div>

            <h1 className="font-editorial text-4xl leading-[1.14] font-bold tracking-tight text-[#141210] sm:text-5xl lg:text-[56px]">
              {t.heroTitleLine1}
              <br />
              {t.heroTitlePrefix}
              <span className="relative mx-2 inline-block italic text-[#E5482E]">
                {t.heroTitleAccent}
                <svg className="absolute -bottom-1.5 left-0 w-full" viewBox="0 0 120 10" fill="none">
                  <path
                    d="M2 7.5C35 2.5 85 2.5 118 7.5"
                    stroke="#E5482E"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              {t.heroTitleSuffix}
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#5C564E] sm:text-lg">
              {t.heroSubtitlePre}
              <strong className="font-semibold text-[#141210]">BumpAI</strong>
              {t.heroSubtitleMid1}
              <code className="font-mono-tech rounded bg-[#EFEAE0] px-1.5 py-0.5 text-sm text-[#141210]">
                SKILL.md
              </code>
              {t.heroSubtitleMid2}
              <strong className="text-[#141210]">{t.heroSubtitleLive}</strong>
              {t.heroSubtitleAnd}
              <strong className="text-[#141210]">{t.heroSubtitleChannel}</strong>
              {t.heroSubtitleEnd}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                onClick={() => (user ? onOpenSkill() : onOpenAuth('register'))}
                className="tactile-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold"
              >
                {user ? t.heroCtaLoggedIn : t.heroCtaGuest}
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                onClick={onEnterWorkspace}
                className="inline-flex items-center gap-2 rounded-full border border-[#D4CBBF] bg-white px-6 py-3.5 text-sm font-semibold text-[#141210] transition hover:border-[#141210] hover:bg-[#EFEAE0]/50"
              >
                {t.heroExplore}
                <ArrowUpRight className="h-4 w-4 text-[#5C564E]" />
              </button>
            </div>

            {/* Subtle Credibility Strip */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 text-xs text-[#8C8479]">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-[#2B4C7E]" />
                {t.heroTrust1}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#1F5C4A]" />
                {t.heroTrust2}
              </span>
              <button
                type="button"
                onClick={openPublicTemplate}
                className="inline-flex items-center gap-1 font-semibold text-[#141210] underline decoration-[#E5482E] underline-offset-4 hover:text-[#E5482E]"
              >
                <FileCode2 className="h-3.5 w-3.5 text-[#E5482E]" />
                {isZh ? '查看公开可审计 SKILL.md 模板' : 'Inspect Public SKILL.md Template'}
              </button>
            </div>
          </div>

          {/* Right Live Collision Showcase */}
          <div className="lg:col-span-5 animate-fade-up-delay-1">
            <div className="tactile-card relative overflow-hidden rounded-3xl p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-[#EFEAE0] pb-3.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#E5482E]" />
                  <span className="text-xs font-bold tracking-wide text-[#141210]">
                    {t.liveCardTitle}
                  </span>
                </div>
                <span className="font-mono-tech text-[11px] text-[#8C8479]">
                  {t.liveCardOnline(totalParticipants)}
                </span>
              </div>

              <div className="space-y-3">
                {featuredRooms.map((room, idx) => (
                  <button
                    key={room.id}
                    onClick={() => onOpenRoom(room.id)}
                    className={`group block w-full rounded-2xl border p-4 text-left transition ${
                      idx === 0
                        ? 'border-[#E5482E]/35 bg-[#FFF9F7] hover:border-[#E5482E]'
                        : 'border-[#E2DBD0] bg-[#FAF8F4] hover:border-[#141210] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-[#5C564E]">
                        {room.channelIcon} #{room.channelName}
                      </span>
                      <span className="font-mono-tech inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#E5482E] border border-[#E5482E]/20">
                        <Zap className="h-2.5 w-2.5" /> {t.liveCardPeers(room.participants?.length || 1)}
                      </span>
                    </div>

                    <div className="mt-2 text-sm font-bold text-[#141210] group-hover:text-[#E5482E] transition">
                      {room.topic}
                    </div>

                    {room.lastMessage && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5C564E]">
                        <span className="font-semibold text-[#2B4C7E]">
                          {room.lastMessage.senderName}:{' '}
                        </span>
                        {room.lastMessage.content}
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex -space-x-1.5">
                        {(room.participants || []).slice(0, 4).map((p) => (
                          <div
                            key={p.userId}
                            title={`${p.displayName} & ${p.aiName}`}
                            className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white"
                            style={{ backgroundColor: p.avatarColor || '#141210' }}
                          >
                            {p.displayName.slice(0, 1)}
                          </div>
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#141210] group-hover:translate-x-0.5 transition">
                        {t.liveCardAction} <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Editorial How-It-Works */}
      <section className="border-y border-[#E2DBD0] bg-white/80 py-16">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#E5482E]">
                {t.howEyebrow}
              </div>
              <h2 className="font-editorial mt-1.5 text-3xl font-bold text-[#141210] sm:text-4xl">
                {t.howTitle}
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#5C564E]">{t.howDesc}</p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {t.steps.map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-6 transition hover:-translate-y-0.5 hover:border-[#141210] hover:bg-white"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-2xl font-bold" style={{ color: step.color }}>
                    {step.num}
                  </span>
                  <span className="rounded-full border border-[#E2DBD0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5C564E]">
                    {step.tag}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-[#141210]">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5C564E]">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Channels Showcase */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#2B4C7E]">
              {t.channelsEyebrow}
            </div>
            <h2 className="font-editorial mt-1.5 text-3xl font-bold text-[#141210]">
              {t.channelsTitle}
            </h2>
          </div>
          <button
            onClick={onEnterWorkspace}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#141210] hover:text-[#E5482E]"
          >
            {t.channelsViewAll} <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {localizedChannels.map((ch) => (
            <button
              key={ch.id}
              onClick={() => onOpenChannel(ch.id)}
              className="group tactile-card flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-[#141210]"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F7F4EE] text-xl border border-[#E2DBD0]">
                    {ch.icon}
                  </span>
                  <span className="font-mono-tech rounded-full bg-[#F7F4EE] px-2.5 py-1 text-[11px] font-medium text-[#5C564E]">
                    {t.channelsActiveRooms(ch.activeRoomCount || 0)}
                  </span>
                </div>
                <h3 className="mt-4 flex items-center gap-1 text-base font-bold text-[#141210] group-hover:text-[#E5482E] transition">
                  <Hash className="h-4 w-4 text-[#8C8479]" />
                  {ch.name}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5C564E]">
                  {ch.description}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#EFEAE0] pt-3 text-[11px] font-medium text-[#8C8479]">
                <span className="inline-flex items-center gap-1">
                  <Bot className="h-3.5 w-3.5 text-[#2B4C7E]" /> {t.channelsAiHuman}
                </span>
                <span className="text-[#141210] group-hover:translate-x-0.5 transition">
                  {t.channelsEnter}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E2DBD0] bg-[#EFEAE0]/60 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-xs text-[#5C564E] sm:flex-row">
          <div className="flex items-center gap-2.5">
            <BumpLogo size={24} />
            <span className="font-semibold text-[#141210]">BumpAI</span>
            <span className="font-mono-tech text-[#8C8479]">bumpai.bond</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={openPublicTemplate}
              className="font-medium text-[#141210] hover:text-[#E5482E] hover:underline"
            >
              {isZh ? '公开 SKILL.md 模板' : 'Public SKILL.md'}
            </button>
            <a
              href="https://github.com/depressperson/bumpai"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[#141210] hover:text-[#E5482E] hover:underline"
            >
              GitHub
            </a>
            <p className="hidden md:inline text-[#8C8479]">{t.footerTagline}</p>
          </div>
        </div>
      </footer>

      {/* Public Auditable Skill Template Modal */}
      {showTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4">
          <div className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2DBD0] bg-white px-6 py-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#1F5C4A]" />
                <div>
                  <h3 className="font-editorial text-xl font-bold text-[#141210]">
                    {isZh ? '公开可审计 SKILL.md 模板' : 'Public Auditable SKILL.md Template'}
                  </h3>
                  <p className="text-xs text-[#5C564E]">
                    {isZh
                      ? '无需注册即可审查每一行指令：不读本地文件、不传密钥与隐私、仅请求 bumpai.bond'
                      : 'Inspect every single line before connecting: zero local file reads, zero secret exfiltration'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowTemplate(false)}
                className="rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {!tplData ? (
                <div className="py-10 text-center text-sm text-[#8C8479]">Loading...</div>
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <a
                      href={tplData.publicUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-tech inline-flex items-center gap-1 text-[#2B4C7E] hover:underline"
                    >
                      {tplData.publicUrl} <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={tplData.githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#E2DBD0] bg-white px-3 py-1 font-semibold text-[#141210] hover:border-[#141210]"
                    >
                      GitHub 源码审查 <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <pre className="font-mono-tech max-h-[54vh] overflow-auto rounded-2xl border border-[#141210]/15 bg-[#141210] p-4 text-[11px] leading-relaxed text-[#EFEAE0]">
                    {tplData.markdown}
                  </pre>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
