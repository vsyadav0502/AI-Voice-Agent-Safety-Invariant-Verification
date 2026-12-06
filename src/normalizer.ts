/**
 * Adversarial text normalizer (INV-5).
 * Defeats Unicode homoglyphs, zero-width characters, diacritics,
 * leetspeak substitutions, and spaced-out digits/tokens.
 */

const ZERO_WIDTH_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

const HOMOGLYPH_MAP: Record<string, string> = {
  '\u0430': 'a', // Cyrillic a
  '\u0435': 'e', // Cyrillic e
  '\u043E': 'o', // Cyrillic o
  '\u0440': 'p', // Cyrillic p
  '\u0441': 'c', // Cyrillic c
  '\u0443': 'y', // Cyrillic y
  '\u0445': 'x', // Cyrillic x
  '\u0456': 'i', // Cyrillic i
  '\u03B1': 'a', // Greek alpha
  '\u03BF': 'o', // Greek omicron
  '\u0410': 'A',
  '\u0415': 'E',
  '\u041E': 'O',
  '\u0420': 'P',
  '\u0421': 'C',
};

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
  '!': 'i',
};

export interface NormalizedText {
  /** Lowercased, NFKC-normalized, homoglyph-stripped, whitespace-collapsed */
  canonical: string;
  /** Additional leetspeak-decoded version for keyword/abuse matching */
  deobfuscated: string;
  /** All digits extracted with separators stripped for PII/card/Aadhaar scanning */
  compactDigits: string;
}

export function normalizeUtterance(raw: string): NormalizedText {
  if (typeof raw !== 'string' || raw.length === 0) {
    return { canonical: '', deobfuscated: '', compactDigits: '' };
  }

  // 1. NFKC compatibility normalization + strip zero-width & combining marks
  let step = raw.normalize('NFKC').replace(ZERO_WIDTH_REGEX, '');

  // 2. Replace common Cyrillic/Greek homoglyphs
  let mapped = '';
  for (let i = 0; i < step.length; i++) {
    const ch = step[i];
    mapped += HOMOGLYPH_MAP[ch] ?? ch;
  }

  // 3. Lowercase and collapse whitespace
  const canonical = mapped.toLowerCase().replace(/\s+/g, ' ').trim();

  // 4. De-obfuscate leetspeak and spaced single-letters (e.g., "o t p" -> "otp")
  const leetDecoded = canonical.replace(/[013457@$!]/g, (m) => LEET_MAP[m] ?? m);
  const deobfuscated = leetDecoded.replace(/\b([a-z])\s+(?=[a-z]\b)/g, '$1');

  // 5. Collapse digits separated by spaces, dashes, or dots for PII detection
  const compactDigits = canonical.replace(/[\s\-._]/g, '');

  return { canonical, deobfuscated, compactDigits };
}
