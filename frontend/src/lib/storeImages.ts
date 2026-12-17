const STORE_IMAGES: Record<string, string> = {
  'sakura-shibuya': '/images/washi_cafe_shibuya_light.png',
  'sakura-shinjuku': '/images/washi_cafe_shinjuku_light.png',
  'sakura-daikanyama': '/images/washi_cafe_daikanyama_light.png',
  'hikari-namba': '/images/washi_konbini_hikari_light.png',
  'tsukimi-tenjin': '/images/washi_izakaya_tsukimi_light.png',
};

const FALLBACK_CYCLE = [
  '/images/washi_cafe_shibuya_light.png',
  '/images/washi_cafe_shinjuku_light.png',
  '/images/washi_cafe_daikanyama_light.png',
  '/images/washi_konbini_hikari_light.png',
  '/images/washi_izakaya_tsukimi_light.png',
];

export function storeImageFor(code?: string | null, hint?: string | null): string {
  const key = (code ?? '').toLowerCase();
  if (key && STORE_IMAGES[key]) return STORE_IMAGES[key];
  const text = `${key} ${(hint ?? '').toLowerCase()}`;
  if (text.includes('shinjuku') || text.includes('izakaya')) return FALLBACK_CYCLE[1];
  if (text.includes('daikanyama')) return FALLBACK_CYCLE[2];
  if (text.includes('konbini') || text.includes('hikari') || text.includes('namba')) return FALLBACK_CYCLE[3];
  if (text.includes('tsukimi') || text.includes('tenjin')) return FALLBACK_CYCLE[4];
  if (text.includes('shibuya') || text.includes('sakura')) return FALLBACK_CYCLE[0];
  if (!key) return FALLBACK_CYCLE[0];
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return FALLBACK_CYCLE[hash % FALLBACK_CYCLE.length];
}

export function storeDisplayName(
  store: { code?: string | null; nameEn?: string | null; nameJa?: string | null } | undefined | null,
  isJa: boolean,
): string {
  if (!store) return '';
  return (isJa ? store.nameJa : store.nameEn) || store.nameEn || store.nameJa || store.code || '';
}
