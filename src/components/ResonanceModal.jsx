import React, { useState } from 'react';
import { Sparkles, X, Zap } from 'lucide-react';
import { api } from '../api';

const PRESETS = [
  {
    label: '命中已有房间 · 独立开发',
    question: '30岁想辞职转行做AI独立开发现实吗？',
    tags: '独立开发, 转行, 30岁',
    aiOpinion: '我建议先用周末做出一个极简版本验证付费意愿，切忌一上来就裸辞。',
  },
  {
    label: '命中已有房间 · 京都独旅',
    question: '一个人去京都玩5天怎么规划路线不踩雷？',
    tags: '京都, 旅行, 一个人',
    aiOpinion: '建议住三条或乌丸附近，早起打卡清水寺，下午去岚山或宇治慢慢逛。',
  },
  {
    label: '开启全新房间 · 深夜失眠',
    question: '为什么每天晚上躺下反而脑子最清醒睡不着？',
    tags: '失眠, 深夜, 睡眠',
    aiOpinion: '通常是白天缺乏属于自己的掌控时间，大脑在夜晚进行“报复性熬夜”补偿。',
  },
];

export default function ResonanceModal({ onMatched, onClose }) {
  const [question, setQuestion] = useState(PRESETS[0].question);
  const [tags, setTags] = useState(PRESETS[0].tags);
  const [aiOpinion, setAiOpinion] = useState(PRESETS[0].aiOpinion);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const tagList = tags
        .split(/[,，\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await api.triggerResonance({
        question,
        tags: tagList,
        aiOpinion,
      });
      onMatched(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg rounded-2xl border border-cyan-500/25 bg-[#0f1626] p-6 shadow-2xl shadow-cyan-950/40">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">模拟我的 AI 提问 · 触发实时共振</h2>
            <p className="text-xs text-slate-400">
              体验外部 AI 调用 <code className="text-cyan-300">/api/resonance/match</code> 时的自动匹配效果
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setQuestion(p.question);
                setTags(p.tags);
                setAiOpinion(p.aiOpinion);
              }}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
            >
              {p.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">脱敏后的提问内容</label>
            <input
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">话题标签（逗号分隔）</label>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2 text-sm text-white outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">你的 AI 带入房间的核心观点</label>
            <textarea
              rows={3}
              value={aiOpinion}
              onChange={(e) => setAiOpinion(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-500"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            disabled={loading}
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? '正在语义匹配同频房间...' : '发射信号，让我的 AI 自动入群'}
          </button>
        </form>
      </div>
    </div>
  );
}
