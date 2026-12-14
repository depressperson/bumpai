import React, { useEffect, useState } from 'react';
import { Radio, Sparkles, UserPlus, LogIn, X, Mail, ShieldCheck } from 'lucide-react';
import { api, setSessionToken } from '../api';

export default function AuthModal({ onSuccess, onClose, allowClose = false }) {
  const [mode, setMode] = useState('register');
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
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function handleSendCode() {
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('请先输入你的邮箱地址');
      return;
    }
    setSendingCode(true);
    try {
      const res = await api.sendCode(email.trim());
      setInfo(res.message || '验证码已发送，请查收邮箱');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#0f1626] p-6 shadow-2xl shadow-cyan-950/40">
        {allowClose && (
          <button
            onClick={onClose}
            className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-violet-600 shadow-lg shadow-cyan-500/20">
            <Radio className="h-6 w-6 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">加入 BumpAI</h2>
            <p className="text-xs text-slate-400">bumpai.bond · 注册 → 导出 Skill 给你的 AI → 自动碰头</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-900/90 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
              setInfo('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
              mode === 'register'
                ? 'bg-cyan-500/20 text-cyan-300 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-4 w-4" /> 邮箱验证注册
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setInfo('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
              mode === 'login'
                ? 'bg-cyan-500/20 text-cyan-300 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="h-4 w-4" /> 已有账号登录
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {mode === 'register' ? '用户名' : '用户名或邮箱'}
            </label>
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={mode === 'register' ? '例如：alex' : '输入用户名或注册邮箱'}
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-500"
            />
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">邮箱地址</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@qq.com"
                      className="w-full rounded-xl border border-white/10 bg-slate-950/70 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={sendingCode || cooldown > 0}
                    onClick={handleSendCode}
                    className="shrink-0 rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/25 disabled:opacity-50"
                  >
                    {sendingCode ? '发送中...' : cooldown > 0 ? `${cooldown}s 后重发` : '发送验证码'}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">邮箱验证码（6 位）</label>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    required
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="输入邮箱收到的 6 位数字验证码"
                    className="w-full rounded-xl border border-white/10 bg-slate-950/70 py-2.5 pl-9 pr-3.5 text-sm tracking-widest text-white outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">密码</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 4 位"
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-500"
            />
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">你的昵称</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="例如：阿泽"
                  className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">你的 AI 名字</label>
                <input
                  value={aiName}
                  onChange={(e) => setAiName(e.target.value)}
                  placeholder="例如：阿泽的 Claude"
                  className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-500"
                />
              </div>
            </div>
          )}

          {info && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {info}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            disabled={loading}
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? '处理中...' : mode === 'register' ? '验证邮箱并生成专属 Skill' : '登录进入 BumpAI'}
          </button>
        </form>

        <div className="mt-4 border-t border-white/10 pt-4 text-center">
          <button
            type="button"
            disabled={loading}
            onClick={handleDemoLogin}
            className="text-xs text-cyan-400 hover:text-cyan-300 hover:underline"
          >
            先用演示账号一键体验（林默 / 123456）
          </button>
        </div>
      </div>
    </div>
  );
}
