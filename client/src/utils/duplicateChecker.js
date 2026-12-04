// Client-side duplicate check mirror (uses identical normalization & >= 85% thresholds for live UI feedback)

export function normalizeQuestionText(raw) {
  let s = String(raw || '').toLowerCase();
  s = s.replace(/<[^>]*>/g, ' ').replace(/&[a-z0-9#]+;/gi, ' ');
  s = s.replace(/\\\[|\\\]|\\\(|\\\)/g, ' ');
  s = s.replace(/[$*_`~]/g, ' ');
  s = s.replace(/^\s*(?:câu|cau|bài|bai|question|q)\s*\d+\s*[:.)-]\s*/i, '');
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function buildCharBigrams(str) {
  const clean = str.replace(/\s+/g, ' ');
  const map = new Map();
  if (clean.length < 2) return map;
  for (let i = 0; i < clean.length - 1; i += 1) {
    const bg = clean.slice(i, i + 2);
    map.set(bg, (map.get(bg) || 0) + 1);
  }
  return map;
}

function multisetDice(mapA, mapB, lenA, lenB) {
  if (!lenA || !lenB) return 0;
  let intersection = 0;
  const [smaller, larger] = mapA.size <= mapB.size ? [mapA, mapB] : [mapB, mapA];
  for (const [bg, countA] of smaller.entries()) {
    const countB = larger.get(bg);
    if (countB) intersection += Math.min(countA, countB);
  }
  return (2 * intersection) / (lenA + lenB);
}

function tokenDice(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const countA = new Map();
  for (const t of tokensA) countA.set(t, (countA.get(t) || 0) + 1);
  let intersection = 0;
  for (const t of tokensB) {
    const c = countA.get(t);
    if (c > 0) {
      intersection += 1;
      countA.set(t, c - 1);
    }
  }
  return (2 * intersection) / (tokensA.length + tokensB.length);
}

function prepareQuestion(q) {
  const contentNorm = normalizeQuestionText(q?.content || '');
  const optionsNorm = Array.isArray(q?.options)
    ? q.options
        .map((o) => normalizeQuestionText(o?.text ?? o ?? ''))
        .filter(Boolean)
        .sort()
        .join(' | ')
    : '';
  return {
    contentNorm,
    optionsNorm,
    tokens: contentNorm ? contentNorm.split(' ') : [],
    bigrams: buildCharBigrams(contentNorm),
    optionBigrams: buildCharBigrams(optionsNorm),
  };
}

function computePairSimilarity(prepA, prepB) {
  if (!prepA.contentNorm || !prepB.contentNorm) return 0;
  const hasBothOptions = Boolean(prepA.optionsNorm && prepB.optionsNorm);

  if (prepA.contentNorm === prepB.contentNorm) {
    if (!hasBothOptions || prepA.optionsNorm === prepB.optionsNorm) return 1;
    const optSim = multisetDice(
      prepA.optionBigrams,
      prepB.optionBigrams,
      Math.max(0, prepA.optionsNorm.length - 1),
      Math.max(0, prepB.optionsNorm.length - 1)
    );
    return 0.65 + 0.35 * optSim;
  }

  if (Math.min(prepA.contentNorm.length, prepB.contentNorm.length) < 10) return 0;

  const contentSim =
    0.4 * tokenDice(prepA.tokens, prepB.tokens) +
    0.6 *
      multisetDice(
        prepA.bigrams,
        prepB.bigrams,
        Math.max(0, prepA.contentNorm.length - 1),
        Math.max(0, prepB.contentNorm.length - 1)
      );

  if (!hasBothOptions) return contentSim;

  if (prepA.optionsNorm === prepB.optionsNorm && contentSim >= 0.7) {
    return 0.78 * contentSim + 0.22;
  }

  const optSim = multisetDice(
    prepA.optionBigrams,
    prepB.optionBigrams,
    Math.max(0, prepA.optionsNorm.length - 1),
    Math.max(0, prepB.optionsNorm.length - 1)
  );
  return 0.75 * contentSim + 0.25 * optSim;
}

/**
 * Synchronous internal duplicate detection for immediate UI feedback before server bank check.
 */
export function detectInternalDuplicates(questions) {
  const list = Array.isArray(questions) ? questions : [];
  const prepared = list.map((q) => prepareQuestion(q));
  const matches = [];

  for (let i = 0; i < list.length; i += 1) {
    if (!prepared[i].contentNorm) continue;
    for (let j = i + 1; j < list.length; j += 1) {
      if (!prepared[j].contentNorm) continue;
      const sim = computePairSimilarity(prepared[i], prepared[j]);
      if (sim >= 0.85) {
        matches.push({
          questionIndex: j,
          questionNumber: j + 1,
          questionContent: list[j].content || '',
          matchType: sim >= 0.995 ? 'exact' : 'similar',
          similarityPercent: sim >= 0.995 ? 100 : Math.min(99, Math.round(sim * 100)),
          source: 'internal',
          conflictQuestionIndex: i,
          conflictQuestionNumber: i + 1,
          matchedExamId: null,
          matchedExamTitle: 'Nội bộ trong cùng đề',
          matchedContent: list[i].content || '',
        });
      }
    }
  }

  return matches;
}

