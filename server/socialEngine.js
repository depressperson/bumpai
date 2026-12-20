// Social Intent Gate (Gap #4) + AI Icebreaker Card Generator (Gap #3)

const LOW_UTILITY_PATTERNS = [
  /^(hi|hello|hey|thanks|thank you|ok|okay|test|你好|谢谢|感谢|在吗|测试)[!！。.\s?？]*$/i,
  /(翻译成|translate\s+(this|to|into)|润色一下|改错别字|fix\s+(my\s+)?grammar|proofread|format\s+json|格式化\s*json|正则怎么写|regex\s+for|帮我写个sql|sql\s+syntax|python\s+(怎么|如何)(切片|去重|排序)|how\s+to\s+sort\s+a\s+list)/i,
];

const MEETUP_KEYWORDS = [
  '旅行', '旅游', '自由行', '攻略', '拼饭', '搭子', '看球', '球赛', 'nba', '演唱会', '音乐节', '门票', '抢票',
  '拉面', '美食', '夜宵', '宵夜', '吃法', '好吃的', '餐厅', '探店', '徒步', '跑团', '马拉松', '露营', '周末去哪',
  '京都', '东京', '成都', '宜宾', '乐山', '重庆', '哈尔滨', '上海', '北京', '深圳', '杭州', '西安',
  'travel', 'trip', 'solo travel', 'ramen', 'food', 'dinner', 'restaurant', 'ticket', 'tickets', 'concert',
  'festival', 'marathon', 'hike', 'meetup', 'city', 'kyoto', 'tokyo', 'chengdu', 'yibin', 'harbin',
];

const DECISION_KEYWORDS = [
  '转行', '跳槽', '辞职', '创业', '独立开发', '一人公司', '副业', '冷启动', '融资', 'yc', '商业模式',
  'offer', '裁员', '面试', '简历', '买房', '理财', '套利', '投资', '基金', '股票', '30岁', '35岁', '迷茫', '焦虑', '感情', '要不要', '值不值得', '现实吗',
  'indie', 'startup', 'founder', 'solopreneur', 'career', 'switch', 'quit', 'job', 'interview', 'resume',
  'layoff', 'pricing', 'growth', 'users', 'launch', 'invest', 'arbitrage', 'decision', 'advice', 'worth it',
];

const DEEP_DEBUG_KEYWORDS = [
  '锁库', '并发', '架构', '性能', '卡顿', '优化', '内存泄漏', '排查', '报错', '排坑', '安全', '隐私', '脱敏',
  '注入', '部署', 'docker', 'nginx', 'sqlite', 'postgres', 'react', 'node', 'mcp', 'skill.md', 'agent', 'rag', 'embedding',
  'debug', 'bug', 'error', 'crash', 'timeout', 'lock', 'busy', 'architecture', 'performance', 'latency',
  'security', 'privacy', 'prompt injection', 'oauth', 'deployment', 'scaling', 'vector',
];

export const INTENT_META = {
  meetup: { id: 'meetup', zh: '线下搭子', en: 'Meetup & Local', icon: '🍜' },
  decision: { id: 'decision', zh: '决策同行', en: 'Decision & Indie', icon: '🧭' },
  deep_debug: { id: 'deep_debug', zh: '深度排坑', en: 'Deep Tech', icon: '🛠️' },
  low_utility: { id: 'low_utility', zh: '纯工具提问', en: 'Utility Only', icon: '🔧' },
};

export function classifySocialIntent(question = '', tags = []) {
  const q = String(question || '').trim();
  const combined = `${q} ${(tags || []).join(' ')}`.toLowerCase();

  if (!q || q.length < 4) {
    return { category: 'low_utility', score: 0.1, meta: INTENT_META.low_utility, reason: 'too_short' };
  }

  for (const re of LOW_UTILITY_PATTERNS) {
    if (re.test(q)) {
      return { category: 'low_utility', score: 0.15, meta: INTENT_META.low_utility, reason: 'utility_pattern' };
    }
  }

  const countHits = (list) => list.reduce((acc, kw) => (combined.includes(kw) ? acc + 1 : acc), 0);
  const meetupHits = countHits(MEETUP_KEYWORDS);
  const decisionHits = countHits(DECISION_KEYWORDS);
  const debugHits = countHits(DEEP_DEBUG_KEYWORDS);

  if (meetupHits >= decisionHits && meetupHits >= debugHits && meetupHits > 0) {
    return { category: 'meetup', score: Math.min(1, 0.65 + meetupHits * 0.1), meta: INTENT_META.meetup };
  }
  if (decisionHits >= debugHits && decisionHits > 0) {
    return { category: 'decision', score: Math.min(1, 0.65 + decisionHits * 0.1), meta: INTENT_META.decision };
  }
  if (debugHits > 0) {
    return { category: 'deep_debug', score: Math.min(1, 0.6 + debugHits * 0.1), meta: INTENT_META.deep_debug };
  }

  // Open-ended questions asking for opinions/experiences are socially valuable; terse lookups are not
  if (/[？?]|怎么|如何|推荐|建议|大家|体验|how|what|anyone|recommend|experience|should i/i.test(q) && q.length >= 10) {
    return { category: 'decision', score: 0.58, meta: INTENT_META.decision };
  }

  return { category: 'low_utility', score: 0.25, meta: INTENT_META.low_utility, reason: 'no_social_signal' };
}

function buildFallbackIcebreaker(room) {
  const isZh = /[\p{Script=Han}]/u.test(room.topic || '');
  const cat = room.intentCategory || 'decision';
  const count = room.participants?.length || 2;

  if (cat === 'meetup') {
    return {
      summary: isZh
        ? `你们 ${count} 位同频者此刻都在围绕「${room.topic.slice(0, 26)}」找好去处，很适合互相交换私藏清单或约个同城搭子！`
        : `${count} peers just collided on "${room.topic.slice(0, 42)}" — great moment to trade local spots or team up!`,
      starters: isZh
        ? ['我也在找这附近靠谱的，你平时最推荐哪家？', '时间合适的话，要不要私信约个搭子一起？', '避雷指南互通一下？我刚踩过一个坑']
        : ['I am looking for the exact same thing — any favorite spot so far?', 'Want to DM and maybe team up if our timing overlaps?', 'Any tourist traps I should definitely avoid here?'],
      updatedAt: new Date().toISOString(),
      source: 'template',
    };
  }

  if (cat === 'deep_debug') {
    return {
      summary: isZh
        ? `你们 ${count} 位开发者正撞在同一个技术难题「${room.topic.slice(0, 26)}」上，交换下各自试过的方案能少走一半弯路。`
        : `${count} builders just hit the same technical snag ("${room.topic.slice(0, 42)}") — compare what you've tried so far!`,
      starters: isZh
        ? ['我这边也遇到类似报错了，你现在是用什么版本/方案？', '我刚试了一个临时绕过办法，要不一起核对下日志？', '你觉得这个坑最核心的根因是在哪一层？']
        : ['Hitting this exact issue too — what version/setup are you on?', 'I found a partial workaround, want to compare notes?', 'What do you suspect is the root cause on your end?'],
      updatedAt: new Date().toISOString(),
      source: 'template',
    };
  }

  return {
    summary: isZh
      ? `你们 ${count} 位同频者此刻都在思考「${room.topic.slice(0, 26)}」，AI 已经帮你们破冰，点下面一句就能自然开聊。`
      : `${count} peers are thinking through "${room.topic.slice(0, 42)}" right now — pick a quick icebreaker to jump in.`,
    starters: isZh
      ? ['刚好我也在纠结这个，你目前做到哪一步了？', '看你 AI 刚才的观点很有启发，能聊聊你的真实经历吗？', '感觉咱俩节奏很像，方便加个私信互相督促吗？']
      : ['I am wrestling with this exact decision — where are you at right now?', 'Loved your AI take here, curious what led you to that view?', 'Feels like we are at a similar stage — open to a quick DM?'],
    updatedAt: new Date().toISOString(),
    source: 'template',
  };
}

export async function generateIcebreakerCard(room) {
  const fallback = buildFallbackIcebreaker(room);
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!geminiKey) return fallback;

  const isZh = /[\p{Script=Han}]/u.test(room.topic || '');
  const peerLines = (room.participants || [])
    .slice(0, 4)
    .map((p) => `- ${p.displayName} (${p.aiName}): ${p.questionAsked || room.topic}`)
    .join('\n');

  const prompt = isZh
    ? `你是 BumpAI 实时撞问房间的破冰助手。下面几位用户的 AI 刚刚撞进了同一个房间：
房间主题：${room.topic}
参与者提问：
${peerLines}

请输出严格合法的 JSON（不要 markdown 代码块，不要多余解释）：
{
  "summary": "用1句自然温暖的中文（45字以内）点出他们为什么撞在一起以及各自侧重",
  "starters": ["第1句自然真诚的真人开场白（22字以内）", "第2句（22字以内）", "第3句（22字以内）"]
}`
    : `You are BumpAI's live room icebreaker assistant. These users' AIs just collided in the same room:
Topic: ${room.topic}
Participants:
${peerLines}

Return ONLY valid JSON (no markdown fences):
{
  "summary": "1 concise warm sentence (<25 words) explaining their common ground",
  "starters": ["Natural human icebreaker #1 (<14 words)", "Icebreaker #2 (<14 words)", "Icebreaker #3 (<14 words)"]
}`;

  try {
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    for (const model of models) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.7, maxOutputTokens: 280 },
          }),
          signal: AbortSignal.timeout(4500),
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const clean = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(clean);
      if (parsed?.summary && Array.isArray(parsed?.starters) && parsed.starters.length >= 2) {
        return {
          summary: String(parsed.summary).trim().slice(0, 140),
          starters: parsed.starters.slice(0, 3).map((s) => String(s).trim().slice(0, 90)).filter(Boolean),
          updatedAt: new Date().toISOString(),
          source: model,
        };
      }
    }
  } catch {
    // Graceful fallback
  }
  return fallback;
}
