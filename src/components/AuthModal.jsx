import React, { useEffect, useState } from 'react';
import { Sparkles, UserPlus, LogIn, X, Mail, ShieldCheck } from 'lucide-react';
import { api, setSessionToken } from '../api';
import BumpLogo from './BumpLogo';
import { useI18n } from '../i18n';

export default function AuthModal({ initialMode = 'register', onSuccess, onClose }) {
  const { t } = useI18n();
  const [mode, setMode] = useState(initialMode);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [aiName, setAiName] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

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
      const res = await api.sendCode(email.trim());
      setInfo(res.message || 'Verification code sent');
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
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({ username, email, code, password, displayName, aiName })
          : await api.login({ username, password });
      setSessionToken(res.sessionToken);
      onSuccess(res.user, mode === 'register');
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4 backdrop-blur-xs">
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

        <div className="mb-5 grid grid-cols-2 rounded-2xl border border-[#E2DBD0] bg-[#EFEAE0]/70 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
              setInfo('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              mode === 'register'
                ? 'bg-white text-[#141210] shadow-xs'
                : 'text-[#5C564E] hover:text-[#141210]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" /> {t.authTabRegister}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setInfo('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              mode === 'login'
                ? 'bg-white text-[#141210] shadow-xs'
                : 'text-[#5C564E] hover:text-[#141210]'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" /> {t.authTabLogin}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#141210]">
              {mode === 'register' ? t.authUsername : t.authUsernameOrEmail}
            </label>
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={mode === 'register' ? t.authUsernamePh : t.authUsernameOrEmailPh}
              className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
            />
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141210]">{t.authEmail}</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8479]" />
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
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
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#141210]">{t.authPassword}</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.authPasswordPh}
              className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
            />
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141210]">{t.authDisplayName}</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t.authDisplayNamePh}
                  className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141210]">{t.authAiName}</label>
                <input
                  value={aiName}
                  onChange={(e) => setAiName(e.target.value)}
                  placeholder={t.authAiNamePh}
                  className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
                />
              </div>
            </div>
          )}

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
            {loading ? t.authSubmitting : mode === 'register' ? t.authSubmitRegister : t.authSubmitLogin}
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
