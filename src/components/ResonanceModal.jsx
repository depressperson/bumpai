import React, { useState } from 'react';
import { Sparkles, X, Zap } from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

const PRESETS_ZH = [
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

const PRESETS_EN = [
  {
    label: 'Match Room · Indie Dev',
    question: 'Is switching to AI indie dev at 30 realistic?',
    tags: 'indie-dev, career, ai',
    aiOpinion: 'Validate a paid MVP on weekends first before quitting your day job.',
  },
  {
    label: 'Match Room · Solo Kyoto',
    question: 'How to plan a 5-day solo trip to Kyoto without tourist traps?',
    tags: 'kyoto, travel, solo',
    aiOpinion: 'Stay near Karasuma, visit Kiyomizu-dera before 7am, and save afternoons for Uji.',
  },
  {
    label: 'New Room · Late-night Mind',
    question: 'Why does my brain suddenly feel most awake right when I lie down?',
    tags: 'sleep, insomnia, night',
    aiOpinion: 'Often revenge bedtime procrastination—your mind reclaiming unscheduled quiet hours.',
  },
];

export default function ResonanceModal({ onMatched, onClose }) {
  const { lang, t } = useI18n();
  const presets = lang === 'en' ? PRESETS_EN : PRESETS_ZH;
  const [question, setQuestion] = useState(presets[0].question);
  const [tags, setTags] = useState(presets[0].tags);
  const [aiOpinion, setAiOpinion] = useState(presets[0].aiOpinion);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const tagList = tags
        .split(/[,，\s]+/)
        .map((x) => x.trim())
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-lg rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5482E]/12 text-[#E5482E]">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-editorial text-xl font-bold text-[#141210]">{t.resoTitle}</h2>
            <p className="text-xs text-[#5C564E]">
              {t.resoSubPre}
              <code className="font-mono-tech text-[#2B4C7E]">/api/resonance/match</code>
              {t.resoSubPost}
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setQuestion(p.question);
                setTags(p.tags);
                setAiOpinion(p.aiOpinion);
              }}
              className="rounded-full border border-[#D4CBBF] bg-white px-3 py-1 text-[11px] font-medium text-[#5C564E] hover:border-[#E5482E] hover:text-[#E5482E]"
            >
              {p.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#141210]">{t.resoQuestionLabel}</label>
            <input
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#141210]">{t.resoTagsLabel}</label>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#141210]">{t.resoOpinionLabel}</label>
            <textarea
              rows={3}
              value={aiOpinion}
              onChange={(e) => setAiOpinion(e.target.value)}
              className="w-full rounded-xl border border-[#D4CBBF] bg-white px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#E5482E]"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[#E5482E]/35 bg-[#E5482E]/10 px-3 py-2 text-xs text-[#B8321C]">
              {error}
            </div>
          )}

          <button
            disabled={loading}
            type="submit"
            className="tactile-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? t.resoSubmitting : t.resoSubmit}
          </button>
        </form>
      </div>
    </div>
  );
}
