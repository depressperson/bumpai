// Semantic matcher for Chinese + English questions using character n-grams & tag overlap.

const STOP_WORDS = new Set([
  '的', '了', '吗', '呢', '吧', '啊', '呀', '在', '是', '我', '你', '他', '她', '它',
  '们', '这', '那', '有', '和', '与', '就', '都', '而', '及', '着', '或', '一个', '什么',
  '怎么', '如何', '请问', '大家', '觉得', '想问', '一下', '有没有', '可以', '是不是',
  'the', 'a', 'an', 'is', 'are', 'to', 'of', 'in', 'for', 'on', 'with', 'how', 'what', 'why', 'can', 'do', 'i'
]);

export function tokenize(text = '') {
  const clean = String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim();

  const tokens = new Map();
  const add = (tok, weight = 1) => {
    if (!tok || STOP_WORDS.has(tok)) return;
    tokens.set(tok, (tokens.get(tok) || 0) + weight);
  };

  // English / alphanumeric words
  const words = clean.match(/[a-z0-9_+#.-]{2,}/g) || [];
  for (const w of words) add(w, 1.5);

  // Chinese / CJK character bigrams & unigrams
  const cjkRuns = clean.match(/[\p{Script=Han}]+/gu) || [];
  for (const run of cjkRuns) {
    for (let i = 0; i < run.length; i++) {
      add(run[i], 0.5);
      if (i + 1 < run.length) {
        add(run.slice(i, i + 2), 1.6);
      }
      if (i + 2 < run.length) {
        add(run.slice(i, i + 3), 1.2);
      }
    }
  }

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

export function matchLiveRoom(question, tags = [], rooms = [], threshold = 0.28) {
  const qTokens = tokenize(`${question} ${tags.join(' ')}`);
  let bestRoom = null;
  let bestScore = 0;

  for (const room of rooms) {
    const rTokens = tokenize(`${room.topic} ${room.summary || ''} ${(room.tags || []).join(' ')}`);
    const textSim = cosineSimilarity(qTokens, rTokens);
    const tagSim = tagOverlapScore(tags, room.tags || []);
    const score = textSim * 0.78 + tagSim * 0.22;
    if (score > bestScore) {
      bestScore = score;
      bestRoom = room;
    }
  }

  if (bestRoom && bestScore >= threshold) {
    return { room: bestRoom, score: Number(bestScore.toFixed(3)) };
  }
  return { room: null, score: Number(bestScore.toFixed(3)) };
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
