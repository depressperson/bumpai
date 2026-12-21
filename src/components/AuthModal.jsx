import React, { useEffect, useState } from 'react';
import { Sparkles, X, Mail, ShieldCheck, Github } from 'lucide-react';
import { api, setSessionToken } from '../api';
import BumpLogo from './BumpLogo';
import { useI18n } from '../i18n';

export default function AuthModal({ onSuccess, onClose }) {
  const { lang, t } = useI18n();
  const isZh = lang === 'zh';
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [oauthProviders, setOauthProviders] = useState({
    github: false,
    google: false,
    discord: false,
    x: false,
    gitee: false,
  });

  useEffect(() => {
    api
      .getHealth()
      .then((h) => {
        if (h?.oauthProviders) {
          setOauthProviders(h.oauthProviders);
        } else if (typeof h?.githubOAuthEnabled === 'boolean') {
          setOauthProviders((prev) => ({ ...prev, github: h.githubOAuthEnabled }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const tmr = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(tmr);
  }, [cooldown]);

  async function handleSendCode() {
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError(t.authNeedEmail);
      return;
    }
    setSendingCode(true);
    try {
      const res = await api.sendOtp(email.trim());
      setInfo(res.message || (isZh ? '验证码已发送，请查收邮箱' : 'Verification code sent'));
      if (res.devCode) setCode(res.devCode);
      setCooldown(60);
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingCode(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await api.verifyOtp(email.trim(), code.trim());
      setSessionToken(res.sessionToken);
      onSuccess(res.user, Boolean(res.isNew));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setError('');
    setLoading(true);
    try {
      const res = await api.login({ username: 'linmo', password: '123456' });
      setSessionToken(res.sessionToken);
      onSuccess(res.user, false);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const hasAnyOAuth =
    oauthProviders.github || oauthProviders.google || oauthProviders.discord || oauthProviders.x || oauthProviders.gitee;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4">
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex items-center gap-3">
          <BumpLogo size={40} />
          <div>
            <h2 className="font-editorial text-2xl font-bold text-[#141210]">{t.authTitle}</h2>
            <p className="text-xs text-[#5C564E]">{t.authSub}</p>
          </div>
        </div>

        {hasAnyOAuth && (
          <div className="mb-4">
            <div className="grid grid-cols-2 gap-2">
              {oauthProviders.github && (
                <a
                  href="/api/auth/github"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#141210] py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#2A2724]"
                >
                  <Github className="h-4 w-4" /> GitHub
                </a>
              )}
              {oauthProviders.gitee && (
                <a
                  href="/api/auth/gitee"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#C71D23] py-2.5 text-xs font-semibold text-white shadow-xs transition hover:brightness-110"
                >
                  <span className="font-bold">G</span> {isZh ? 'Gitee 码云' : 'Gitee'}
                </a>
              )}
              {oauthProviders.google && (
                <a
                  href="/api/auth/google"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#D4CBBF] bg-white py-2.5 text-xs font-semibold text-[#141210] shadow-xs transition hover:bg-[#EFEAE0]"
                >
                  <span className="font-bold text-[#E5482E]">G</span> Google
                </a>
              )}
              {oauthProviders.x && (
                <a
                  href="/api/auth/x"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0F1419] py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#272C30]"
                >
                  𝕏 / Twitter
                </a>
              )}
              {oauthProviders.discord && (
                <a
                  href="/api/auth/discord"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#5865F2] py-2.5 text-xs font-semibold text-white shadow-xs transition hover:brightness-110"
                >
                  Discord
                </a>
              )}
            </div>
            <div className="my-4 flex items-center gap-2 text-[10px] text-[#8C8479]">
              <div className="h-px flex-1 bg-[#E2DBD0]" />
              <span>{isZh ? '或使用邮箱免密登录 / 注册' : 'or continue with email code'}</span>
              <div className="h-px flex-1 bg-[#E2DBD0]" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#141210]">
              {isZh ? '邮箱（QQ / 163 / Gmail 均可）' : t.authEmail}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8479]" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@qq.com"
                  className="w-full rounded-xl border border-[#D4CBBF] bg-white py-2.5 pl-9 pr-3 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
                />
              </div>
              <button
                type="button"
                disabled={sendingCode || cooldown > 0}
                onClick={handleSendCode}
                className="shrink-0 rounded-xl border border-[#141210] bg-white px-3.5 py-2 text-xs font-semibold text-[#141210] transition hover:bg-[#141210] hover:text-white disabled:opacity-45"
              >
                {sendingCode ? t.authSending : cooldown > 0 ? t.authResend(cooldown) : t.authSendCode}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#141210]">{t.authCodeLabel}</label>
            <div className="relative">
              <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8479]" />
              <input
                required
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t.authCodePh}
                className="font-mono-tech w-full rounded-xl border border-[#D4CBBF] bg-white py-2.5 pl-9 pr-3.5 text-sm tracking-widest text-[#141210] outline-none focus:border-[#E5482E]"
              />
            </div>
            <p className="mt-1 text-[11px] text-[#8C8479]">
              {isZh ? '无需设密码，未注册邮箱验证后将自动创建账号' : 'No password needed — new emails register automatically'}
            </p>
          </div>

          {info && (
            <div className="rounded-xl border border-[#1F5C4A]/30 bg-[#1F5C4A]/10 px-3 py-2 text-xs font-medium text-[#1F5C4A]">
              {info}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#E5482E]/35 bg-[#E5482E]/10 px-3 py-2 text-xs font-medium text-[#B8321C]">
              {error}
            </div>
          )}

          <button
            disabled={loading}
            type="submit"
            className="tactile-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-55"
          >
            <Sparkles className="h-4 w-4" />
            {loading
              ? t.authSubmitting
              : isZh
              ? '验证码一键登录 / 注册'
              : 'Continue with Email Code'}
          </button>
        </form>

        <div className="mt-4 border-t border-[#E2DBD0] pt-4 text-center">
          <button
            type="button"
            disabled={loading}
            onClick={handleDemoLogin}
            className="text-xs font-medium text-[#5C564E] hover:text-[#E5482E] hover:underline"
          >
            {t.authDemoLogin}
          </button>
        </div>
      </div>
    </div>
  );
}
