import { normalizeCognitiveLevel, stripVietnameseAccents } from '../constants/thpt.js';

const QUESTION_HEADER_RE =
  /^\s*(?:(?:Câu|Cau|Bài|Bai|Question)\s*(\d+)\s*[:.)\-]?|Q\.?\s*(\d+)\s*[:.)\-]|([1-9]\d{0,3})\s*[.)](?=\s|$))\s*(.*)$/i;

const OPTION_LINE_RE =
  /^\s*([*✓✔]?)\s*(?:\(([A-Da-dĐđ])\)|\[([A-Da-dĐđ])\]|([A-Da-dĐđ])\s*[.)](?=\s|$))\s*(.*)$/;

const LOOSE_OPTION_SPACE_RE = /^\s*([*✓✔]?)\s*([A-D])\s+(\S.*)$/;

const UNLABELED_STEM_HINT_RE =
  /(?:[?:>…]|\.{3}|(?:là gì|thế nào|như thế nào|bao nhiêu|ở đâu|khi nào|năm nào|lúc nào|vì sao|tại sao|những ai|của ai|nào sau đây|phương án nào|biểu hiện|tác phẩm nào)\s*$|\b(?:có mấy|bao nhiêu|vì sao|tại sao|như thế nào|thế nào|ở đâu|khi nào|năm nào|chọn đáp án|chọn phương án|câu nào|ý nào)\b)/i;

const ANSWER_LINE_RE =
  /^\s*\(?\s*(?:Đáp\s*án(?:\s*đúng)?|ĐA|Key|Answer|Chọn(?:\s*đáp\s*án)?)(?:\s*là)?\s*[:.\-]?\s*\*?\s*([A-Da-d])\b(?:\s*[.)].*)?\)?\s*$/i;

const EXPLANATION_LINE_RE =
  /^\s*(?:Giải\s*thích|Lời\s*giải|Hướng\s*dẫn(?:\s*giải)?)\s*[:.]\s*(.*)$/i;

const META_DIFFICULTY_LINE_RE = /^\s*(?:Độ\s*khó|Mức\s*độ)\s*[:.]\s*(.+)$/i;
const META_TOPIC_LINE_RE = /^\s*(?:Chủ\s*đề|Chuyên\s*đề|Chương)\s*[:.]\s*(.+)$/i;
const INLINE_DIFFICULTY_TAG_RE =
  /^\s*[\[(](Nhận\s*biết|Thông\s*hiểu|Vận\s*dụng(?:\s*cao)?|Dễ|Trung\s*bình|Khó|Easy|Medium|Hard)[\])]\s*/i;

const GLOBAL_ANSWER_HEADING_RE =
  /^\s*(?:[-=_*]{2,}\s*)?(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+(?:THAM\s+KHẢO|CHÍNH\s+THỨC|TRẮC\s+NGHIỆM|ĐỀ\s+THI))?|ANSWER\s*KEY|KEYS?)(?:\s*[-=_*.:\-–—]+|\s*)?$/i;

const GLOBAL_EXPLANATION_HEADING_RE =
  /^\s*(?:[-=_*]{2,}\s*)?(?:LỜI\s+GIẢI\s+CHI\s+TIẾT|HƯỚNG\s+DẪN\s+GIẢI(?:\s+CHI\s+TIẾT)?|GIẢI\s+THÍCH\s+CHI\s+TIẾT|DETAILED\s+SOLUTIONS?)(?:\s*[-=_*.:\-–—]+|\s*)?$/i;

const PAGE_NOISE_RE =
  /^\s*(?:Trang\s+\d+(?:\s*\/\s*\d+)?|Page\s+\d+(?:\s+of\s+\d+)?|-\s*\d+\s*-|--\s*\d+\s+of\s+\d+\s*--)\s*$/i;

const INLINE_ALL_FOUR_RE =
  /^\s*\*?\s*(?:\([Aa]\)|\[[Aa]\]|[Aa][.)])\s+.+\s+\*?\s*(?:\([Bb]\)|\[[Bb]\]|[Bb][.)])\s+.+\s+\*?\s*(?:\([Cc]\)|\[[Cc]\]|[Cc][.)])\s+.+\s+\*?\s*(?:\([Dd]\)|\[[Dd]\]|[Dd][.)])\s+.+$/;

const INLINE_TWO_PAIR_AB_RE =
  /^\s*\*?\s*(?:\([Aa]\)|\[[Aa]\]|[Aa][.)])\s+.+\s+\*?\s*(?:\([Bb]\)|\[[Bb]\]|[Bb][.)])\s+.+$/;

const INLINE_TWO_PAIR_CD_RE =
  /^\s*\*?\s*(?:\([Cc]\)|\[[Cc]\]|[Cc][.)])\s+.+\s+\*?\s*(?:\([Dd]\)|\[[Dd]\]|[Dd][.)])\s+.+$/;

const OPTION_SPLIT_BOUNDARY_RE =
  /(?:\s{2,}|\t)(?=\*?\s*(?:\([A-Da-d]\)|\[[A-Da-d]\]|[A-Da-d][.)])\s+)/;

const SINGLE_SPACE_OPTION_SPLIT_RE =
  /\s+(?=\*?\s*(?:\([B-Db-d]\)|\[[B-Db-d]\]|[B-Db-d][.)])\s+)/;

function normalizeInlineDifficulty(raw) {
  if (!raw) return undefined;
  return normalizeCognitiveLevel(raw, undefined);
}

function expandInlineOptions(line) {
  if (OPTION_SPLIT_BOUNDARY_RE.test(line)) {
    return line.split(OPTION_SPLIT_BOUNDARY_RE);
  }
  if (INLINE_ALL_FOUR_RE.test(line)) {
    return line.split(SINGLE_SPACE_OPTION_SPLIT_RE);
  }
  if (INLINE_TWO_PAIR_AB_RE.test(line)) {
    return line.split(/\s+(?=\*?\s*(?:\([Bb]\)|\[[Bb]\]|[Bb][.)])\s+)/);
  }
  if (INLINE_TWO_PAIR_CD_RE.test(line)) {
    return line.split(/\s+(?=\*?\s*(?:\([Dd]\)|\[[Dd]\]|[Dd][.)])\s+)/);
  }
  return [line];
}

function parseAnswerKeyMap(answerLines) {
  const answerMap = new Map();
  if (!answerLines || answerLines.length === 0) return answerMap;

  const cleanedLines = answerLines.map((l) => l.trim()).filter(Boolean);

  // Detect horizontal two-row answer key tables:
  // Row 1: Câu | 1 | 2 | 3 ...
  // Row 2: Đáp án | A | B | C ...
  for (let i = 0; i < cleanedLines.length - 1; i += 1) {
    const row1Tokens = cleanedLines[i]
      .replace(/^(?:Câu|STT|Question)\s*[:|]?\s*/i, '')
      .split(/[\s|,;\t]+/)
      .filter(Boolean);
    const row2Tokens = cleanedLines[i + 1]
      .replace(/^(?:Đáp\s*án|ĐA|Key|Answer)\s*[:|]?\s*/i, '')
      .split(/[\s|,;\t]+/)
      .filter(Boolean);

    const allNumbers = row1Tokens.length >= 2 && row1Tokens.every((t) => /^\d{1,3}$/.test(t));
    const allLetters =
      row2Tokens.length === row1Tokens.length &&
      row2Tokens.every((t) => /^[A-Da-d]$/.test(t));

    if (allNumbers && allLetters) {
      row1Tokens.forEach((num, idx) => {
        answerMap.set(Number(num), row2Tokens[idx].toUpperCase());
      });
      i += 1;
      continue;
    }
  }

  // Pair patterns like: "1. A", "Câu 1: B", "1-C", "1) D", "1 | A", "1A", "1: A"
  const fullText = cleanedLines.filter((l) => !PAGE_NOISE_RE.test(l)).join(' ');
  const pairRe = /(?:Câu\s*)?(\d{1,4})\s*(?:[:.)\-|\t]+\s*|\s+)?([A-Da-d])\b/gi;
  let match;
  while ((match = pairRe.exec(fullText)) !== null) {
    const qNum = Number(match[1]);
    const ans = match[2].toUpperCase();
    if (!answerMap.has(qNum)) {
      answerMap.set(qNum, ans);
    }
  }

  return answerMap;
}

function parseTrailingExplanations(explanationLines) {
  const expMap = new Map();
  if (!explanationLines || explanationLines.length === 0) return expMap;

  let currentNum = null;
  let buffer = [];

  const flush = () => {
    if (currentNum !== null && buffer.length > 0) {
      expMap.set(currentNum, buffer.join(' ').trim());
    }
    buffer = [];
  };

  for (const line of explanationLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const headerMatch = trimmed.match(/^(?:Câu|Bài|Question)?\s*(\d{1,3})\s*[:.)\-]\s*(.*)$/i);
    if (headerMatch) {
      flush();
      currentNum = Number(headerMatch[1]);
      if (headerMatch[2]?.trim()) {
        buffer.push(headerMatch[2].trim());
      }
    } else if (currentNum !== null) {
      buffer.push(trimmed);
    }
  }
  flush();
  return expMap;
}

function extractTrailingSections(lines) {
  let answerHeadingIdx = -1;
  let explanationHeadingIdx = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (answerHeadingIdx === -1 && GLOBAL_ANSWER_HEADING_RE.test(line)) {
      const nextPreview = lines
        .slice(i + 1)
        .filter((l) => l.trim().length > 0)
        .slice(0, 3)
        .join(' ');
      if (
        /(?:Câu\s*)?\d+\s*(?:[:.)\-|\t]+\s*|\s+)?[A-Da-d]\b/i.test(nextPreview) ||
        (/\d+/.test(nextPreview) && /\b[A-Da-d]\b/.test(nextPreview))
      ) {
        answerHeadingIdx = i;
        continue;
      }
    }
    if (
      answerHeadingIdx === -1 &&
      /^\s*(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN|ANSWER\s*KEY|KEY)\s*[:.\-]\s*(?:Câu\s*)?\d+\s*(?:[:.)\-|\t]+\s*|\s+)?[A-Da-d]/i.test(
        line
      )
    ) {
      answerHeadingIdx = i;
      continue;
    }
    if (explanationHeadingIdx === -1 && GLOBAL_EXPLANATION_HEADING_RE.test(line)) {
      explanationHeadingIdx = i;
    }
  }

  const cutCandidates = [answerHeadingIdx, explanationHeadingIdx].filter((idx) => idx !== -1);
  if (cutCandidates.length === 0) {
    return {
      questionLines: lines,
      answerKeyMap: new Map(),
      trailingExplanationMap: new Map(),
    };
  }

  const firstCut = Math.min(...cutCandidates);
  const questionLines = lines.slice(0, firstCut);

  let answerLines = [];
  let explanationLines = [];

  if (answerHeadingIdx !== -1 && explanationHeadingIdx !== -1) {
    if (answerHeadingIdx < explanationHeadingIdx) {
      answerLines = lines.slice(answerHeadingIdx, explanationHeadingIdx);
      explanationLines = lines.slice(explanationHeadingIdx + 1);
    } else {
      explanationLines = lines.slice(explanationHeadingIdx + 1, answerHeadingIdx);
      answerLines = lines.slice(answerHeadingIdx);
    }
  } else if (answerHeadingIdx !== -1) {
    answerLines = lines.slice(answerHeadingIdx);
  } else if (explanationHeadingIdx !== -1) {
    explanationLines = lines.slice(explanationHeadingIdx + 1);
  }

  if (answerLines.length > 0 && GLOBAL_ANSWER_HEADING_RE.test(answerLines[0])) {
    answerLines = answerLines.slice(1);
  } else if (answerLines.length > 0) {
    answerLines[0] = answerLines[0].replace(
      /^\s*(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN|ANSWER\s*KEY|KEY)\s*[:.\-]\s*/i,
      ''
    );
  }

  return {
    questionLines,
    answerKeyMap: parseAnswerKeyMap(answerLines),
    trailingExplanationMap: parseTrailingExplanations(explanationLines),
  };
}

function hasAnyOptionLine(lines) {
  return lines.some((raw) => {
    const expanded = expandInlineOptions(raw);
    return expanded.some((line) => OPTION_LINE_RE.test(line));
  });
}

function isPostOptionMeta(trimmed) {
  return (
    ANSWER_LINE_RE.test(trimmed) ||
    EXPLANATION_LINE_RE.test(trimmed) ||
    META_DIFFICULTY_LINE_RE.test(trimmed) ||
    META_TOPIC_LINE_RE.test(trimmed)
  );
}

function extractOptionKeysFromLine(line, seenKeys) {
  const keys = [];
  const expanded = expandInlineOptions(line);
  for (const part of expanded) {
    const m = part.match(OPTION_LINE_RE);
    if (m) {
      let k = (m[2] || m[3] || m[4]).toUpperCase();
      if (k === 'Đ' && seenKeys.has('A') && !seenKeys.has('B')) k = 'B';
      if (['A', 'B', 'C', 'D'].includes(k)) keys.push(k);
    } else if (seenKeys.size >= 1) {
      const lm = part.match(LOOSE_OPTION_SPACE_RE);
      if (lm) {
        const k = lm[2];
        const prev = k === 'B' ? 'A' : k === 'C' ? 'B' : k === 'D' ? 'C' : '';
        if (prev && seenKeys.has(prev) && !seenKeys.has(k)) {
          keys.push(k);
        }
      }
    }
  }
  return keys;
}

function splitUnlabeledDenseLines(lines, startCounter = 1) {
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  if (nonEmpty.length < 10) {
    return [
      {
        label: `Câu ${startCounter}`,
        questionNumber: startCounter,
        startLine: 1,
        explicitHeader: false,
        lines,
      },
    ];
  }

  const subBlocks = [];
  let buf = [];

  for (const trimmed of nonEmpty) {
    if (
      buf.length >= 5 &&
      UNLABELED_STEM_HINT_RE.test(trimmed) &&
      !buf.slice(-4).some((prev) => UNLABELED_STEM_HINT_RE.test(prev))
    ) {
      const num = startCounter + subBlocks.length;
      subBlocks.push({
        label: `Câu ${num}`,
        questionNumber: num,
        startLine: 1,
        explicitHeader: false,
        lines: buf,
      });
      buf = [trimmed];
    } else {
      buf.push(trimmed);
    }
  }
  if (buf.length > 0) {
    const num = startCounter + subBlocks.length;
    subBlocks.push({
      label: `Câu ${num}`,
      questionNumber: num,
      startLine: 1,
      explicitHeader: false,
      lines: buf,
    });
  }

  return subBlocks;
}

function splitIntoQuestionBlocks(lines) {
  const blocks = [];
  let current = null;
  let sawExplicitHeader = false;
  let seenKeys = new Set();
  let sawPostOption = false;
  let sawBlankAfterComplete = false;

  const pushCurrent = () => {
    if (current) {
      blocks.push(current);
      current = null;
      seenKeys = new Set();
      sawPostOption = false;
      sawBlankAfterComplete = false;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (PAGE_NOISE_RE.test(line)) continue;

    const trimmed = line.trim();
    if (!trimmed) {
      if (current) {
        current.lines.push(line);
        if (seenKeys.has('D') || (seenKeys.size >= 3 && sawPostOption)) {
          sawBlankAfterComplete = true;
        }
      }
      continue;
    }

    const headerMatch = line.match(QUESTION_HEADER_RE);
    if (headerMatch) {
      sawExplicitHeader = true;
      pushCurrent();
      const qNum = headerMatch[1] || headerMatch[2] || headerMatch[3];
      current = {
        label: `Câu ${qNum}`,
        questionNumber: Number(qNum),
        startLine: i + 1,
        explicitHeader: true,
        lines: [headerMatch[4] || ''],
      };
      const inlineKeys = extractOptionKeysFromLine(headerMatch[4] || '', seenKeys);
      inlineKeys.forEach((k) => seenKeys.add(k));
      continue;
    }

    if (current) {
      const hasFinishedOptions =
        seenKeys.has('D') || (seenKeys.has('A') && seenKeys.has('B') && seenKeys.has('C'));
      const lineKeys = extractOptionKeysFromLine(line, seenKeys);
      const isMeta = isPostOptionMeta(trimmed);

      let startsNewUnnumbered = false;
      if (hasFinishedOptions && lineKeys.length === 0 && !isMeta) {
        let upcomingHasA = false;
        for (let j = i + 1; j < Math.min(lines.length, i + 7); j += 1) {
          const nextTrimmed = lines[j].trim();
          if (!nextTrimmed || PAGE_NOISE_RE.test(nextTrimmed)) continue;
          if (QUESTION_HEADER_RE.test(nextTrimmed)) break;
          const nk = extractOptionKeysFromLine(lines[j], new Set());
          if (nk.includes('A')) {
            upcomingHasA = true;
            break;
          }
          if (nk.some((k) => k === 'C' || k === 'D')) break;
        }
        if (
          sawBlankAfterComplete ||
          upcomingHasA ||
          (seenKeys.has('D') && UNLABELED_STEM_HINT_RE.test(trimmed))
        ) {
          startsNewUnnumbered = true;
        }
      } else if (seenKeys.has('A') && lineKeys.includes('A')) {
        // Encountered A. of a new question block without explicit header or blank line
        startsNewUnnumbered = true;
      }

      if (startsNewUnnumbered) {
        pushCurrent();
      }
    }

    if (!current) {
      const qNum = blocks.length + 1;
      current = {
        label: `Câu ${qNum}`,
        questionNumber: qNum,
        startLine: i + 1,
        explicitHeader: false,
        lines: [line],
      };
    } else {
      current.lines.push(line);
    }

    sawBlankAfterComplete = false;
    if (isPostOptionMeta(trimmed)) {
      sawPostOption = true;
    }
    const keysHere = extractOptionKeysFromLine(line, seenKeys);
    keysHere.forEach((k) => seenKeys.add(k));
  }
  pushCurrent();

  const filteredBlocks =
    sawExplicitHeader && blocks.length > 1 && !blocks[0].explicitHeader && !hasAnyOptionLine(blocks[0].lines)
      ? blocks.slice(1)
      : blocks;

  const finalBlocks = [];
  for (const blk of filteredBlocks) {
    if (!blk.explicitHeader && !hasAnyOptionLine(blk.lines)) {
      const blankChunks = blk.lines
        .join('\n')
        .split(/\n\s*\n+/)
        .filter((c) => c.trim().length > 0);
      if (blankChunks.length > 1) {
        blankChunks.forEach((chunk) => {
          const sub = splitUnlabeledDenseLines(chunk.split('\n'), finalBlocks.length + 1);
          finalBlocks.push(...sub);
        });
        continue;
      }
      const sub = splitUnlabeledDenseLines(blk.lines, finalBlocks.length + 1);
      finalBlocks.push(...sub);
      continue;
    }
    finalBlocks.push(blk);
  }

  return finalBlocks.map((b, idx) => ({
    ...b,
    label: b.explicitHeader ? b.label : `Câu ${idx + 1}`,
    questionNumber: b.explicitHeader ? b.questionNumber : idx + 1,
  }));
}

function parseSingleBlock(block, index, answerKeyMap, trailingExplanationMap) {
  const label = block.label || `Câu ${index + 1}`;
  const qNum = block.questionNumber || index + 1;
  const rawBlock = block.lines.join('\n').trim();
  const expandedLines = block.lines.flatMap(expandInlineOptions);

  const contentLines = [];
  const optionsMap = new Map();
  const duplicateKeys = new Set();
  const asteriskAnswers = new Set();
  const explicitAnswers = new Set();
  const explanationLines = [];
  let difficulty;
  let topic = '';

  let state = 'content'; // 'content' | 'option' | 'explanation' | 'post'
  let activeOptionKey = null;

  for (let idxLine = 0; idxLine < expandedLines.length; idxLine += 1) {
    const rawLine = expandedLines[idxLine];
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const answerMatch = trimmed.match(ANSWER_LINE_RE);
    if (answerMatch) {
      explicitAnswers.add(answerMatch[1].toUpperCase());
      state = 'post';
      activeOptionKey = null;
      continue;
    }

    const explanationMatch = trimmed.match(EXPLANATION_LINE_RE);
    if (explanationMatch) {
      if (explanationMatch[1].trim()) {
        explanationLines.push(explanationMatch[1].trim());
      }
      state = 'explanation';
      activeOptionKey = null;
      continue;
    }

    const diffMeta = trimmed.match(META_DIFFICULTY_LINE_RE);
    if (diffMeta && state !== 'content') {
      difficulty = normalizeInlineDifficulty(diffMeta[1]) || difficulty;
      continue;
    }

    const topicMeta = trimmed.match(META_TOPIC_LINE_RE);
    if (topicMeta && state !== 'content') {
      topic = topicMeta[1].trim();
      continue;
    }

    const optMatch = rawLine.match(OPTION_LINE_RE);
    if (optMatch) {
      const hasAsterisk = Boolean(optMatch[1]);
      let key = (optMatch[2] || optMatch[3] || optMatch[4]).toUpperCase();
      if (key === 'Đ' && optionsMap.has('A') && !optionsMap.has('B')) {
        key = 'B';
      }
      const text = (optMatch[5] || '').trim();

      if (['A', 'B', 'C', 'D'].includes(key)) {
        if (optionsMap.has(key)) {
          duplicateKeys.add(key);
        } else {
          optionsMap.set(key, text);
        }
        if (hasAsterisk) {
          asteriskAnswers.add(key);
        }
        state = 'option';
        activeOptionKey = key;
        continue;
      }
    }

    // Tolerate missing dot/paren like "D Của toàn dân..." or "A Cách mạng..." when surrounded by standard options
    const looseMatch = rawLine.match(LOOSE_OPTION_SPACE_RE);
    if (looseMatch) {
      const key = looseMatch[2];
      const text = looseMatch[3].trim();
      const prevKey = key === 'B' ? 'A' : key === 'C' ? 'B' : key === 'D' ? 'C' : '';
      const nextNonEmpty = expandedLines.slice(idxLine + 1).find((l) => l.trim());
      const nextHasB = nextNonEmpty && /^\s*[*✓✔]?\s*(?:\([Bb]\)|\[[Bb]\]|[Bb]\s*[.)])\s*/.test(nextNonEmpty);

      if (
        !optionsMap.has(key) &&
        ((key === 'A' && state === 'content' && nextHasB) ||
          (prevKey && optionsMap.has(prevKey) && state === 'option'))
      ) {
        optionsMap.set(key, text);
        if (looseMatch[1]) asteriskAnswers.add(key);
        state = 'option';
        activeOptionKey = key;
        continue;
      }
    }

    if (state === 'content') {
      contentLines.push(trimmed);
    } else if (state === 'option' && activeOptionKey) {
      const prev = optionsMap.get(activeOptionKey) || '';
      optionsMap.set(activeOptionKey, prev ? `${prev} ${trimmed}` : trimmed);
    } else if (state === 'explanation') {
      explanationLines.push(trimmed);
    }
  }

  // Fallback for completely unprefixed blocks: [stem line(s)... + 4 plain choice lines]
  if (
    optionsMap.size === 0 &&
    contentLines.length >= 5 &&
    !block.explicitHeader
  ) {
    const stemPart = contentLines.slice(0, -4);
    const optPart = contentLines.slice(-4);
    contentLines.length = 0;
    contentLines.push(...stemPart);
    ['A', 'B', 'C', 'D'].forEach((k, idx) => {
      const m = optPart[idx].match(/^\s*([*✓✔])\s*(.+)$/);
      if (m) {
        asteriskAnswers.add(k);
        optionsMap.set(k, m[2].trim());
      } else {
        optionsMap.set(k, optPart[idx]);
      }
    });
  }

  let content = contentLines.join('\n').trim();
  const inlineDiffMatch = content.match(INLINE_DIFFICULTY_TAG_RE);
  if (inlineDiffMatch) {
    difficulty = normalizeInlineDifficulty(inlineDiffMatch[1]) || difficulty;
    content = content.slice(inlineDiffMatch[0].length).trim();
  }

  const requiredKeys = ['A', 'B', 'C', 'D'];
  const explanation =
    explanationLines.join(' ').trim() ||
    trailingExplanationMap.get(qNum) ||
    trailingExplanationMap.get(index + 1) ||
    '';

  const makeDraft = (warnings, severity = 'warning') => {
    const asteriskKey = asteriskAnswers.size === 1 ? [...asteriskAnswers][0] : '';
    const explicitKey = explicitAnswers.size === 1 ? [...explicitAnswers][0] : '';
    const tableKey = answerKeyMap.get(qNum) || answerKeyMap.get(index + 1) || '';
    const resolvedAns =
      asteriskKey && explicitKey && asteriskKey !== explicitKey
        ? ''
        : asteriskKey || explicitKey || tableKey;

    return {
      blockIndex: index + 1,
      questionNumber: qNum,
      label,
      content,
      options: requiredKeys.map((key) => ({
        key,
        text: (optionsMap.get(key) || '').trim(),
      })),
      correctAnswer: resolvedAns,
      ...(explanation ? { explanation } : {}),
      ...(difficulty ? { difficulty } : {}),
      ...(topic ? { topic } : {}),
      warnings,
      severity,
    };
  };

  const makeError = (message, draft = null) => ({
    error: {
      blockIndex: index + 1,
      questionNumber: qNum,
      line: block.startLine || 1,
      label,
      message,
      rawBlock,
    },
    ...(draft ? { incompleteQuestion: draft } : {}),
  });

  if (!content) {
    return makeError(`${label} thiếu nội dung câu hỏi.`);
  }

  const warnings = [];
  let severity = 'warning';

  if (duplicateKeys.size > 0) {
    warnings.push(`${label} bị trùng lựa chọn: ${[...duplicateKeys].join(', ')}.`);
    severity = 'error';
  }

  const missingKeys = requiredKeys.filter((k) => !optionsMap.has(k));
  if (missingKeys.length > 0) {
    warnings.push(
      `${label} chưa đủ 4 lựa chọn A, B, C, D (thiếu lựa chọn ${missingKeys.join(', ')}).`
    );
    severity = 'error';
  }

  const emptyKeys = requiredKeys.filter(
    (k) => optionsMap.has(k) && !optionsMap.get(k)?.trim()
  );
  if (emptyKeys.length > 0) {
    warnings.push(`${label} có lựa chọn bị bỏ trống: ${emptyKeys.join(', ')}.`);
    severity = 'error';
  }

  if (asteriskAnswers.size > 1) {
    warnings.push(
      `${label} đánh dấu * nhiều hơn 1 đáp án (${[...asteriskAnswers].join(', ')}).`
    );
    severity = 'error';
  }

  if (explicitAnswers.size > 1) {
    warnings.push(
      `${label} có nhiều dòng Đáp án khác nhau (${[...explicitAnswers].join(', ')}).`
    );
    severity = 'error';
  }

  const asteriskKey = asteriskAnswers.size === 1 ? [...asteriskAnswers][0] : null;
  const explicitKey = explicitAnswers.size === 1 ? [...explicitAnswers][0] : null;

  if (asteriskKey && explicitKey && asteriskKey !== explicitKey) {
    warnings.push(
      `${label}: Đáp án đánh dấu * (${asteriskKey}) không khớp với dòng Đáp án (${explicitKey}).`
    );
    severity = 'error';
  }

  const tableKey = answerKeyMap.get(qNum) || answerKeyMap.get(index + 1) || null;
  const correctAnswer =
    asteriskKey && explicitKey && asteriskKey !== explicitKey
      ? null
      : asteriskKey || explicitKey || tableKey;

  if (!correctAnswer) {
    warnings.push(
      `${label} thiếu đáp án đúng (đánh dấu * trước đáp án, thêm dòng "Đáp án: A", hoặc bảng đáp án cuối đề).`
    );
  }

  if (warnings.length > 0) {
    return makeError(warnings[0], makeDraft(warnings, severity));
  }

  const question = {
    content,
    options: requiredKeys.map((key) => ({
      key,
      text: optionsMap.get(key).trim(),
    })),
    correctAnswer,
    ...(explanation ? { explanation } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(topic ? { topic } : {}),
  };

  return { question };
}

const SUBJECT_KEYWORD_RULES = [
  {
    subject: 'Toán học',
    keywords: [
      'toan hoc',
      'mon toan',
      'dao ham',
      'tich phan',
      'nguyen ham',
      'logarit',
      'ham so',
      'phuong trinh',
      'bat phuong trinh',
      'so phuc',
      'hinh hoc',
      'to hop',
      'xac suat',
      'vecto',
      'mat phang oxy',
      '\\frac',
      '\\sqrt',
    ],
  },
  {
    subject: 'Vật lý',
    keywords: [
      'vat ly',
      'vat li',
      'mon ly',
      'dao dong',
      'con lac',
      'song co',
      'song am',
      'dien xoay chieu',
      'cuong do dong dien',
      'tu truong',
      'tu thong',
      'quang pho',
      'hat nhan',
      'dong nang',
      'the nang',
      'ampe',
      'ohm',
      'tesla',
    ],
  },
  {
    subject: 'Hóa học',
    keywords: [
      'hoa hoc',
      'mon hoa',
      'este',
      'axit',
      'bazo',
      'kim loai',
      'dung dich',
      'phan ung',
      'polime',
      'amino axit',
      'peptit',
      'hidrocacbon',
      'so mol',
      'oxi hoa',
      'h2so4',
      'naoh',
      'fe2o3',
    ],
  },
  {
    subject: 'Sinh học',
    keywords: [
      'sinh hoc',
      'mon sinh',
      'adn',
      'arn',
      'nhiem sac the',
      'dot bien',
      'quan the',
      'he sinh thai',
      'quang hop',
      'ho hap te bao',
      'nguyen phan',
      'giam phan',
      'alen',
      'menden',
    ],
  },
  {
    subject: 'Tiếng Anh',
    keywords: [
      'tieng anh',
      'mon anh',
      'english',
      'choose the best',
      'mark the letter',
      'underlined part',
      'pronunciation',
      'grammar',
      'vocabulary',
      'closest in meaning',
      'opposite in meaning',
    ],
  },
  {
    subject: 'Ngữ văn',
    keywords: [
      'ngu van',
      'mon van',
      'tac pham',
      'doan tho',
      'bai tho',
      'tac gia',
      'truyen kieu',
      'nghi luan',
      'bien phap tu tu',
      'phong cach ngon ngu',
      'nguoi lai do',
      'vo nhat',
    ],
  },
  {
    subject: 'Lịch sử',
    keywords: [
      'lich su',
      'mon su',
      'cach mang',
      'khang chien',
      'ho chi minh',
      'nguyen ai quoc',
      'dang cong san',
      'viet minh',
      'dien bien phu',
      'nam 1945',
      'thuc dan phap',
      'de quoc my',
      'tu tuong',
      'chu nghia xa hoi',
    ],
  },
  {
    subject: 'Địa lý',
    keywords: [
      'dia ly',
      'dia li',
      'mon dia',
      'atlat',
      'dong bang',
      'trung du',
      'mien nui',
      'khi hau',
      'gio mua',
      'vung kinh te',
      'mat do dan so',
      'chuyen dich co cau',
    ],
  },
  {
    subject: 'GDCD / KTPL',
    keywords: [
      'gdcd',
      'ktpl',
      'giao duc cong dan',
      'kinh te va phap luat',
      'phap luat',
      'hien phap',
      'quyen binh dang',
      'cong dan',
      'lam phat',
      'that nghiep',
      'canh tranh',
    ],
  },
];

function mostFrequentValue(values) {
  const counts = new Map();
  let best = '';
  let bestCount = 0;
  for (const val of values) {
    if (!val) continue;
    const next = (counts.get(val) || 0) + 1;
    counts.set(val, next);
    if (next > bestCount) {
      best = val;
      bestCount = next;
    }
  }
  return best;
}

export function detectDocumentMetadata(rawText = '', questions = [], fileName = '') {
  const qList = Array.isArray(questions) ? questions : [];
  const explicitSubject = mostFrequentValue(qList.map((q) => q?.subject));
  const explicitGrade = mostFrequentValue(qList.map((q) => q?.grade));
  const explicitDifficulty = mostFrequentValue(qList.map((q) => q?.difficulty));
  const explicitTopic = mostFrequentValue(qList.map((q) => q?.topic));

  const nameNorm = stripVietnameseAccents(fileName).replace(/[-_.]+/g, ' ').trim();
  const bodySample = String(rawText || '').slice(0, 4000);
  const qSample = qList
    .slice(0, 25)
    .map((q) => `${q?.content || ''} ${(q?.options || []).map((o) => o?.text || '').join(' ')}`)
    .join(' ');
  const textNorm = stripVietnameseAccents(`${bodySample} ${qSample}`);

  let detectedSubject = explicitSubject;
  if (!detectedSubject) {
    let bestScore = 0;
    for (const rule of SUBJECT_KEYWORD_RULES) {
      let score = 0;
      for (const kw of rule.keywords) {
        if (nameNorm.includes(kw)) score += 5;
        if (textNorm.includes(kw)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        detectedSubject = rule.subject;
      }
    }
  }

  let detectedGrade = explicitGrade;
  if (!detectedGrade) {
    const combinedGradeText = `${nameNorm} ${stripVietnameseAccents(bodySample.slice(0, 1200))}`;
    if (
      /\b(on thi|tot nghiep|thpt quoc gia|de minh hoa|de tham khao|luyen thi)\b/.test(
        combinedGradeText
      )
    ) {
      detectedGrade = 'Ôn thi Tốt nghiệp THPT';
    } else if (
      /\b(?:lop|khoi|toan|ly|vat ly|hoa|sinh|anh|van|su|dia|gdcd|ktpl)\s*10\b/.test(
        combinedGradeText
      )
    ) {
      detectedGrade = 'Lớp 10';
    } else if (
      /\b(?:lop|khoi|toan|ly|vat ly|hoa|sinh|anh|van|su|dia|gdcd|ktpl)\s*11\b/.test(
        combinedGradeText
      )
    ) {
      detectedGrade = 'Lớp 11';
    } else if (
      /\b(?:lop|khoi|toan|ly|vat ly|hoa|sinh|anh|van|su|dia|gdcd|ktpl)\s*12\b/.test(
        combinedGradeText
      )
    ) {
      detectedGrade = 'Lớp 12';
    }
  }

  let detectedDifficulty = explicitDifficulty;
  if (!detectedDifficulty) {
    const stems = qList.slice(0, 25).map((q) => stripVietnameseAccents(q?.content || ''));
    const recallHits = stems.filter((s) =>
      /\b(la gi|nam nao|ai la|o dau|don vi|cong thuc|khai niem|nao sau day)\b/.test(s)
    ).length;
    if (stems.length >= 3 && recallHits >= Math.ceil(stems.length * 0.6)) {
      detectedDifficulty = 'nhan_biet';
    } else {
      detectedDifficulty = 'thong_hieu';
    }
  }

  return {
    subject: detectedSubject || '',
    grade: detectedGrade || '',
    difficulty: detectedDifficulty || 'thong_hieu',
    topic: explicitTopic || '',
  };
}

export function parseQuestionsText(rawText) {
  if (typeof rawText !== 'string') {
    return {
      questions: [],
      incompleteQuestions: [],
      errors: [
        {
          blockIndex: 0,
          questionNumber: 0,
          line: 1,
          label: 'Dữ liệu đầu vào',
          message: 'Nội dung văn bản không hợp lệ.',
          rawBlock: '',
        },
      ],
      detectedForm: 'Văn bản thuần',
    };
  }

  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return {
      questions: [],
      incompleteQuestions: [],
      errors: [
        {
          blockIndex: 0,
          questionNumber: 0,
          line: 1,
          label: 'Dữ liệu đầu vào',
          message: 'Vui lòng nhập nội dung câu hỏi để phân tích.',
          rawBlock: '',
        },
      ],
      detectedForm: 'Văn bản thuần',
    };
  }

  const allLines = normalized.split('\n');
  const { questionLines, answerKeyMap, trailingExplanationMap } =
    extractTrailingSections(allLines);
  const blocks = splitIntoQuestionBlocks(questionLines);

  const questions = [];
  const incompleteQuestions = [];
  const errors = [];

  blocks.forEach((block, idx) => {
    const parsed = parseSingleBlock(block, idx, answerKeyMap, trailingExplanationMap);
    if (parsed.error) {
      errors.push(parsed.error);
      if (parsed.incompleteQuestion) {
        incompleteQuestions.push(parsed.incompleteQuestion);
      }
    } else if (parsed.question) {
      questions.push(parsed.question);
    }
  });

  const detectedForm =
    answerKeyMap.size > 0
      ? 'Văn bản + Bảng đáp án cuối đề'
      : 'Văn bản chuẩn trắc nghiệm THPT';

  const detectedMeta = detectDocumentMetadata(normalized, [...questions, ...incompleteQuestions]);

  return { questions, incompleteQuestions, errors, detectedForm, detectedMeta };
}
