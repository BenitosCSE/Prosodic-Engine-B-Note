import {
  ProsodyMetrics,
  OnsetClass,
  JunctionEvaluation,
  evaluateJunctionBiomechanics,
  analyzeTextCached,
  compareRhymeSignatures,
} from './prosodyEngine';
import { Row } from '../components/song/types';

export type StanzaRhymeScheme = 'ABAB' | 'AABB' | 'ABBA' | 'AAA' | 'AUTO';

export const RHYME_SCHEME_OPTIONS: { id: StanzaRhymeScheme; label: string; hint: string }[] = [
  { id: 'AUTO', label: 'Авто', hint: 'Автоматичний пошук опорного рядка у строфі' },
  { id: 'ABAB', label: 'АБАБ', hint: 'Перехресне римування (1↔3, 2↔4)' },
  { id: 'AABB', label: 'ААББ', hint: 'Суміжне (парне) римування (1↔2, 3↔4)' },
  { id: 'ABBA', label: 'АББА', hint: 'Кільцеве (охопне) римування (1↔4, 2↔3)' },
  { id: 'AAA', label: 'ААА', hint: 'Монорима / терцет (усі рядки строфи до 1-го)' },
];

export interface RawRhymeCandidate {
  word: string;
  stressedWord: string;
  rhymeSig: string;
  syllableCount: number;
  singability: number;
  wordSeff?: number;
  onsetClass: OnsetClass;
  isVerb: boolean;
  freqTier: number;
  freqRank?: number;
  rhymeDepth?: number;
  matchType: 'exact' | 'assonance';
}

export interface RankedRhymeCandidate extends RawRhymeCandidate {
  meterDiff: number; // |syllableCount - deltaS|
  exactMeterMatch: boolean;
  junction: JunctionEvaluation;
  totalRankScore: number;
}

export interface AnchorLineInfo {
  anchorRowId: string;
  anchorText: string;
  anchorWord: string;
  rhymeSignature: string;
  targetSyllables: number;
  targetSEff: number;
  schemeRoleLabel: string; // e.g. "АБАБ: рима до рядка #1"
}

let fastBrowserBuckets: Record<
  string,
  { w: string; sw: string; s: number; o: number; e?: number; oc: string; v: number; f?: number; r?: number }[]
> | null = null;
let fastBucketsLoading: Promise<void> | null = null;

const VOWELS_UK = new Set(['а', 'е', 'є', 'и', 'і', 'ї', 'о', 'у', 'ю', 'я']);
const DEIOT_UK: Record<string, string> = { я: 'а', ю: 'у', є: 'е', ї: 'і' };
const VOICING_PAIRS_UK: Record<string, string[]> = {
  д: ['т'],
  т: ['д'],
  б: ['п'],
  п: ['б'],
  в: ['ф'],
  ф: ['в'],
  г: ['к', 'х', 'ґ'],
  ґ: ['к', 'г'],
  к: ['г', 'ґ', 'х'],
  х: ['г', 'к'],
  з: ['с'],
  с: ['з'],
  ж: ['ш'],
  ш: ['ж'],
  ч: ['ж', 'д'],
  ц: ['з', 'с'],
};

function extractSupportContextClient(word: string, normSig: string): { supportCons: string; preVowel: string } {
  const clean = word.toLowerCase().replace(/[\u0301'’ʼ‘`ь]/g, '').trim();
  let normW = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    normW += DEIOT_UK[ch] || ch;
  }
  const left = normSig && normW.length > normSig.length ? normW.slice(0, normW.length - normSig.length) : '';
  if (!left) return { supportCons: '', preVowel: '' };
  const lastChar = left[left.length - 1];
  if (VOWELS_UK.has(lastChar)) {
    return { supportCons: '', preVowel: DEIOT_UK[lastChar] || lastChar };
  }
  const prevChar = left.length >= 2 ? left[left.length - 2] : '';
  return {
    supportCons: lastChar,
    preVowel: VOWELS_UK.has(prevChar) ? (DEIOT_UK[prevChar] || prevChar) : '',
  };
}

function computeCascadeDepthClient(
  anchorWord: string,
  candidateWord: string,
  normSig: string
): number {
  if (!anchorWord) return 2.0;
  const anchorCtx = extractSupportContextClient(anchorWord, normSig);
  if (!anchorCtx.supportCons && !anchorCtx.preVowel) return 2.0;
  const candCtx = extractSupportContextClient(candidateWord, normSig);
  if (anchorCtx.supportCons) {
    if (candCtx.supportCons === anchorCtx.supportCons) {
      if (anchorCtx.preVowel && candCtx.preVowel === anchorCtx.preVowel) return 5.0;
      if (candCtx.preVowel) return 4.0;
      return 3.2;
    }
    const paired = VOICING_PAIRS_UK[anchorCtx.supportCons];
    if (paired && candCtx.supportCons && paired.includes(candCtx.supportCons)) {
      if (anchorCtx.preVowel && candCtx.preVowel === anchorCtx.preVowel) return 3.4;
      if (candCtx.preVowel) return 3.1;
      return 3.0;
    }
    return 2.0;
  }
  if (anchorCtx.preVowel && candCtx.preVowel === anchorCtx.preVowel) return 4.0;
  return 2.0;
}

const UNSTRESSED_VOWEL_ALTS_UK: Record<string, string[]> = {
  е: ['і', 'и'],
  и: ['і', 'е'],
  і: ['и', 'е'],
  о: ['у'],
  у: ['о'],
  а: ['о'],
};

const CONSONANT_CLASSES_UK: string[][] = [
  ['т', 'п', 'к'],
  ['д', 'б', 'г', 'ґ'],
  ['с', 'ш', 'ф', 'х', 'ц', 'ч'],
  ['з', 'ж', 'в'],
  ['н', 'м', 'л', 'р'],
];

function generateNearRhymeSignaturesClient(normSig: string): { sig: string; tier: 'close' | 'near' }[] {
  if (normSig.length < 3) return [];
  const v0 = normSig[0];
  let secondVIdx = -1;
  for (let i = 1; i < normSig.length; i++) {
    if (VOWELS_UK.has(normSig[i])) {
      secondVIdx = i;
      break;
    }
  }
  if (secondVIdx <= 1) return [];
  const midCons = normSig.slice(1, secondVIdx);
  const v1 = DEIOT_UK[normSig[secondVIdx]] || normSig[secondVIdx];
  const tail = normSig.slice(secondVIdx + 1);
  const vowelVariants = [v1, ...(UNSTRESSED_VOWEL_ALTS_UK[v1] || [])];

  const out: { sig: string; tier: 'close' | 'near' }[] = [];
  const seen = new Set<string>([normSig]);
  const pushSig = (s: string, tier: 'close' | 'near') => {
    if (!seen.has(s)) {
      seen.add(s);
      out.push({ sig: s, tier });
    }
  };

  for (const vv of vowelVariants) {
    pushSig(v0 + midCons + vv + tail, 'close');
  }
  if (midCons.length === 1) {
    for (const peer of VOICING_PAIRS_UK[midCons] || []) {
      for (const vv of vowelVariants) pushSig(v0 + peer + vv + tail, 'close');
    }
    const artClass = CONSONANT_CLASSES_UK.find(cls => cls.includes(midCons));
    if (artClass) {
      for (const peer of artClass) {
        if (peer === midCons) continue;
        for (const vv of vowelVariants) pushSig(v0 + peer + vv + tail, 'near');
      }
    }
  } else if (midCons.length === 2) {
    for (const peer of VOICING_PAIRS_UK[midCons[1]] || []) {
      for (const vv of vowelVariants) pushSig(v0 + midCons[0] + peer + vv + tail, 'close');
    }
  }
  return out.slice(0, 18);
}

async function ensureFastBrowserBuckets(): Promise<void> {
  if (fastBrowserBuckets) return;
  if (fastBucketsLoading) return fastBucketsLoading;
  fastBucketsLoading = (async () => {
    try {
      const resp = await fetch('/rhymes-fast.json');
      if (resp.ok) {
        fastBrowserBuckets = await resp.json();
      }
    } catch {
      fastBrowserBuckets = {};
    }
  })();
  return fastBucketsLoading;
}

function decodeOnsetCode(oc: string): OnsetClass {
  if (oc === 'v') return 'vowel';
  if (oc === 'g') return 'glide';
  if (oc === 's') return 'sonorant';
  return 'obstruent';
}

function extractLastWord(text: string): string {
  const words = text
    .trim()
    .split(/[^a-zA-Zа-яА-ЯіїєґІЇЄҐ\u0301'’ʼ‘`]+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  return words[words.length - 1].toLowerCase().replace(/\u0301/g, '').replace(/[’ʼ‘`]/g, "'");
}

/**
 * Resolves the anchor line for rhyme matching based on the active StanzaRhymeScheme.
 * Stanzas are delimited by section rows (`isSection`) or empty lyric rows.
 */
export function resolveStanzaAnchorLine(
  rows: Row[],
  currentRowId: string,
  scheme: StanzaRhymeScheme,
  bpm: number,
  beats: number,
  customDictionary: Record<string, number>,
  subdivisions: number = 4,
  forceManualTrigger: boolean = false
): AnchorLineInfo | null {
  const currentIdx = rows.findIndex(r => r.id === currentRowId);
  if (currentIdx === -1 || rows[currentIdx].isSection) return null;

  // Walk backwards to find the start of the current stanza
  let stanzaStartIdx = currentIdx;
  while (stanzaStartIdx > 0) {
    const prev = rows[stanzaStartIdx - 1];
    if (prev.isSection || (!prev.text.trim() && stanzaStartIdx - 1 !== currentIdx)) {
      break;
    }
    stanzaStartIdx--;
  }

  // Collect non-empty preceding lyric lines in this stanza up to currentIdx
  const stanzaLyricRows: { row: Row; stanzaPos: number; metrics: ProsodyMetrics }[] = [];
  let posCounter = 0;
  let currentStanzaPos = 0;

  for (let i = stanzaStartIdx; i <= currentIdx; i++) {
    const r = rows[i];
    if (r.isSection) continue;
    if (i === currentIdx) {
      currentStanzaPos = posCounter;
      break;
    }
    if (r.text.trim()) {
      const m = analyzeTextCached(r.text, bpm, beats, customDictionary, subdivisions);
      if (m.S > 0 && m.rhymeSignature) {
        stanzaLyricRows.push({ row: r, stanzaPos: posCounter, metrics: m });
        posCounter++;
      }
    }
  }

  if (stanzaLyricRows.length === 0) {
    return null;
  }

  const quatrainSlot = currentStanzaPos % 4;
  let targetOffsetBack: number | null = null;
  let roleLabel = '';

  if (scheme === 'ABAB') {
    // 0: A, 1: B, 2: A (pairs with 0 -> 2 back), 3: B (pairs with 1 -> 2 back)
    if (quatrainSlot === 2 && stanzaLyricRows.length >= 2) {
      targetOffsetBack = 2;
      roleLabel = 'АБАБ (3↔1)';
    } else if (quatrainSlot === 3 && stanzaLyricRows.length >= 2) {
      targetOffsetBack = 2;
      roleLabel = 'АБАБ (4↔2)';
    } else if (forceManualTrigger) {
      targetOffsetBack = stanzaLyricRows.length >= 2 ? 2 : 1;
      roleLabel = 'АБАБ';
    }
  } else if (scheme === 'AABB') {
    // 0: A, 1: A (pairs with 0 -> 1 back), 2: B, 3: B (pairs with 2 -> 1 back)
    if (quatrainSlot === 1 || quatrainSlot === 3 || forceManualTrigger) {
      targetOffsetBack = 1;
      roleLabel = quatrainSlot === 3 ? 'ААББ (4↔3)' : 'ААББ (2↔1)';
    }
  } else if (scheme === 'ABBA') {
    // 0: A, 1: B, 2: B (pairs with 1 -> 1 back), 3: A (pairs with 0 -> 3 back)
    if (quatrainSlot === 2) {
      targetOffsetBack = 1;
      roleLabel = 'АББА (3↔2)';
    } else if (quatrainSlot === 3 && stanzaLyricRows.length >= 3) {
      targetOffsetBack = 3;
      roleLabel = 'АББА (4↔1)';
    } else if (forceManualTrigger) {
      targetOffsetBack = 1;
      roleLabel = 'АББА';
    }
  } else if (scheme === 'AAA') {
    // All lines in stanza rhyme with the first line of the stanza
    const anchor = stanzaLyricRows[0];
    return {
      anchorRowId: anchor.row.id,
      anchorText: anchor.row.text,
      anchorWord: extractLastWord(anchor.row.text),
      rhymeSignature: anchor.metrics.rhymeSignature,
      targetSyllables: anchor.metrics.S,
      targetSEff: anchor.metrics.S_eff > 0 ? anchor.metrics.S_eff : anchor.metrics.S,
      schemeRoleLabel: 'ААА (до 1-го)',
    };
  } else {
    // 'AUTO': Find nearest unrhymed preceding line in stanza
    const lastIdx = stanzaLyricRows.length - 1;
    if (lastIdx >= 1) {
      const prev1 = stanzaLyricRows[lastIdx];
      const prev2 = stanzaLyricRows[lastIdx - 1];
      const alreadyPaired = compareRhymeSignatures(
        prev1.metrics.rhymeSignature,
        prev2.metrics.rhymeSignature
      );
      if (alreadyPaired) {
        // Previous two lines already form an AA pair; if there's an unclosed line before them or we start a new pair:
        if (lastIdx >= 2) {
          const prev3 = stanzaLyricRows[lastIdx - 2];
          if (!compareRhymeSignatures(prev3.metrics.rhymeSignature, prev2.metrics.rhymeSignature)) {
            targetOffsetBack = 3; // ABBA closure!
            roleLabel = 'Авто (кільце 4↔1)';
          }
        }
      }
    }
    if (targetOffsetBack === null) {
      // Check if 2 lines back is unrhymed (ABAB pattern) or 1 line back (AABB)
      if (stanzaLyricRows.length >= 2) {
        const last = stanzaLyricRows[stanzaLyricRows.length - 1];
        const twoBack = stanzaLyricRows[stanzaLyricRows.length - 2];
        const pair12 = compareRhymeSignatures(
          last.metrics.rhymeSignature,
          twoBack.metrics.rhymeSignature
        );
        if (!pair12 && quatrainSlot >= 2) {
          targetOffsetBack = 2;
          roleLabel = 'Авто (перехресна)';
        } else {
          targetOffsetBack = 1;
          roleLabel = 'Авто (суміжна)';
        }
      } else {
        targetOffsetBack = 1;
        roleLabel = 'Авто (до попереднього)';
      }
    }
  }

  if (targetOffsetBack === null) return null;
  const anchorIdx = stanzaLyricRows.length - targetOffsetBack;
  if (anchorIdx < 0 || anchorIdx >= stanzaLyricRows.length) return null;

  const anchor = stanzaLyricRows[anchorIdx];
  const fallbackTargetS = Math.max(4, Math.round((beats * 60 * 3.0) / Math.max(60, bpm)));

  const targetS = anchor.metrics.S > 0 ? anchor.metrics.S : fallbackTargetS;
  return {
    anchorRowId: anchor.row.id,
    anchorText: anchor.row.text,
    anchorWord: extractLastWord(anchor.row.text),
    rhymeSignature: anchor.metrics.rhymeSignature,
    targetSyllables: targetS,
    targetSEff: anchor.metrics.S_eff > 0 ? anchor.metrics.S_eff : targetS,
    schemeRoleLabel: roleLabel,
  };
}

/**
 * Fetches and ranks top rhyme candidates for a given anchor rhyme signature,
 * remaining syllables ΔS (window ±2 + fallback any syllables), anchor S_eff weight,
 * and current line prefix biomechanics.
 */
export async function queryAndRankRhymes(params: {
  rhymeSignature: string;
  anchorWord: string;
  deltaS: number;
  targetSEff?: number;
  linePrefixText: string;
  prefixWordFilter?: string;
  currentLineMetrics: ProsodyMetrics | null;
  bpm: number;
  beats: number;
  excludeVerbs?: boolean;
  includeNear?: boolean;
}): Promise<{ candidates: RankedRhymeCandidate[]; queryTimeMs: number; source: 'sqlite' | 'offline' }> {
  const {
    rhymeSignature,
    anchorWord,
    deltaS,
    targetSEff,
    linePrefixText,
    prefixWordFilter = '',
    currentLineMetrics,
    bpm,
    beats,
    excludeVerbs = false,
    includeNear = true,
  } = params;

  const t0 = performance.now();
  const cleanAnchor = anchorWord.toLowerCase().replace(/[\u0301'’ʼ‘`]/g, '').trim();
  const cleanPrefixFilter = prefixWordFilter.toLowerCase().replace(/[\u0301'’ʼ‘`]/g, '').trim();
  const clampedDeltaS = Math.max(1, Math.min(6, deltaS));
  const normSig = rhymeSignature
    .toLowerCase()
    .replace(/я/g, 'а')
    .replace(/ю/g, 'у')
    .replace(/є/g, 'е')
    .replace(/ї/g, 'і')
    .replace(/[\u0301'’ʼ‘`ь]/g, '');

  let rawCandidates: RawRhymeCandidate[] = [];
  let source: 'sqlite' | 'offline' = 'offline';

  // 1. Try sub-millisecond SQLite backend (/api/rhymes — strict same-stress cascade)
  try {
    const qs = new URLSearchParams({
      sig: rhymeSignature,
      deltaS: String(clampedDeltaS),
      anchorWord: cleanAnchor,
      excludeVerbs: excludeVerbs ? '1' : '0',
      includeNear: includeNear ? '1' : '0',
    });
    const resp = await fetch(`/api/rhymes?${qs.toString()}`);
    if (resp.ok) {
      const data = await resp.json();
      if (!data.fallback && Array.isArray(data.candidates) && data.candidates.length > 0) {
        rawCandidates = data.candidates;
        source = 'sqlite';
      }
    }
  } catch {
    // Offline fallback below
  }

  // 2. Offline fallback from fast in-browser rhyme index (/rhymes-fast.json — exact + same-stress near-rhymes)
  if (rawCandidates.length === 0) {
    await ensureFastBrowserBuckets();
    if (fastBrowserBuckets) {
      const seen = new Set<string>();
      const pushBucket = (
        sigKey: string,
        matchType: 'exact' | 'assonance',
        fixedDepth?: number,
        limitPerSig: number = 60
      ) => {
        const list = fastBrowserBuckets?.[sigKey] || [];
        let added = 0;
        for (const item of list) {
          if (added >= limitPerSig) break;
          if (item.w === cleanAnchor || seen.has(item.w)) continue;
          if (excludeVerbs && item.v === 1) continue;
          if (matchType === 'assonance' && Math.abs(item.s - clampedDeltaS) > 1) continue;
          seen.add(item.w);
          added++;
          rawCandidates.push({
            word: item.w,
            stressedWord: item.sw,
            rhymeSig: sigKey,
            syllableCount: item.s,
            singability: item.o,
            wordSeff: item.e ?? item.s * 1.15,
            onsetClass: decodeOnsetCode(item.oc),
            isVerb: item.v === 1,
            freqTier: item.f ?? 1,
            freqRank: item.r ?? 20000,
            rhymeDepth: fixedDepth ?? computeCascadeDepthClient(cleanAnchor, item.w, normSig),
            matchType,
          });
        }
      };

      pushBucket(normSig, 'exact', undefined, 60);
      if (includeNear) {
        const nearSigs = generateNearRhymeSignaturesClient(normSig);
        for (const ns of nearSigs) {
          pushBucket(ns.sig, 'assonance', ns.tier === 'close' ? 1.6 : 1.2, 8);
        }
      }
    }
  }

  // Filter by partial word prefix if user has started typing the last word
  if (cleanPrefixFilter.length > 0) {
    const filtered = rawCandidates.filter(c => c.word.startsWith(cleanPrefixFilter));
    if (filtered.length > 0) {
      rawCandidates = filtered;
    }
  }

  // 3. Phonetic Cascade + Meter Window (ΔS ± 2) + Biomechanical S_eff Balance + Light Frequency Tie-Breaker
  const currentSEff = currentLineMetrics?.S_eff ?? 0;
  const effectiveTargetSEff = targetSEff && targetSEff > 0 ? targetSEff : currentSEff + clampedDeltaS * 1.1;

  const ranked: RankedRhymeCandidate[] = rawCandidates.map(cand => {
    const meterDiff = Math.abs(cand.syllableCount - clampedDeltaS);
    const exactMeterMatch = meterDiff === 0;
    const rhymeDepth = cand.rhymeDepth ?? computeCascadeDepthClient(cleanAnchor, cand.word, normSig);
    const wordSeff = cand.wordSeff ?? cand.syllableCount * 1.15;

    const junction = evaluateJunctionBiomechanics(
      linePrefixText,
      cand.onsetClass,
      cand.syllableCount,
      cand.singability,
      currentLineMetrics,
      bpm,
      beats
    );

    // 1) Syllable window priority: exact ΔS (+1000), ΔS ± 1 (+680), ΔS ± 2 (+480), Step 5 any syllables (+200)
    const meterScore =
      meterDiff === 0 ? 1000 : meterDiff === 1 ? 680 : meterDiff === 2 ? 480 : 200;

    // 2) 5-level phonetic cascade depth (live exact rhymes always #1; live close/near same-stress follow above rare archaisms):
    //    5.0 (-юдей/-удей) > 4.0 (-ідей/-адей) > 3.x (-дей / paired -тей) > 2.0 (-ей/-ате) > 1.6 (close: ха́ті/вла́ді) > 1.2 (near: ма́пі/зна́ки)
    const depthScore =
      cand.matchType === 'exact'
        ? rhymeDepth >= 5.0
          ? 420
          : rhymeDepth >= 4.0
            ? 320
            : rhymeDepth >= 3.0
              ? 180 + (rhymeDepth - 3.0) * 120
              : 60
        : rhymeDepth >= 1.5
          ? 20
          : -5;

    // 3) Biomechanical bar weight balance (S_eff matching anchor line weight) + junction smoothness
    const projectedSEff = currentSEff + wordSeff;
    const seffDiff = Math.abs(projectedSEff - effectiveTargetSEff);
    const seffScore = Math.max(-90, 120 - seffDiff * 45);
    const junctionScore = (junction.warning ? -140 : 80) + junction.biomechanicalScore * 0.6;

    // 4) Smooth natural-language frequency tie-breaker (separates live words from ultra-rare archaisms)
    const fRank = cand.freqRank ?? (cand.freqTier === 1 ? 10000 : cand.freqTier === 2 ? 70000 : 250000);
    const freqScore =
      fRank <= 25000
        ? 110 + Math.max(0, 30 - Math.log10(Math.max(10, fRank)) * 6)
        : fRank <= 85000
          ? 75 + Math.max(0, (85000 - fRank) / 3000)
          : fRank <= 150000
            ? 45
            : 15;

    const totalRankScore = meterScore + depthScore + seffScore + junctionScore + freqScore;

    return {
      ...cand,
      rhymeDepth,
      wordSeff,
      meterDiff,
      exactMeterMatch,
      junction,
      totalRankScore: Math.round(totalRankScore * 10) / 10,
    };
  });

  ranked.sort((a, b) => b.totalRankScore - a.totalRankScore);

  const queryTimeMs = Math.round((performance.now() - t0) * 100) / 100;
  return {
    candidates: ranked.slice(0, 25),
    queryTimeMs,
    source,
  };
}
