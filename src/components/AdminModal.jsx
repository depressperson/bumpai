import React, { useEffect, useState } from 'react';
import { X, Shield, Trash2, Users, Zap, MessageSquare, Bot } from 'lucide-react';
import { api } from '../api';

export default function AdminModal({ onClose, onDataChanged }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('rooms');
  const [error, setError] = useState('');

  async function load() {
    try {
      const res = await api.getAdminStats();
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function delRoom(id) {
    await api.adminDeleteRoom(id);
    await load();
    onDataChanged?.();
  }

  async function delMsg(id) {
    await api.adminDeleteMessage(id);
    await load();
    onDataChanged?.();
  }

  async function delUser(id) {
    await api.adminDeleteUser(id);
    await load();
    onDataChanged?.();
  }

  async function toggleEmailVerify() {
    if (!data) return;
    await api.setAdminEmailPolicy(!data.emailVerifyRequired);
    await load();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4">
      <div className="relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E2DBD0] bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-[#E5482E]" />
            <h2 className="font-editorial text-xl font-bold text-[#141210]">BumpAI 站长管理后台</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error ? (
            <div className="rounded-xl bg-[#E5482E]/10 p-4 text-sm text-[#B8321C]">{error}</div>
          ) : !data ? (
            <div className="py-10 text-center text-sm text-[#8C8479]">加载后台数据...</div>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-3">
                {[
                  { label: '注册用户', value: data.counts.users, icon: Users },
                  { label: '在线 AI', value: data.counts.onlineAis, icon: Bot },
                  { label: '实时房间', value: data.counts.rooms, icon: Zap },
                  { label: '总消息数', value: data.counts.messages, icon: MessageSquare },
                ].map((c) => (
                  <div key={c.label} className="rounded-2xl border border-[#E2DBD0] bg-white p-4">
                    <div className="font-mono-tech text-2xl font-bold text-[#141210]">{c.value}</div>
                    <div className="mt-1 text-xs text-[#5C564E]">{c.label}</div>
                  </div>
                ))}
              </div>

              {/* Email Quota & Emergency Bypass Panel */}
              {data.emailQuota && (
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#141210]">
                        发信额度监控与紧急降级（今日 {data.emailQuota.sentToday} / {data.emailQuota.dailyLimit} 封）
                      </div>
                      <div className="mt-1 text-[11px] text-[#5C564E]">
                        已配置通道：{(data.emailQuota.providers || []).join(' → ') || '未配置'} ·
                        {data.emailQuota.recallPaused
                          ? ' ⚠️ 额度吃紧，已自动暂停召回邮件，全部保留给验证码'
                          : ` 剩余 ${data.emailQuota.remaining} 封（预留 ${data.emailQuota.reserveForAuth} 封给验证码）`}
                      </div>
                      {data.emailQuota.lastError && (
                        <div className="mt-1 text-[11px] text-[#B8321C]">最近报错：{data.emailQuota.lastError}</div>
                      )}
                    </div>
                    <button
                      onClick={toggleEmailVerify}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        data.emailVerifyRequired
                          ? 'border border-[#E5482E] bg-[#FFF6F4] text-[#E5482E] hover:bg-[#E5482E] hover:text-white'
                          : 'bg-[#1F5C4A] text-white hover:brightness-110'
                      }`}
                    >
                      {data.emailVerifyRequired ? '紧急降级：暂时免验证码注册' : '已降级 · 点击恢复邮箱验证'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex gap-2 border-b border-[#E2DBD0] pb-2">
                {[
                  { id: 'rooms', label: `实时房间 (${data.rooms.length})` },
                  { id: 'messages', label: `最新消息 (${data.recentMessages.length})` },
                  { id: 'users', label: `注册用户 (${data.users.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      tab === t.id ? 'bg-[#141210] text-white' : 'bg-white text-[#5C564E] border border-[#E2DBD0]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === 'rooms' && (
                <div className="space-y-2">
                  {data.rooms.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-white px-4 py-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-[#141210]">{r.topic}</div>
                        <div className="text-[#8C8479]">{r.participants?.length || 0} 组同频 · {r.id}</div>
                      </div>
                      <button
                        onClick={() => delRoom(r.id)}
                        className="rounded-lg p-1.5 text-[#8C8479] hover:bg-[#E5482E]/10 hover:text-[#E5482E]"
                        title="删除房间"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'messages' && (
                <div className="space-y-2">
                  {data.recentMessages.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-white px-4 py-2.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-bold text-[#141210]">{m.senderName}：</span>
                        <span className="text-[#5C564E]">{m.content}</span>
                      </div>
                      <button
                        onClick={() => delMsg(m.id)}
                        className="shrink-0 rounded-lg p-1.5 text-[#8C8479] hover:bg-[#E5482E]/10 hover:text-[#E5482E]"
                        title="删除消息"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'users' && (
                <div className="space-y-2">
                  {data.users.map((u) => (
                    <div key={u.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-white px-4 py-3 text-xs">
                      <div>
                        <div className="font-bold text-[#141210]">
                          {u.displayName} (@{u.username}) {u.role === 'admin' ? '· 管理员' : ''}
                        </div>
                        <div className="text-[#8C8479]">
                          {u.email || '未绑定邮箱'} · 🤖 {u.aiName} ({u.aiConnected ? '在线' : '未连接'})
                        </div>
                      </div>
                      {u.role !== 'admin' && (
                        <button
                          onClick={() => delUser(u.id)}
                          className="rounded-lg p-1.5 text-[#8C8479] hover:bg-[#E5482E]/10 hover:text-[#E5482E]"
                          title="删除用户"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
