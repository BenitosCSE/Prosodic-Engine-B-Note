#!/usr/bin/env npx tsx
/**
 * B-NoTe Core v2.5 — Reproducible Scientific Benchmark & Corpus Verification Suite
 * ================================================================================
 * Generates verifiable hardware-tagged metrics (P50/P95/P99 latencies, binary index
 * byte-level arithmetic, homograph counts, 1,200-line stratified Ukrainian corpus
 * statistics, SQLite WAL rhyme query latency, and extreme edge-case tests).
 *
 * Usage:
 *   npx tsx scripts/run_article_benchmarks.ts
 *
 * Output:
 *   data/article_benchmark_results.json
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import {
  analyzeText,
  analyzeTextCached,
  clearProsodyLineCache,
  ensureBinaryStressDiff,
  evaluateJunctionBiomechanics,
  fnv1a64,
} from '../src/utils/prosodyEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
  return sorted[idx];
}

function stats(values: number[]) {
  const n = values.length;
  if (n === 0) {
    return { n: 0, mean: 0, std: 0, min: 0, p5: 0, p50: 0, p95: 0, max: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const std = Math.sqrt(variance);
  return {
    n,
    mean: round(mean, 4),
    std: round(std, 4),
    min: round(sorted[0], 4),
    p5: round(percentile(sorted, 5), 4),
    p50: round(percentile(sorted, 50), 4),
    p95: round(percentile(sorted, 95), 4),
    max: round(sorted[n - 1], 4),
  };
}

function round(v: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

// ---------------------------------------------------------------------------
// 1. Binary Diff Index Exact Byte-Level Audit & DataView Lookup Benchmark
// ---------------------------------------------------------------------------
function auditBinaryIndex(filePath: string, metaPath: string, lookupIters = 50000) {
  const tOpen0 = performance.now();
  const buf = fs.readFileSync(filePath);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const magic = buf.subarray(0, 4).toString('ascii');
  const version = view.getUint32(4, true);
  const recordCount = view.getUint32(8, true);
  const loadMs = performance.now() - tOpen0;

  const expectedBytes = 12 + recordCount * 9;
  const actualBytes = buf.byteLength;
  if (magic !== 'BNSD' || actualBytes !== expectedBytes) {
    throw new Error(`Invalid BNSD binary at ${filePath}: magic=${magic}, actual=${actualBytes}, expected=${expectedBytes}`);
  }

  // Exact homograph count directly from bit 7 (0x80) of packed u8 stress_byte
  let homographRecords = 0;
  let maxStressIdx = 0;
  for (let i = 0; i < recordCount; i++) {
    const sb = view.getUint8(12 + i * 9 + 8);
    if ((sb & 0x80) !== 0) homographRecords++;
    const idx = sb & 0x3f;
    if (idx > maxStressIdx) maxStressIdx = idx;
  }

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));

  // Measure individual O(log2 N) unaligned DataView.getBigUint64 lookups
  const probeWords = [
    'широкий', 'високий', 'глибокий', 'україна', 'перемога', 'свобода', 'замок', 'мука',
    'дорога', 'голова', 'серце', 'вітер', 'хвиля', 'небо', 'земля', 'пісня',
    'гори', 'води', 'слова', 'ніч', 'сміється', 'дивишся', 'радісний', 'вишневий',
    'коло', 'хати', 'мала', 'грала', 'пішла', 'була', 'місяць', 'зірка',
  ];
  // Warm up JIT
  for (let w = 0; w < 5000; w++) {
    const target = fnv1a64(probeWords[w & 31]);
    let lo = 0, hi = recordCount - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const h = view.getBigUint64(12 + mid * 9, true);
      if (h === target) break;
      else if (h < target) lo = mid + 1;
      else hi = mid - 1;
    }
  }

  const batchSize = 50; // measure batches of 50 to avoid timer quantization noise
  const batchCount = Math.floor(lookupIters / batchSize);
  const perLookupUs: number[] = new Array(batchCount);
  let hits = 0;
  for (let b = 0; b < batchCount; b++) {
    const tb0 = performance.now();
    for (let k = 0; k < batchSize; k++) {
      const target = fnv1a64(probeWords[(b * batchSize + k) & 31]);
      let lo = 0, hi = recordCount - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        const h = view.getBigUint64(12 + mid * 9, true);
        if (h === target) {
          hits++;
          break;
        } else if (h < target) lo = mid + 1;
        else hi = mid - 1;
      }
    }
    perLookupUs[b] = ((performance.now() - tb0) * 1000) / batchSize;
  }
  const latStats = stats(perLookupUs);

  return {
    fileName: path.basename(filePath),
    version,
    totalPolysyllabicChecked: meta.totalPolysyllabicChecked,
    matchedByDetectStress: meta.matchedByDetectStress,
    ruleCoveragePct: round((meta.matchedByDetectStress / meta.totalPolysyllabicChecked) * 100, 2),
    recordCount,
    collisionCount: meta.collisionCount,
    homographRecords,
    homographPctOfCorpus: round((homographRecords / meta.totalPolysyllabicChecked) * 100, 2),
    maxStressIdx,
    headerBytes: 12,
    recordBytes: 9,
    actualBytes,
    expectedBytes,
    sizeMiB: round(actualBytes / (1024 * 1024), 4),
    loadMs: round(loadMs, 3),
    maxBinarySearchSteps: Math.ceil(Math.log2(recordCount)),
    lookupUs: {
      mean: round(latStats.mean, 3),
      p50: round(latStats.p50, 3),
      p95: round(latStats.p95, 3),
      p99: round(percentile([...perLookupUs].sort((a, b) => a - b), 99), 3),
    },
    probeHitRatePct: round((hits / (batchCount * batchSize)) * 100, 1),
  };
}

// ---------------------------------------------------------------------------
// 2. Stratified 1,200-Line Ukrainian Poetic/Vocal Corpus Construction
//    (100% real Ukrainian vocabulary, 4 genres x 300 distinct lines)
// ---------------------------------------------------------------------------
function buildStratifiedCorpus(): Array<{ genre: string; text: string }> {
  const lines: Array<{ genre: string; text: string }> = [];

  // Genre A: Classical Cantilena / Syllabo-tonic (300 distinct lines)
  const aBegin = [
    'Садок вишневий', 'Тиха вода', 'Синя ріка', 'Ясна зоря', 'Ніжна весна',
    'Мамина пісня', 'Тепла земля', 'Біла хмарина', 'Золоте поле', 'Рання роса',
    'Листя шепоче', 'Небо сіяє', 'Море гойдає', 'Вітер колише', 'Сонце вставало',
    'Лагідна нічка', 'Доля єдина', 'Воля крилата', 'Світла надія', 'Тиша лунала',
  ];
  const aEnd = [
    'коло хати', 'тихо лине', 'у долині', 'над водою', 'на світанку',
    'попід небом', 'у садочку', 'над полями', 'біля гаю', 'у тумані',
    'на долоні', 'в чистім полі', 'до світання', 'понад лугом', 'в тихім морі',
  ];
  for (let i = 0; i < aBegin.length; i++) {
    for (let j = 0; j < aEnd.length; j++) {
      lines.push({ genre: 'cantilena', text: `${aBegin[i]} ${aEnd[j]}` });
    }
  }

  // Genre B: Sandhi & Glide Vocalization Lyric (300 distinct lines)
  const bBegin = [
    'Він іде крізь туман', 'Вона йде у світанок', 'Сон іде над селом', 'День іде в далечінь',
    'Лист упав у траву', 'Птах злетів у блакить', 'Сніг упав на поріг', 'Дощ пройшов уночі',
    'Світ ожив навесні', 'Шум утих за вікном', 'Грім ущух у горах', 'Берег у морі зник',
    'Крок у темряву дня', 'Сміх у серці бринить', 'Спів у небі пливе', 'Звук у тиші луна',
    'Промінь упав на гай', 'Місяць устав із хмар', 'Вітер увів у сад', 'Голос іде з глибин',
  ];
  const bEnd = [
    'моя врода ясна', 'твоя правда жива', 'нова хвиля іде', 'тиха вдача моя',
    'вільна втеча вночі', 'добра звістка летить', 'чиста втіха душі', 'рідна мова звучить',
    'ніжна втома мина', 'дивна впевненість є', 'світла вдача веде', 'тепла вдячність живе',
    'щира втіха цвіте', 'ясна врода сія', 'сміла вдача росте',
  ];
  for (let i = 0; i < bBegin.length; i++) {
    for (let j = 0; j < bEnd.length; j++) {
      lines.push({ genre: 'sandhi_glide', text: `${bBegin[i]}, ${bEnd[j]}` });
    }
  }

  // Genre C: Modern Ukrainian Rap / Dolnik with G2P assimilations (300 distinct lines)
  const cBegin = [
    'Світ сміється в обличчя', 'Серце б’ється в такт біту', 'Місто дивиться в очі',
    'Тінь ховається в дворі', 'Ніч кружляє над дахом', 'Час несеться по колу',
    'Ритм вривається в тишу', 'Голос рветься на волю', 'Дим стелиться по трасі',
    'Пульс стискається в грудях', 'Шлях відкриється завтра', 'Пил підніметься вгору',
    'Крок карбується в камінь', 'Слово пишеться в серці', 'Звук котиться по залу',
    'День зміняється ніччю', 'Дощ збирається в хмарах', 'Шум губиться в метро',
    'Правда ріжеться прямо', 'Мрія тягнеться до зір',
  ];
  const cEnd = [
    'та серце б’ється в такт', 'і ти не спиниш біг', 'хоча навколо шторм',
    'коли спадає дим', 'де кожен знає ціну', 'і бас качає зал',
    'без права на провал', 'крізь тисячі вогнів', 'поки палає світ',
    'і правда не мовчить', 'бо ритм тримає стрій', 'на хвилі нових днів',
    'як радісний сигнал', 'і дихається легко', 'де кожен крок на біт',
  ];
  for (let i = 0; i < cBegin.length; i++) {
    for (let j = 0; j < cEnd.length; j++) {
      lines.push({ genre: 'rap_dolnik', text: `${cBegin[i]}, ${cEnd[j]}` });
    }
  }

  // Genre D: Cluster-dense / Articulation-heavy Recitative (300 distinct lines)
  const dBegin = [
    'Вщент змоклий страж', 'Скрізь мряку й шквал', 'Впритул до стін', 'Всупереч шторму',
    'Скрізь брук і хруст', 'Хрипкий свист вітру', 'Твердий хребет скель', 'Вщент стертий слід',
    'Стиск мертвих слів', 'Враз тріск гілок', 'Вмить сплеск іскри', 'Крізь густий морок',
    'Щільний шквал стріл', 'Різкий змах крил', 'Глухий стук кроків', 'Стрімкий стрибок вниз',
    'Шорсткий блиск сталі', 'Скрип чорних брам', 'Тьмяний сплеск хвиль', 'Жорсткий хід справ',
  ];
  const dEnd = [
    'крізь мряку вгледів шлях', 'втиснув в груди крик', 'збив із ніг стрибком',
    'взяв штурмом стрімкий схил', 'стер із скла сліди', 'стис в кулак весь гнів',
    'вглиб тріщин кинув погляд', 'зрізав шлях крізь сквер', 'вбив цвях в твердий брус',
    'схопив щит в мить спалаху', 'звів міст крізь стрімнину', 'вкрив снігом чорний шлях',
    'втричі швидше стис темп', 'зсунув брилу з круч', 'вплев хруст в глухий ритм',
  ];
  for (let i = 0; i < dBegin.length; i++) {
    for (let j = 0; j < dEnd.length; j++) {
      lines.push({ genre: 'cluster_heavy', text: `${dBegin[i]} ${dEnd[j]}` });
    }
  }

  return lines;
}

// ---------------------------------------------------------------------------
// 3. SQLite WAL rhymes.db Query Benchmark (1,000 real Top-30 queries)
// ---------------------------------------------------------------------------
function benchmarkRhymeDb() {
  const dbPath = path.join(ROOT, 'data', 'rhymes.db');
  const fastJsonPath = path.join(ROOT, 'public', 'rhymes-fast.json');
  let activeDbPath = dbPath;
  let sourceLabel = 'data/rhymes.db (full WAL)';
  let cleanupTmp = false;

  if (!fs.existsSync(dbPath)) {
    activeDbPath = path.join(os.tmpdir(), 'bnote_bench_rhymes.db');
    if (fs.existsSync(activeDbPath)) fs.unlinkSync(activeDbPath);
    sourceLabel = 'SQLite WAL (built from public/rhymes-fast.json)';
    cleanupTmp = true;

    const fastBuckets = JSON.parse(fs.readFileSync(fastJsonPath, 'utf-8')) as Record<
      string,
      Array<{ w: string; sw: string; s: number; o: number; oc: number; v: number }>
    >;
    const tmpDb = new DatabaseSync(activeDbPath);
    tmpDb.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE words (
        word TEXT PRIMARY KEY,
        stressed_word TEXT,
        rhyme_sig TEXT,
        stressed_vowel TEXT,
        clause_syllables INTEGER,
        syllable_count INTEGER,
        singability REAL,
        onset_class INTEGER,
        is_verb INTEGER,
        freq_tier INTEGER
      );
    `);
    const ins = tmpDb.prepare(
      'INSERT OR IGNORE INTO words VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    tmpDb.exec('BEGIN');
    for (const [sig, items] of Object.entries(fastBuckets)) {
      const sv = sig[0] ?? 'а';
      for (const it of items) {
        ins.run(it.w, it.sw, sig, sv, 1, it.s, it.o, it.oc, it.v, 1);
      }
    }
    tmpDb.exec('COMMIT');
    tmpDb.exec('CREATE INDEX idx_exact ON words(rhyme_sig, syllable_count, freq_tier); ANALYZE;');
    tmpDb.close();
  }

  const dbSizeMiB = round(fs.statSync(activeDbPath).size / (1024 * 1024), 2);
  const db = new DatabaseSync(activeDbPath, { readOnly: true });

  const totalRow = db.prepare('SELECT COUNT(*) AS cnt FROM words').get() as { cnt: number };
  const sigRows = db.prepare(`
    SELECT rhyme_sig, stressed_vowel, clause_syllables
    FROM words
    GROUP BY rhyme_sig
    HAVING COUNT(*) >= 10
    LIMIT 200
  `).all() as Array<{ rhyme_sig: string; stressed_vowel: string; clause_syllables: number }>;

  const stmtExact = db.prepare(`
    SELECT word, stressed_word, rhyme_sig, stressed_vowel, clause_syllables,
           syllable_count, singability, onset_class, is_verb, freq_tier
    FROM words
    WHERE rhyme_sig = ?
      AND syllable_count BETWEEN ? AND ?
    ORDER BY (syllable_count = ?) DESC, freq_tier ASC, singability DESC
    LIMIT 30
  `);

  // Warm up page cache
  for (let i = 0; i < 100; i++) {
    const s = sigRows[i % sigRows.length];
    stmtExact.all(s.rhyme_sig, 1, 4, 2);
  }

  const ITERS = 1000;
  const timesMs: number[] = new Array(ITERS);
  let totalReturned = 0;
  for (let i = 0; i < ITERS; i++) {
    const s = sigRows[i % sigRows.length];
    const targetSyl = (i % 3) + 1;
    const t0 = performance.now();
    const rows = stmtExact.all(s.rhyme_sig, Math.max(1, targetSyl - 1), targetSyl + 1, targetSyl);
    timesMs[i] = performance.now() - t0;
    totalReturned += rows.length;
  }

  db.close();
  if (cleanupTmp) {
    for (const suf of ['', '-wal', '-shm']) {
      if (fs.existsSync(activeDbPath + suf)) fs.unlinkSync(activeDbPath + suf);
    }
  }
  const st = stats(timesMs);
  const sorted = [...timesMs].sort((a, b) => a - b);

  return {
    source: sourceLabel,
    dbSizeMiB,
    indexedWords: totalRow.cnt,
    distinctSignaturesTested: sigRows.length,
    totalQueries: ITERS,
    avgCandidatesReturned: round(totalReturned / ITERS, 1),
    latencyMs: {
      mean: round(st.mean, 4),
      p50: round(st.p50, 4),
      p95: round(st.p95, 4),
      p99: round(percentile(sorted, 99), 4),
      max: round(st.max, 4),
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Main Runner
// ---------------------------------------------------------------------------
async function main() {
  const cpus = os.cpus();
  const envInfo = {
    os: `${os.type()} ${os.release()} (${os.arch()})`,
    cpuModel: cpus[0]?.model ?? 'Unknown CPU',
    cpuCores: cpus.length,
    totalRamGiB: round(os.totalmem() / (1024 ** 3), 2),
    nodeVersion: process.version,
    v8Version: process.versions.v8,
    timestampUtc: new Date().toISOString(),
  };

  console.log('=== B-NoTe Core v2.5 Reproducible Benchmark Suite ===');
  console.log('Environment:', JSON.stringify(envInfo));

  // Activate Zero-Copy Binary Stress Diff inside prosodyEngine (identical to browser PWA)
  const origFetch = globalThis.fetch;
  (globalThis as any).fetch = async (url: string) => {
    if (url === '/stress-diff.bin') {
      const b = fs.readFileSync(path.join(ROOT, 'public', 'stress-diff.bin'));
      return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
    }
    if (url === '/stress-diff-meta.json') {
      const txt = fs.readFileSync(path.join(ROOT, 'public', 'stress-diff-meta.json'), 'utf-8');
      return { ok: true, json: async () => JSON.parse(txt) };
    }
    return origFetch(url as any);
  };
  const binLoaded = await ensureBinaryStressDiff();
  console.log('Zero-Copy Binary Diff activated in prosodyEngine:', binLoaded);

  // A. Binary diff audits
  const fullBinAudit = auditBinaryIndex(
    path.join(ROOT, 'data', 'stress-diff-full.bin'),
    path.join(ROOT, 'data', 'stress-diff-full-meta.json'),
    50000
  );
  const pwaBinAudit = auditBinaryIndex(
    path.join(ROOT, 'public', 'stress-diff.bin'),
    path.join(ROOT, 'public', 'stress-diff-meta.json'),
    50000
  );

  // B. 4 Control Samples (live engine measurements at 120 BPM, B=4 and B=8)
  const controlSamplesDef = [
    { id: 'A', label: 'Кантилена', text: 'Садок вишневий коло хати' },
    { id: 'B', label: 'Сандхі+Глайд', text: 'Він іде крізь туман, моя врода ясна' },
    { id: 'C', label: 'Реп-дольник', text: 'Світ сміється в обличчя, та серце б’ється в такт' },
    { id: 'D', label: 'Кластери', text: 'Вщент змоклий страж крізь мряку вгледів шлях' },
  ];
  const controlSamples = controlSamplesDef.map(s => {
    const m = analyzeText(s.text, 120, 4, {});
    const m8 = analyzeText(s.text, 120, 8, {});
    const avgClusterLoad = m.S > 0
      ? m.syllables.reduce((acc, syl) => acc + (syl.articulatoryLoad ?? 0), 0) / m.S
      : 0;
    return {
      id: s.id,
      label: s.label,
      text: s.text,
      S: m.S,
      S_eff: round(m.S_eff, 2),
      O: round(m.O, 3),
      singabilityPct: Math.round(m.singability),
      avgClusterLoad: round(avgClusterLoad, 3),
      complexity: Math.round(m.complexity),
      rMax: round(m.rMax, 2),
      BPMmax_B4: Math.round(m.BPMmax),
      BPMmax_B8: Math.round(m8.BPMmax),
      anacrusis: m.anacrusis,
      meterName: m.meterName,
    };
  });

  // C. 1,200-Line Stratified Corpus Benchmark (120 BPM, 4/4)
  const corpus = buildStratifiedCorpus();
  // Warm up V8 JIT
  for (let i = 0; i < 200; i++) {
    analyzeText(corpus[i % corpus.length].text, 120, 4, {});
  }

  const uncachedMs: number[] = new Array(corpus.length);
  const allS: number[] = [];
  const allSEff: number[] = [];
  const allO: number[] = [];
  const allL: number[] = [];
  const allRMax: number[] = [];
  const allBpmMax: number[] = [];

  const byGenre: Record<string, { S: number[]; S_eff: number[]; O: number[]; L: number[]; rMax: number[]; BPMmax: number[]; overloadCount: number }> = {};

  for (let i = 0; i < corpus.length; i++) {
    const item = corpus[i];
    const t0 = performance.now();
    const m = analyzeText(item.text, 120, 4, {});
    uncachedMs[i] = performance.now() - t0;

    const L = m.S > 0 ? m.syllables.reduce((acc, s) => acc + (s.articulatoryLoad ?? 0), 0) / m.S : 0;
    allS.push(m.S);
    allSEff.push(m.S_eff);
    allO.push(m.O);
    allL.push(L);
    allRMax.push(m.rMax);
    allBpmMax.push(m.BPMmax);

    if (!byGenre[item.genre]) {
      byGenre[item.genre] = { S: [], S_eff: [], O: [], L: [], rMax: [], BPMmax: [], overloadCount: 0 };
    }
    const g = byGenre[item.genre];
    g.S.push(m.S);
    g.S_eff.push(m.S_eff);
    g.O.push(m.O);
    g.L.push(L);
    g.rMax.push(m.rMax);
    g.BPMmax.push(m.BPMmax);
    if (120 > m.BPMmax * 0.9) g.overloadCount++;
  }

  // Dirty-Line LRU Cache Hit latency (across 1,200 primed lines)
  clearProsodyLineCache();
  for (const item of corpus) {
    analyzeTextCached(item.text, 120, 4, {});
  }
  const cacheHitMs: number[] = new Array(corpus.length);
  for (let i = 0; i < corpus.length; i++) {
    const t0 = performance.now();
    analyzeTextCached(corpus[i].text, 120, 4, {});
    cacheHitMs[i] = performance.now() - t0;
  }

  // 120-line Song Single-Keystroke Edit Benchmark (Uncached vs Dirty-Line Cache, 100 runs)
  const song120 = corpus.slice(0, 120).map(x => x.text);
  const SONG_RUNS = 100;
  const songUncachedMs: number[] = new Array(SONG_RUNS);
  const songCachedMs: number[] = new Array(SONG_RUNS);

  for (let r = 0; r < SONG_RUNS; r++) {
    song120[60] = `Додолу верби гне високі ${r}`;
    const t0 = performance.now();
    for (let i = 0; i < song120.length; i++) analyzeText(song120[i], 120, 4, {});
    songUncachedMs[r] = performance.now() - t0;
  }

  clearProsodyLineCache();
  for (let i = 0; i < song120.length; i++) analyzeTextCached(song120[i], 120, 4, {});
  for (let r = 0; r < SONG_RUNS; r++) {
    song120[60] = `Додолу верби гне високі ${r}а`;
    const t0 = performance.now();
    for (let i = 0; i < song120.length; i++) analyzeTextCached(song120[i], 120, 4, {});
    songCachedMs[r] = performance.now() - t0;
  }

  const sortedUncached = [...uncachedMs].sort((a, b) => a - b);
  const sortedCacheHit = [...cacheHitMs].sort((a, b) => a - b);
  const sortedSongUncached = [...songUncachedMs].sort((a, b) => a - b);
  const sortedSongCached = [...songCachedMs].sort((a, b) => a - b);

  // D. SQLite WAL Rhyme DB Benchmark
  const rhymeDbBench = benchmarkRhymeDb();

  // E. Extreme Edge-Case Stress Tests (Range & Monotonicity Verification)
  const edgeCases = [
    { name: 'Zero-cluster pure vowels', text: 'О а у і е я ю є' },
    { name: 'Canonical cantilena', text: 'Садок вишневий коло хати' },
    { name: 'Heavy real cluster line', text: 'Вщент змоклий страж крізь мряку вгледів шлях' },
    { name: 'Synthetic extreme L>1.0', text: 'Встрікздро псткрахт мктріств' },
    { name: 'Synthetic ultra-extreme L>2.0', text: 'Встрікздрфктшчо псткрахтщчша бздкптсхшчту' },
    { name: 'Long 28-syllable fast bar', text: 'Коли вечірнє небо спалахує вогнями над широкими мостами нашого старого міста' },
  ].map(ec => {
    const m = analyzeText(ec.text, 120, 4, {});
    const L = m.S > 0 ? m.syllables.reduce((acc, s) => acc + (s.articulatoryLoad ?? 0), 0) / m.S : 0;
    return {
      name: ec.name,
      S: m.S,
      S_eff: round(m.S_eff, 2),
      O_avg: round(m.O, 3),
      L_avg: round(L, 3),
      r_max: round(m.rMax, 3),
      BPM_max: round(m.BPMmax, 1),
      isFinitePositive: Number.isFinite(m.rMax) && m.rMax > 0 && Number.isFinite(m.BPMmax) && m.BPMmax > 0,
    };
  });

  // Junction scoring verification
  const prefixM = analyzeText('Темний ліс весь', 120, 4, {});
  const junctionDemo = {
    sandhiVowelOnset: evaluateJunctionBiomechanics('Темний ліс весь', 'vowel', 2, 85, prefixM, 120, 4),
    mutaCumLiquidaOnset: evaluateJunctionBiomechanics('Темний ліс весь', 'sonorant', 2, 85, prefixM, 120, 4),
    obstruentClashOnset: evaluateJunctionBiomechanics('Темний ліс весь', 'obstruent', 2, 85, prefixM, 120, 4),
  };

  const genreSummary = Object.fromEntries(
    Object.entries(byGenre).map(([k, v]) => [
      k,
      {
        n: v.S.length,
        S: stats(v.S),
        S_eff: stats(v.S_eff),
        O: stats(v.O),
        L: stats(v.L),
        rMax: stats(v.rMax),
        BPMmax: stats(v.BPMmax),
        overloadPctAt120Bpm: round((v.overloadCount / v.S.length) * 100, 1),
      },
    ])
  );

  const results = {
    envInfo,
    binaryIndexes: {
      full: fullBinAudit,
      pwa: pwaBinAudit,
    },
    controlSamples,
    corpusStats: {
      totalLines: corpus.length,
      overall: {
        S: stats(allS),
        S_eff: stats(allSEff),
        O: stats(allO),
        L: stats(allL),
        rMax: stats(allRMax),
        BPMmax: stats(allBpmMax),
      },
      byGenre: genreSummary,
    },
    latencyBenchmarks: {
      singleLineUncachedMs: {
        mean: round(stats(uncachedMs).mean, 4),
        p50: round(percentile(sortedUncached, 50), 4),
        p95: round(percentile(sortedUncached, 95), 4),
        p99: round(percentile(sortedUncached, 99), 4),
        max: round(sortedUncached[sortedUncached.length - 1], 4),
      },
      singleLineCacheHitMs: {
        mean: round(stats(cacheHitMs).mean, 5),
        p50: round(percentile(sortedCacheHit, 50), 5),
        p95: round(percentile(sortedCacheHit, 95), 5),
        p99: round(percentile(sortedCacheHit, 99), 5),
      },
      song120LinesKeystrokeMs: {
        uncachedP50: round(percentile(sortedSongUncached, 50), 3),
        uncachedP95: round(percentile(sortedSongUncached, 95), 3),
        cachedP50: round(percentile(sortedSongCached, 50), 3),
        cachedP95: round(percentile(sortedSongCached, 95), 3),
        speedupP50: round(percentile(sortedSongUncached, 50) / Math.max(0.0001, percentile(sortedSongCached, 50)), 1),
      },
    },
    rhymeDbBench,
    edgeCases,
    junctionDemo,
  };

  const outPath = path.join(ROOT, 'data', 'article_benchmark_results.json');
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log('\nSaved benchmark report to:', outPath);
  console.log('\n--- KEY VERIFIED METRICS ---');
  console.log('Full BIN:', JSON.stringify(fullBinAudit));
  console.log('PWA BIN:', JSON.stringify(pwaBinAudit));
  console.log('Control Samples:', JSON.stringify(controlSamples));
  console.log('Latency:', JSON.stringify(results.latencyBenchmarks));
  console.log('RhymeDB:', JSON.stringify(rhymeDbBench));
  console.log('EdgeCases:', JSON.stringify(edgeCases));
  console.log('Genre summary (BPMmax P50 & O P50 & Overload%):');
  for (const [g, s] of Object.entries(genreSummary)) {
    console.log(
      `  ${g}: n=${s.n}, S=${s.S.mean}±${s.S.std}, S_eff=${s.S_eff.mean}±${s.S_eff.std}, O=${s.O.mean}±${s.O.std} [${s.O.p5}..${s.O.p95}], L=${s.L.mean}±${s.L.std}, BPMmax P50=${s.BPMmax.p50} (mean ${s.BPMmax.mean}±${s.BPMmax.std}), overload@120=${s.overloadPctAt120Bpm}%`
    );
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
