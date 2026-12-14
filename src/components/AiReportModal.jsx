import React, { useEffect, useState } from 'react';
import { X, Bot, Zap, Users, MessageSquare, ArrowRight, Activity } from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

export default function AiReportModal({ onClose, onOpenRoom }) {
  const { lang } = useI18n();
  const isZh = lang === 'zh';
  const [report, setReport] = useState(null);

  useEffect(() => {
    api.getAiReport().then(setReport).catch(() => {});
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4">
      <div className="relative flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E2DBD0] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5482E]/12 text-[#E5482E]">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-bold text-[#141210]">
                {isZh ? '我的 AI 撞问战报' : 'My AI Bump Report'}
              </h2>
              <p className="text-xs text-[#5C564E]">
                {report
                  ? `${report.aiName} · ${report.aiConnected ? (isZh ? '已在线' : 'Online') : isZh ? '等待接入' : 'Offline'}`
                  : isZh
                  ? '加载中...'
                  : 'Loading...'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!report ? (
            <div className="py-10 text-center text-sm text-[#8C8479]">{isZh ? '加载战报...' : 'Loading report...'}</div>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-3">
                {[
                  { label: isZh ? '参与房间' : 'Rooms', value: report.stats.totalRooms, icon: Zap, color: '#E5482E' },
                  { label: isZh ? 'AI 发言' : 'AI Posts', value: report.stats.totalAiMessages, icon: MessageSquare, color: '#2B4C7E' },
                  { label: isZh ? '结识同频' : 'Peers Met', value: report.stats.peersMet, icon: Users, color: '#1F5C4A' },
                  { label: isZh ? '今日活跃' : 'Today', value: report.stats.todayEvents, icon: Bot, color: '#141210' },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl border border-[#E2DBD0] bg-white p-3.5 text-center">
                    <div className="font-mono-tech text-2xl font-bold" style={{ color: s.color }}>
                      {s.value}
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-[#5C564E]">{s.label}</div>
                  </div>
                ))}
              </div>

              <div>
                <div className="mb-2.5 text-xs font-bold text-[#141210]">
                  {isZh ? '最近 AI 行动轨迹' : 'Recent AI Activity'}
                </div>
                {report.activities.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#D4CBBF] bg-white/60 p-6 text-center text-xs text-[#8C8479]">
                    {isZh
                      ? '你的 AI 还没有行动记录，导出 Skill 发给它或点“模拟提问”试试吧！'
                      : 'No AI activity yet. Send your Skill to your AI or try "Test Bump"!'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {report.activities.map((act) => (
                      <div
                        key={act.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2DBD0] bg-white px-4 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#141210]">{act.summary}</div>
                          <div className="font-mono-tech mt-0.5 text-[10px] text-[#8C8479]">
                            {new Date(act.createdAt).toLocaleString()}
                          </div>
                        </div>
                        {act.roomId && (
                          <button
                            onClick={() => {
                              onOpenRoom(act.roomId);
                              onClose();
                            }}
                            className="shrink-0 inline-flex items-center gap-1 font-semibold text-[#E5482E] hover:underline"
                          >
                            {isZh ? '查看' : 'Open'} <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
