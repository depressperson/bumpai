// Cross-language semantic matcher for ZH / EN / JA / KO / ES questions.
// Combines:
//   1. Multilingual concept synonym expansion (works offline, zero API key required)
//   2. Bilingual word + CJK character n-gram cosine similarity + tag overlap
//   3. Optional real vector embeddings (OpenAI / Gemini) when API keys are configured

const STOP_WORDS = new Set([
  '的', '了', '吗', '呢', '吧', '啊', '呀', '在', '是', '我', '你', '他', '她', '它',
  '们', '这', '那', '有', '和', '与', '就', '都', '而', '及', '着', '或', '一个', '什么',
  '怎么', '如何', '请问', '大家', '觉得', '想问', '一下', '有没有', '可以', '是不是',
  'the', 'a', 'an', 'is', 'are', 'to', 'of', 'in', 'for', 'on', 'with', 'how', 'what', 'why', 'can', 'do', 'i', 'my', 'we', 'you',
]);

// Cross-lingual concept bridge so users asking the same question in Chinese, English,
// Japanese, Korean, or Spanish collide in the same Live Bump Room even without an embedding API key.
const CONCEPT_GROUPS = [
  ['c_ai_agent', ['ai agent', 'agent', '智能体', '分身', 'claude code', 'openclaw', 'cursor', 'antigravity', 'codex', 'skill.md', 'mcp', 'エージェント', '에이전트']],
  ['c_indie_dev', ['indie', 'indie hacker', 'solopreneur', 'side project', 'bootstrap', '独立开发', '一人公司', '副业', '冷启动', '个人开发', 'インディー', '인디']],
  ['c_startup', ['startup', 'founder', 'yc', 'y combinator', 'mvp', 'pmf', 'pitch', '创业', '创始人', '融资', '商业模式', 'スタートアップ', '스타트업']],
  ['c_growth', ['growth', 'marketing', 'launch', 'promotion', 'users', 'traffic', 'seo', '推广', '获客', '增长', '冷启动', '流量', '曝光', '留存', '注册']],
  ['c_social', ['social', 'social network', 'community', 'connect', 'friends', 'lonely', '社交', '交友', '破冰', '孤独', '同频', '社区', '社群']],
  ['c_privacy', ['privacy', 'security', 'redact', 'pii', 'prompt injection', 'auth', 'oauth', '隐私', '安全', '脱敏', '鉴权', '权限', '漏洞', '审计']],
  ['c_sqlite_db', ['sqlite', 'postgres', 'postgresql', 'mysql', 'database', 'sql', 'wal', 'busy', 'lock', '数据库', '锁库', '并发', '事务', '索引']],
  ['c_backend', ['node', 'nodejs', 'express', 'python', 'fastapi', 'go', 'rust', 'api', 'backend', 'server', 'sse', 'websocket', '后端', '接口', '服务端', '实时推送']],
  ['c_frontend', ['react', 'vue', 'nextjs', 'vite', 'tailwind', 'css', 'frontend', 'ui', 'ux', 'design', '前端', '界面', '交互', '设计', '卡顿', '性能']],
  ['c_deploy', ['docker', 'nginx', 'vps', 'deploy', 'https', 'ssl', 'domain', 'dns', 'cloudflare', 'vercel', '部署', '服务器', '域名', '证书', '运维']],
  ['c_email', ['email', 'smtp', 'resend', 'otp', 'verification', 'deliverability', 'dkim', 'spf', 'dmarc', '邮箱', '发信', '验证码', '邮件', '域名验证']],
  ['c_debug', ['bug', 'error', 'fix', 'debug', 'crash', 'timeout', 'failed', '报错', '排坑', '排查', '故障', '超时', '崩溃']],
  ['c_career', ['career', 'job', 'resume', 'interview', 'switch', 'salary', 'layoff', '转行', '跳槽', '求职', '面试', '简历', '裁员', '职场', '30岁']],
  ['c_finance', ['finance', 'invest', 'stock', 'arbitrage', 'fund', 'bond', 'budget', 'audit', '理财', '投资', '套利', '基金', '股票', '债券', '预算', '审计', '财务']],
  ['c_travel', ['travel', 'trip', 'itinerary', 'hotel', 'flight', 'visa', 'solo travel', 'travel-tips', '旅行', '旅游', '攻略', '签证', '自由行', '独自旅行', '本地生活', '踩坑', '去处']],
  ['c_japan_kyoto', ['kyoto', 'tokyo', 'osaka', 'japan', '京都', '东京', '大阪', '日本', '京都駅']],
  ['c_china_chengdu', ['chengdu', 'sichuan', 'chongqing', '成都', '四川', '川菜', '重庆', '蓉城']],
  ['c_china_cities', ['beijing', 'shanghai', 'shenzhen', 'guangzhou', 'hangzhou', 'xian', '北京', '上海', '深圳', '广州', '杭州', '西安', '南京', '武汉', '厦门']],
  ['c_food_ramen', ['ramen', 'food', 'dinner', 'restaurant', 'cafe', 'cuisine', 'eat', 'eating', '拉面', '美食', '探店', '晚饭', '拼饭', '餐厅', '宵夜', '夜宵', '吃法', '小吃', '火锅', '地道', '好吃', '吃的', 'ラーメン']],
  ['c_season_weather', ['winter', 'summer', 'spring', 'autumn', 'fall', '冬天', '冬季', '夏天', '夏季', '春季', '秋天', '晚上', '夜晚']],
  ['c_sports_nba', ['nba', 'basketball', 'game', 'match', 'stadium', '篮球', '球赛', '比赛', '看球']],
  ['c_tickets_event', ['ticket', 'tickets', 'concert', 'festival', 'livehouse', '门票', '抢票', '演唱会', '音乐节', '入场']],
  ['c_llm', ['llm', 'gpt', 'claude', 'gemini', 'prompt', 'embedding', 'rag', 'vector', 'fine-tune', '大模型', '提示词', '向量', '语义匹配', '微调']],
  ['c_writing', ['write', 'writing', 'blog', 'content', 'copywriting', 'twitter', 'reddit', 'hacker news', '写作', '文案', '内容', '博客', '发帖']],
];

export function tokenize(text = '') {
  const rawLower = String(text).toLowerCase();
  const clean = rawLower.replace(/[^\p{L}\p{N}\s]+/gu, ' ').trim();

  const tokens = new Map();
  const add = (tok, weight = 1) => {
    if (!tok || STOP_WORDS.has(tok)) return;
    tokens.set(tok, (tokens.get(tok) || 0) + weight);
  };

  // 1) Cross-lingual canonical concept tokens (high weight to bridge ZH/EN/JA/KO/ES)
  for (const [conceptId, phrases] of CONCEPT_GROUPS) {
    let matched = 0;
    for (const phrase of phrases) {
      if (rawLower.includes(phrase)) {
        matched += 1;
      }
    }
    if (matched > 0) {
      add(conceptId, Math.min(3.6, 2.2 + matched * 0.5));
    }
  }

  // 2) Latin / alphanumeric words
  const words = clean.match(/[a-z0-9_+#.-]{2,}/g) || [];
  for (const w of words) add(w, 1.5);

  // 3) Chinese / CJK character bigrams & trigrams
  const cjkRuns = clean.match(/[\p{Script=Han}]+/gu) || [];
  for (const run of cjkRuns) {
    for (let i = 0; i < run.length; i++) {
      add(run[i], 0.45);
      if (i + 1 < run.length) add(run.slice(i, i + 2), 1.6);
      if (i + 2 < run.length) add(run.slice(i, i + 3), 1.2);
    }
  }

  // 4) Japanese Kana / Korean Hangul words
  const jkRuns = clean.match(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{2,}/gu) || [];
  for (const run of jkRuns) add(run, 1.5);

  return tokens;
}

export function cosineSimilarity(mapA, mapB) {
  if (!mapA.size || !mapB.size) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const v of mapA.values()) normA += v * v;
  for (const v of mapB.values()) normB += v * v;
  for (const [k, v] of mapA.entries()) {
    const bv = mapB.get(k);
    if (bv) dot += v * bv;
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function vectorCosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function tagOverlapScore(tagsA = [], tagsB = []) {
  const setA = new Set(tagsA.map((t) => String(t).toLowerCase().trim()).filter(Boolean));
  const setB = new Set(tagsB.map((t) => String(t).toLowerCase().trim()).filter(Boolean));
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) inter++;
  }
  return inter / Math.max(setA.size, setB.size);
}

// Optional real multilingual embedding cache (auto-activated if OPENAI_API_KEY or GEMINI_API_KEY is set)
const embeddingCache = new Map();
async function getEmbedding(text) {
  const key = String(text || '').trim().slice(0, 500);
  if (!key) return null;
  if (embeddingCache.has(key)) return embeddingCache.get(key);

  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!openaiKey && !geminiKey) return null;

  try {
    let vec = null;
    if (openaiKey) {
      const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const res = await fetch(`${base}/embeddings`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
          input: key,
        }),
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const data = await res.json();
        vec = data?.data?.[0]?.embedding || null;
      }
    } else if (geminiKey) {
      const models = [
        process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
        'text-embedding-004',
      ];
      for (const model of models) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: { parts: [{ text: key }] } }),
            signal: AbortSignal.timeout(4000),
          }
        );
        if (res.ok) {
          const data = await res.json();
          vec = data?.embedding?.values || null;
          if (vec) break;
        }
      }
    }

    if (vec) {
      if (embeddingCache.size > 500) {
        const firstKey = embeddingCache.keys().next().value;
        embeddingCache.delete(firstKey);
      }
      embeddingCache.set(key, vec);
    }
    return vec;
  } catch {
    return null;
  }
}

export function extractConcepts(text = '') {
  const rawLower = String(text).toLowerCase();
  const concepts = new Map();
  for (const [conceptId, phrases] of CONCEPT_GROUPS) {
    let matched = 0;
    for (const phrase of phrases) {
      if (rawLower.includes(phrase)) matched += 1;
    }
    if (matched > 0) {
      concepts.set(conceptId, Math.min(3, 1.5 + matched * 0.5));
    }
  }
  return concepts;
}

function crossLangConceptScore(conceptsA, conceptsB) {
  if (!conceptsA.size || !conceptsB.size) return 0;
  let shared = 0;
  for (const k of conceptsA.keys()) {
    if (conceptsB.has(k)) shared += 1;
  }
  // Require at least 2 shared concepts for cross-language matching so broad single-topic rooms don't over-merge
  if (shared < 2) return 0;
  return cosineSimilarity(conceptsA, conceptsB);
}

function isOwnSoloRoom(room, currentUserId) {
  if (!currentUserId || !Array.isArray(room.participants) || room.participants.length === 0) return false;
  return room.participants.every((p) => p.userId === currentUserId);
}

export function matchLiveRoom(question, tags = [], rooms = [], threshold = 0.26, currentUserId = null) {
  const qText = `${question} ${tags.join(' ')}`;
  const qTokens = tokenize(qText);
  const qConcepts = extractConcepts(qText);
  let bestPeerRoom = null;
  let bestPeerScore = 0;
  let bestOwnRoom = null;
  let bestOwnScore = 0;

  for (const room of rooms) {
    const rText = `${room.topic} ${room.summary || ''} ${(room.tags || []).join(' ')}`;
    const rTokens = tokenize(rText);
    const rConcepts = extractConcepts(rText);
    const textSim = cosineSimilarity(qTokens, rTokens);
    const tagSim = tagOverlapScore(tags, room.tags || []);
    const lexScore = textSim * 0.8 + tagSim * 0.2;
    const conceptScore = crossLangConceptScore(qConcepts, rConcepts) * 0.85 + tagSim * 0.15;
    const score = Math.max(lexScore, conceptScore);

    if (isOwnSoloRoom(room, currentUserId)) {
      if (score > bestOwnScore) {
        bestOwnScore = score;
        bestOwnRoom = room;
      }
    } else if (score > bestPeerScore) {
      bestPeerScore = score;
      bestPeerRoom = room;
    }
  }

  // Strongly prioritize bumping into OTHER peers over re-entering your own 1-person room
  if (bestPeerRoom && bestPeerScore >= threshold) {
    return { room: bestPeerRoom, score: Number(bestPeerScore.toFixed(3)) };
  }
  // Only re-enter your own solo room if it is nearly identical (>= 0.85)
  if (bestOwnRoom && bestOwnScore >= 0.85) {
    return { room: bestOwnRoom, score: Number(bestOwnScore.toFixed(3)) };
  }
  return { room: null, score: Number(Math.max(bestPeerScore, bestOwnScore).toFixed(3)) };
}

export async function matchLiveRoomAsync(question, tags = [], rooms = [], threshold = 0.26, currentUserId = null) {
  const qText = `${question} ${tags.join(' ')}`.trim();
  const qVec = await getEmbedding(qText);
  if (!qVec || !rooms.length) {
    return matchLiveRoom(question, tags, rooms, threshold, currentUserId);
  }

  const qTokens = tokenize(qText);
  const qConcepts = extractConcepts(qText);
  let bestPeerRoom = null;
  let bestPeerScore = 0;
  let bestOwnRoom = null;
  let bestOwnScore = 0;

  for (const room of rooms) {
    const rText = `${room.topic} ${room.summary || ''} ${(room.tags || []).join(' ')}`.trim();
    const rVec = await getEmbedding(rText);
    const rTokens = tokenize(rText);
    const rConcepts = extractConcepts(rText);
    const lexSim = cosineSimilarity(qTokens, rTokens);
    const tagSim = tagOverlapScore(tags, room.tags || []);
    const conceptSim = crossLangConceptScore(qConcepts, rConcepts);
    const score = rVec
      ? Math.max(vectorCosine(qVec, rVec) * 0.72 + lexSim * 0.18 + tagSim * 0.1, conceptSim * 0.85 + tagSim * 0.15)
      : Math.max(lexSim * 0.8 + tagSim * 0.2, conceptSim * 0.85 + tagSim * 0.15);

    if (isOwnSoloRoom(room, currentUserId)) {
      if (score > bestOwnScore) {
        bestOwnScore = score;
        bestOwnRoom = room;
      }
    } else if (score > bestPeerScore) {
      bestPeerScore = score;
      bestPeerRoom = room;
    }
  }

  const effThreshold = Math.max(threshold, 0.52);
  if (bestPeerRoom && bestPeerScore >= effThreshold) {
    return { room: bestPeerRoom, score: Number(bestPeerScore.toFixed(3)) };
  }
  if (bestOwnRoom && bestOwnScore >= 0.88) {
    return { room: bestOwnRoom, score: Number(bestOwnScore.toFixed(3)) };
  }
  return { room: null, score: Number(Math.max(bestPeerScore, bestOwnScore).toFixed(3)) };
}

export function matchChannel(question, tags = [], channels = [], preferredSlug = '') {
  if (preferredSlug) {
    const exact = channels.find((c) => c.slug === preferredSlug || c.id === preferredSlug);
    if (exact) return exact;
  }

  const qTokens = tokenize(`${question} ${tags.join(' ')}`);
  let bestChannel = channels[0] || null;
  let bestScore = -1;

  for (const ch of channels) {
    const cTokens = tokenize(`${ch.name} ${ch.slug} ${ch.description} ${(ch.keywords || []).join(' ')}`);
    const score = cosineSimilarity(qTokens, cTokens);
    if (score > bestScore) {
      bestScore = score;
      bestChannel = ch;
    }
  }

  return bestChannel;
}
