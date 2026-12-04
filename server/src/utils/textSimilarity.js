export function normalizeQuestionText(raw) {
  let s = String(raw || '').toLowerCase();
  // Strip HTML tags and HTML entities
  s = s.replace(/<[^>]*>/g, ' ').replace(/&[a-z0-9#]+;/gi, ' ');
  // Strip common formatting markers and LaTeX wrapper delimiters while retaining formula tokens
  s = s.replace(/\\\[|\\\]|\\\(|\\\)/g, ' ');
  s = s.replace(/[$*_`~]/g, ' ');
  // Strip accidental leading numbering such as "Câu 1:", "Bài 2.", "Q1)"
  s = s.replace(/^\s*(?:câu|cau|bài|bai|question|q)\s*\d+\s*[:.)-]\s*/i, '');
  // Keep Unicode letters, numbers and spaces; normalize punctuation & whitespace
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

export function normalizeOptionsSignature(options) {
  if (!Array.isArray(options) || options.length === 0) return '';
  return options
    .map((o) => normalizeQuestionText(o?.text ?? o ?? ''))
    .filter(Boolean)
    .sort()
    .join(' | ');
}

export function prepareNormalizedQuestion(question) {
  const contentNorm = normalizeQuestionText(question?.content || '');
  const optionsNorm = normalizeOptionsSignature(question?.options);
  const subQuestionsNorm = normalizeOptionsSignature(question?.subQuestions);
  const correctTextNorm = normalizeQuestionText(question?.correctText || '');
  const choiceNorm = optionsNorm || subQuestionsNorm || correctTextNorm;
  return {
    contentNorm,
    optionsNorm,
    subQuestionsNorm,
    correctTextNorm,
    choiceNorm,
    tokens: contentNorm ? contentNorm.split(' ') : [],
    bigrams: buildCharBigrams(contentNorm),
    optionBigrams: buildCharBigrams(optionsNorm),
    choiceBigrams: buildCharBigrams(choiceNorm),
  };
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
    if (countB) {
      intersection += Math.min(countA, countB);
    }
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

export function computeStringSimilarity(normA, normB, tokensA, tokensB, bigramsA, bigramsB) {
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  // Require minimum content length for fuzzy match so very short fragments do not false-positive
  if (Math.min(normA.length, normB.length) < 10) return 0;

  const tDice = tokenDice(tokensA, tokensB);
  const cDice = multisetDice(
    bigramsA,
    bigramsB,
    Math.max(0, normA.length - 1),
    Math.max(0, normB.length - 1)
  );
  return 0.4 * tDice + 0.6 * cDice;
}

export function computePreparedQuestionSimilarity(prepA, prepB) {
  if (!prepA.contentNorm || !prepB.contentNorm) return 0;

  const choiceNormA = prepA.choiceNorm ?? prepA.optionsNorm ?? '';
  const choiceNormB = prepB.choiceNorm ?? prepB.optionsNorm ?? '';
  const choiceBigramsA = prepA.choiceBigrams ?? prepA.optionBigrams;
  const choiceBigramsB = prepB.choiceBigrams ?? prepB.optionBigrams;

  const contentExact = prepA.contentNorm === prepB.contentNorm;
  const hasBothOptions = Boolean(choiceNormA && choiceNormB);

  if (contentExact) {
    if (!hasBothOptions || choiceNormA === choiceNormB) {
      return 1;
    }
    const optSim = multisetDice(
      choiceBigramsA,
      choiceBigramsB,
      Math.max(0, choiceNormA.length - 1),
      Math.max(0, choiceNormB.length - 1)
    );
    // Guard generic stems like "Phát biểu nào sau đây đúng?" with completely different choices
    return 0.65 + 0.35 * optSim;
  }

  const contentSim = computeStringSimilarity(
    prepA.contentNorm,
    prepB.contentNorm,
    prepA.tokens,
    prepB.tokens,
    prepA.bigrams,
    prepB.bigrams
  );

  if (!hasBothOptions) return contentSim;

  if (choiceNormA === choiceNormB && contentSim >= 0.7) {
    return 0.78 * contentSim + 0.22;
  }

  const optSim = multisetDice(
    choiceBigramsA,
    choiceBigramsB,
    Math.max(0, choiceNormA.length - 1),
    Math.max(0, choiceNormB.length - 1)
  );
  return 0.75 * contentSim + 0.25 * optSim;
}

