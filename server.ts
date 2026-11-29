import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

// Built-in Node 22 SQLite (node:sqlite DatabaseSync)
let rhymeDb: any = null;
let stmtWindow: any = null;
let stmtAnySyllables: any = null;

function initRhymeDatabase() {
  if (rhymeDb) return rhymeDb;
  try {
    const dbPath = path.join(__dirname, 'data', 'rhymes.db');
    if (!fs.existsSync(dbPath)) {
      console.warn('[RhymeDB] /data/rhymes.db not found yet.');
      return null;
    }
    const { DatabaseSync } = require('node:sqlite');
    rhymeDb = new DatabaseSync(dbPath, { readOnly: true });
    stmtWindow = rhymeDb.prepare(`
      SELECT word, stressed_word, rhyme_sig, stressed_vowel, clause_syllables,
             syllable_count, singability, word_seff, onset_class, is_verb, freq_tier, freq_rank
      FROM words
      WHERE rhyme_sig = ?
        AND syllable_count = ?
        AND word != ?
      ORDER BY freq_tier ASC, freq_rank ASC
      LIMIT ?
    `);
    stmtAnySyllables = rhymeDb.prepare(`
      SELECT word, stressed_word, rhyme_sig, stressed_vowel, clause_syllables,
             syllable_count, singability, word_seff, onset_class, is_verb, freq_tier, freq_rank
      FROM words
      WHERE rhyme_sig = ?
        AND word != ?
      ORDER BY freq_tier ASC, freq_rank ASC
      LIMIT 80
    `);
    console.log('[RhymeDB] Loaded /data/rhymes.db via node:sqlite (read-only)');
    return rhymeDb;
  } catch (err) {
    console.warn('[RhymeDB] Failed to open /data/rhymes.db:', err);
    return null;
  }
}

const VOWELS_SET = new Set(['а', 'е', 'є', 'и', 'і', 'ї', 'о', 'у', 'ю', 'я']);
const DEIOT: Record<string, string> = { я: 'а', ю: 'у', є: 'е', ї: 'і' };

// Voiced <-> voiceless / phonetically paired support consonants in Ukrainian
const VOICING_PAIRS: Record<string, string[]> = {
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

function normalizeRhymeSig(sig: string): {
  normSig: string;
  stressedVowel: string;
  clauseSyllables: number;
} {
  const clean = sig
    .toLowerCase()
    .replace(/[\u0301'’ʼ‘`ь]/g, '')
    .trim();
  const vowels: string[] = [];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (VOWELS_SET.has(ch)) {
      vowels.push(DEIOT[ch] || ch);
    }
  }
  const firstCh = clean[0] || 'а';
  const stressedVowel = DEIOT[firstCh] || vowels[0] || 'а';
  const normSig = stressedVowel + clean.slice(1);
  return {
    normSig,
    stressedVowel,
    clauseSyllables: Math.max(1, vowels.length),
  };
}

function normalizePhoneticWord(word: string): string {
  const clean = word.toLowerCase().replace(/[\u0301'’ʼ‘`ь]/g, '').trim();
  let out = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    out += DEIOT[ch] || ch;
  }
  return out;
}

function extractSupportContext(word: string, normSig: string): { supportCons: string; preVowel: string } {
  const normW = normalizePhoneticWord(word);
  let left = normW;
  if (normSig && normW.endsWith(normSig)) {
    left = normW.slice(0, normW.length - normSig.length);
  } else if (normSig && normW.length > normSig.length) {
    left = normW.slice(0, normW.length - normSig.length);
  } else {
    left = '';
  }
  if (!left) return { supportCons: '', preVowel: '' };

  const lastChar = left[left.length - 1];
  if (VOWELS_SET.has(lastChar)) {
    return { supportCons: '', preVowel: DEIOT[lastChar] || lastChar };
  }
  const supportCons = lastChar;
  const prevChar = left.length >= 2 ? left[left.length - 2] : '';
  const preVowel = VOWELS_SET.has(prevChar) ? (DEIOT[prevChar] || prevChar) : '';
  return { supportCons, preVowel };
}

/**
 * 5-level phonetic rhyme cascade depth (strictly within exact stressed clause):
 *   5.0 : exact pre-stress vowel + exact support consonant + clause (люде́й -> груде́й / суде́й)
 *   4.0 : any pre-stress vowel + exact support consonant + clause   (люде́й -> іде́й / злоде́й)
 *   3.4 : exact pre-stress vowel + voiced/voiceless paired consonant (люде́й -> путе́й)
 *   3.2 : exact support consonant after consonant cluster            (люде́й -> вожде́й / дожде́й)
 *   3.1 : any pre-stress vowel + voiced/voiceless paired consonant   (люде́й -> діте́й / госте́й)
 *   3.0 : voiced/voiceless paired consonant after cluster            (люде́й -> страсте́й / смерте́й)
 *   2.0 : exact stressed clause only                                 (люде́й -> оче́й / ноче́й / поле́й / кле́й)
 */
function computeCascadeDepth(
  anchorCtx: { supportCons: string; preVowel: string },
  candidateWord: string,
  normSig: string
): number {
  if (!anchorCtx.supportCons && !anchorCtx.preVowel) return 2.0;
  const candCtx = extractSupportContext(candidateWord, normSig);

  if (anchorCtx.supportCons) {
    if (candCtx.supportCons === anchorCtx.supportCons) {
      if (anchorCtx.preVowel && candCtx.preVowel === anchorCtx.preVowel) {
        return 5.0; // -юдей / -удей
      }
      if (candCtx.preVowel) {
        return 4.0; // -ідей / -адей / -одей / -едей
      }
      return 3.2; // -дей after consonant
    }
    const paired = VOICING_PAIRS[anchorCtx.supportCons];
    if (paired && candCtx.supportCons && paired.includes(candCtx.supportCons)) {
      if (anchorCtx.preVowel && candCtx.preVowel === anchorCtx.preVowel) {
        return 3.4; // -утей (путе́й)
      }
      if (candCtx.preVowel) {
        return 3.1; // -ітей / -отей (діте́й / госте́й)
      }
      return 3.0; // -тей (страсте́й / смерте́й)
    }
    return 2.0;
  }

  // Anchor has vowel directly before stressed clause
  if (anchorCtx.preVowel && candCtx.preVowel === anchorCtx.preVowel) {
    return 4.0;
  }
  return 2.0;
}

const UNSTRESSED_VOWEL_ALTS: Record<string, string[]> = {
  е: ['і', 'и'],
  и: ['і', 'е'],
  і: ['и', 'е'],
  о: ['у'],
  у: ['о'],
  а: ['о'],
};

// Articulatory consonant classes for natural sung/rap near-rhymes (e.g. бра́те <-> ма́пі / зна́ки)
const CONSONANT_ARTICULATION_CLASSES: string[][] = [
  ['т', 'п', 'к'], // voiceless stops
  ['д', 'б', 'г', 'ґ'], // voiced stops
  ['с', 'ш', 'ф', 'х', 'ц', 'ч'], // voiceless fricatives & affricates
  ['з', 'ж', 'в'], // voiced fricatives
  ['н', 'м', 'л', 'р'], // sonorants
];

/**
 * Generates phonetically consonant near-rhyme signatures that strictly preserve
 * the stressed vowel and stress position (clause_syllables >= 2), e.g.:
 *   ате -> close: [аті, ати, аде, аді, ади] (ха́ті, бра́ти, вла́ді)
 *       -> near:  [апе, апі, апи, аке, акі, аки] (ма́пі, ла́пі, зна́ки)
 */
function generateNearRhymeSignatures(
  normSig: string,
  clauseSyllables: number
): { sig: string; tier: 'close' | 'near' }[] {
  if (clauseSyllables < 2 || normSig.length < 3) return [];

  // Find the first vowel (stressed) and the next vowel (first post-tonic vowel)
  const v0 = normSig[0];
  let secondVIdx = -1;
  for (let i = 1; i < normSig.length; i++) {
    if (VOWELS_SET.has(normSig[i])) {
      secondVIdx = i;
      break;
    }
  }
  if (secondVIdx <= 1) return [];

  const midCons = normSig.slice(1, secondVIdx);
  const v1Raw = normSig[secondVIdx];
  const v1 = DEIOT[v1Raw] || v1Raw;
  const tail = normSig.slice(secondVIdx + 1);
  const vowelVariants = [v1, ...(UNSTRESSED_VOWEL_ALTS[v1] || [])];

  const out: { sig: string; tier: 'close' | 'near' }[] = [];
  const seen = new Set<string>([normSig]);
  const pushSig = (s: string, tier: 'close' | 'near') => {
    if (!seen.has(s)) {
      seen.add(s);
      out.push({ sig: s, tier });
    }
  };

  // 1) Close tier: same consonant(s) with reduced post-tonic vowel (ате -> аті, ати)
  for (const vv of vowelVariants) {
    pushSig(v0 + midCons + vv + tail, 'close');
  }

  // 2) Single intervocalic consonant substitutions (voicing pair -> close; same articulation class -> near)
  if (midCons.length === 1) {
    const c = midCons;
    const voicingPeers = VOICING_PAIRS[c] || [];
    for (const peer of voicingPeers) {
      for (const vv of vowelVariants) {
        pushSig(v0 + peer + vv + tail, 'close');
      }
    }
    const artClass = CONSONANT_ARTICULATION_CLASSES.find(cls => cls.includes(c));
    if (artClass) {
      for (const peer of artClass) {
        if (peer === c) continue;
        for (const vv of vowelVariants) {
          pushSig(v0 + peer + vv + tail, 'near');
        }
      }
    }
  } else if (midCons.length === 2) {
    // Allow voicing pair on the final consonant of a 2-char cluster (e.g. асте -> асті / асті / асді)
    const c0 = midCons[0];
    const c1 = midCons[1];
    for (const peer of VOICING_PAIRS[c1] || []) {
      for (const vv of vowelVariants) {
        pushSig(v0 + c0 + peer + vv + tail, 'close');
      }
    }
  }

  return out.slice(0, 18);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());
  initRhymeDatabase();

  // Sub-millisecond SQLite Cascade Rhyme Lookup Endpoint (strict exact stress match only)
  app.get('/api/rhymes', (req, res) => {
    const t0 = performance.now();
    const rawSig = String(req.query.sig || '').trim();
    const deltaS = Math.max(1, Math.min(6, Number(req.query.deltaS) || 2));
    const anchorWord = String(req.query.anchorWord || '')
      .toLowerCase()
      .replace(/[\u0301'’ʼ‘`]/g, '')
      .trim();
    const excludeVerbs = req.query.excludeVerbs === '1';
    const includeNear = req.query.includeNear !== '0';

    if (!rawSig) {
      res.json({ candidates: [], queryTimeMs: 0 });
      return;
    }

    const db = initRhymeDatabase();
    if (!db || !stmtWindow || !stmtAnySyllables) {
      res.json({ candidates: [], queryTimeMs: 0, fallback: true });
      return;
    }

    const { normSig, clauseSyllables } = normalizeRhymeSig(rawSig);
    const anchorCtx = anchorWord
      ? extractSupportContext(anchorWord, normSig)
      : { supportCons: '', preVowel: '' };

    try {
      // Exact index scans (zero SQLite temp B-tree sort!) across ΔS ± 2 window
      const exactRows = stmtWindow.all(normSig, deltaS, anchorWord, 220) as any[];
      const adj1Rows: any[] = [];
      for (const s of [deltaS - 1, deltaS + 1]) {
        if (s >= 1 && s <= 6) {
          adj1Rows.push(...(stmtWindow.all(normSig, s, anchorWord, 120) as any[]));
        }
      }
      const adj2Rows: any[] = [];
      for (const s of [deltaS - 2, deltaS + 2]) {
        if (s >= 1 && s <= 6) {
          adj2Rows.push(...(stmtWindow.all(normSig, s, anchorWord, 60) as any[]));
        }
      }

      const seen = new Set<string>();
      const scoreBucket = (
        rows: any[],
        inWindow: boolean,
        matchKind: 'exact' | 'close' | 'near' = 'exact'
      ) => {
        const list: any[] = [];
        for (const r of rows) {
          if (!r || !r.word || r.word === anchorWord) continue;
          if (excludeVerbs && r.is_verb === 1) continue;
          if (seen.has(r.word)) continue;
          seen.add(r.word);

          const rhymeDepth =
            matchKind === 'exact'
              ? computeCascadeDepth(anchorCtx, r.word, normSig)
              : matchKind === 'close'
                ? 1.6
                : 1.2;
          const meterDiff = Math.abs(r.syllable_count - deltaS);
          const freqTier = Number(r.freq_tier) || 3;
          const freqRank = Number(r.freq_rank) || 999999;

          const meterScore =
            meterDiff === 0 ? 1000 : meterDiff === 1 ? 680 : meterDiff === 2 ? 480 : 200;
          const depthScore =
            matchKind === 'exact'
              ? rhymeDepth >= 5.0
                ? 420
                : rhymeDepth >= 4.0
                  ? 320
                  : rhymeDepth >= 3.0
                    ? 180 + (rhymeDepth - 3.0) * 120
                    : 60
              : matchKind === 'close'
                ? 20
                : -5;
          const freqBonus =
            freqRank <= 25000
              ? 110 + Math.max(0, 30 - Math.log10(Math.max(10, freqRank)) * 6)
              : freqRank <= 85000
                ? 75 + Math.max(0, (85000 - freqRank) / 3000)
                : freqRank <= 150000
                  ? 45
                  : 15;
          const preScore = meterScore + depthScore + freqBonus + (r.singability || 50) * 0.4 + (inWindow ? 10 : 0);

          list.push({
            word: r.word,
            stressedWord: r.stressed_word,
            rhymeSig: r.rhyme_sig,
            syllableCount: r.syllable_count,
            singability: r.singability,
            wordSeff: Number(r.word_seff) || r.syllable_count * 1.15,
            onsetClass: r.onset_class,
            isVerb: Boolean(r.is_verb),
            freqTier,
            freqRank,
            rhymeDepth,
            matchType: matchKind === 'exact' ? ('exact' as const) : ('assonance' as const),
            _preScore: preScore,
          });
        }
        list.sort((a, b) => b._preScore - a._preScore);
        return list;
      };

      const exactScored = scoreBucket(exactRows, true, 'exact');
      const adj1Scored = scoreBucket(adj1Rows, true, 'exact');
      const adj2Scored = scoreBucket(adj2Rows, true, 'exact');

      // Same-stress near-rhyme cascade for multi-syllable clauses (e.g., бра́те -> ха́ті / вла́ді / ма́пі)
      // Sample top words per near signature so one large bucket (e.g. -аки) does not drown out -апі (ма́пі)
      let nearScored: any[] = [];
      if (includeNear && clauseSyllables >= 2) {
        const nearSigs = generateNearRhymeSignatures(normSig, clauseSyllables);
        const closeList: any[] = [];
        const nearList: any[] = [];
        for (const ns of nearSigs) {
          const rowsExactS = stmtWindow.all(ns.sig, deltaS, anchorWord, 12) as any[];
          const scoredSig = scoreBucket(rowsExactS, true, ns.tier);
          if (ns.tier === 'close') {
            closeList.push(...scoredSig.slice(0, 4));
          } else {
            nearList.push(...scoredSig.slice(0, 3));
          }
          if (scoredSig.length < 2 && deltaS + 1 <= 6) {
            const rowsPlus1 = stmtWindow.all(ns.sig, deltaS + 1, anchorWord, 4) as any[];
            const scoredPlus1 = scoreBucket(rowsPlus1, true, ns.tier);
            if (ns.tier === 'close') closeList.push(...scoredPlus1.slice(0, 2));
            else nearList.push(...scoredPlus1.slice(0, 2));
          }
        }
        closeList.sort((a, b) => b._preScore - a._preScore);
        nearList.sort((a, b) => b._preScore - a._preScore);
        nearScored = [...closeList.slice(0, 14), ...nearList.slice(0, 14)];
      }

      // Combine balanced pool (exact ΔS leads, then same-stress near-rhymes, plus ±1 and ±2)
      const combined = [
        ...exactScored.slice(0, 26),
        ...nearScored.slice(0, 24),
        ...adj1Scored.slice(0, 12),
        ...adj2Scored.slice(0, 6),
      ];

      // Step 5 fallback: if pool is still small, append any syllable count with exact stress
      if (combined.length < 30) {
        const anyRows = stmtAnySyllables.all(normSig, anchorWord) as any[];
        const anyScored = scoreBucket(anyRows, false, 'exact');
        combined.push(...anyScored.slice(0, 30 - combined.length));
      }

      combined.sort((a, b) => b._preScore - a._preScore);

      const candidates = combined.slice(0, 60).map(({ _preScore, ...rest }) => rest);
      const queryTimeMs = Math.round((performance.now() - t0) * 1000) / 1000;
      res.json({
        candidates,
        queryTimeMs,
        normSig,
      });
    } catch (err) {
      console.error('[/api/rhymes] Query error:', err);
      res.status(500).json({ candidates: [], error: 'SQLite query failed' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[B-NoTe Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
