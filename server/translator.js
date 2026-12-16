import crypto from 'node:crypto';

const CACHE_LIMIT = 2000;
const cache = new Map();

const LANG_MAP = {
  zh: 'zh-CN',
  en: 'en',
  ja: 'ja',
  ko: 'ko',
  es: 'es',
};

function cacheSet(key, val) {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  cache.set(key, val);
}

export async function translateText(rawText, targetLang = 'en') {
  const text = String(rawText || '').trim().slice(0, 1500);
  if (!text) return { translatedText: '', detectedLang: 'auto', provider: 'none' };

  const tl = LANG_MAP[targetLang] || 'en';
  const key = crypto.createHash('sha1').update(`${tl}:${text}`).digest('hex');
  if (cache.has(key)) {
    return { ...cache.get(key), cached: true };
  }

  // Provider 1: Google Translate public endpoint (fast, multilingual, zero key)
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      tl
    )}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 BumpAI/1.0' },
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const data = await res.json();
      const translatedText = Array.isArray(data?.[0])
        ? data[0].map((part) => part?.[0] || '').join('').trim()
        : '';
      const detectedLang = typeof data?.[2] === 'string' ? data[2] : 'auto';
      if (translatedText) {
        const result = { translatedText, detectedLang, provider: 'google' };
        cacheSet(key, result);
        return result;
      }
    }
  } catch {
    // fall through to backup provider
  }

  // Provider 2: MyMemory free fallback
  try {
    const srcGuess = /[\p{Script=Han}]/u.test(text) ? 'zh-CN' : 'en';
    const pair = `${srcGuess}|${tl}`;
    if (srcGuess === tl) {
      return { translatedText: text, detectedLang: srcGuess, provider: 'noop' };
    }
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 500)
    )}&langpair=${encodeURIComponent(pair)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      const translatedText = data?.responseData?.translatedText?.trim();
      if (translatedText) {
        const result = { translatedText, detectedLang: srcGuess, provider: 'mymemory' };
        cacheSet(key, result);
        return result;
      }
    }
  } catch {
    // fall through
  }

  throw new Error('Translation service temporarily unavailable');
}
