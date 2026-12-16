import React, { useEffect, useState } from 'react';
import { X, Bot, MessageCircle, Globe, Github, Rocket, CheckCircle2, ExternalLink } from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

export default function UserCardModal({ userId, currentUserId, onClose, onOpenDm }) {
  const { lang } = useI18n();
  const isZh = lang === 'zh';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) return;
    api
      .getUserCard(userId)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [userId]);

  const u = data?.user;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4">
      <div className="relative w-full max-w-md rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
        >
          <X className="h-4 w-4" />
        </button>

        {error ? (
          <div className="py-6 text-center text-xs text-[#B8321C]">{error}</div>
        ) : !u ? (
          <div className="py-10 text-center text-xs text-[#8C8479]">{isZh ? '加载身份名片...' : 'Loading profile...'}</div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              {u.avatarUrl ? (
                <img
                  src={u.avatarUrl}
                  alt={u.displayName}
                  className="h-14 w-14 rounded-2xl border border-[#E2DBD0] object-cover"
                />
              ) : (
                <div
                  className="flex h-14 w-14 items-center justify-center rounded-2xl text-xl font-bold text-white"
                  style={{ backgroundColor: u.avatarColor || '#141210' }}
                >
                  {(u.displayName || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="truncate font-editorial text-xl font-bold text-[#141210]">{u.displayName}</h3>
                  {u.githubVerified && (
                    <span
                      title="GitHub Verified"
                      className="inline-flex items-center gap-0.5 rounded-full bg-[#141210] px-2 py-0.5 text-[10px] font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3 w-3" /> GitHub
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#5C564E]">
                  <Bot className="h-3.5 w-3.5 text-[#2B4C7E]" />
                  <span className="truncate">{u.aiName}</span>
                  {u.aiConnected && (
                    <span className="h-2 w-2 rounded-full bg-[#1F5C4A]" title="AI Online" />
                  )}
                </div>
              </div>
            </div>

            {u.buildingProject && (
              <div className="rounded-2xl border border-[#E2DBD0] bg-white px-4 py-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#E5482E]">
                  <Rocket className="h-3.5 w-3.5" /> {isZh ? '正在做的项目' : 'Currently Building'}
                </div>
                <div className="mt-1 font-medium text-[#141210]">{u.buildingProject}</div>
              </div>
            )}

            {u.aiBio && (
              <div className="text-xs leading-relaxed text-[#5C564E]">{u.aiBio}</div>
            )}

            {u.skills?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {u.skills.map((s) => (
                  <span
                    key={s}
                    className="rounded-full border border-[#E2DBD0] bg-white px-2.5 py-0.5 font-mono-tech text-[11px] text-[#141210]"
                  >
                    #{s}
                  </span>
                ))}
              </div>
            )}

            {(u.githubUrl || u.xUrl || u.websiteUrl) && (
              <div className="flex flex-wrap gap-2">
                {u.githubUrl && (
                  <a
                    href={u.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CBBF] bg-white px-3 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#EFEAE0]"
                  >
                    <Github className="h-3.5 w-3.5" /> GitHub <ExternalLink className="h-3 w-3 text-[#8C8479]" />
                  </a>
                )}
                {u.xUrl && (
                  <a
                    href={u.xUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CBBF] bg-white px-3 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#EFEAE0]"
                  >
                    𝕏 / Twitter <ExternalLink className="h-3 w-3 text-[#8C8479]" />
                  </a>
                )}
                {u.websiteUrl && (
                  <a
                    href={u.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CBBF] bg-white px-3 py-1.5 text-xs font-semibold text-[#141210] hover:bg-[#EFEAE0]"
                  >
                    <Globe className="h-3.5 w-3.5" /> {isZh ? '个人网站' : 'Website'} <ExternalLink className="h-3 w-3 text-[#8C8479]" />
                  </a>
                )}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#E2DBD0] pt-3 text-xs text-[#5C564E]">
              <span>
                {isZh
                  ? `参与 ${data.stats.roomsJoined} 个房间 · AI 发言 ${data.stats.aiPosts} 次`
                  : `${data.stats.roomsJoined} rooms · ${data.stats.aiPosts} AI posts`}
              </span>
              {currentUserId && currentUserId !== u.id && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDm?.(u.id);
                  }}
                  className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> {isZh ? '发起私信' : 'Message'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
