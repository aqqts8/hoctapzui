import path from 'node:path';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import { AppError } from '../utils/errors.js';
import { detectDocumentMetadata, parseQuestionsText } from '../utils/questionParser.js';
import { normalizeDifficulty } from '../utils/questionValidation.js';
import { normalizeThptGrade } from '../constants/thpt.js';
import { getAiConfigStatus, parseQuestionsWithAi } from './aiQuestionParser.js';

export const SUPPORTED_IMPORT_EXTENSIONS = new Set([
  '.docx',
  '.pdf',
  '.xlsx',
  '.csv',
  '.txt',
  '.md',
  '.json',
]);

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function decodeXmlEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function hasStyledMark(rPrXml) {
  if (!rPrXml) {
    return { bold: false, underline: false, highlight: false, color: false };
  }
  const bold =
    /<w:b(?:\s+w:val="([^"]*)")?\s*\/?>/i.test(rPrXml) &&
    !/<w:b\s+w:val="(?:0|false)"/i.test(rPrXml);
  const underline =
    /<w:u\b[^>]*>/i.test(rPrXml) && !/<w:u\b[^>]*w:val="none"/i.test(rPrXml);
  const highlight =
    (/<w:highlight\b[^>]*>/i.test(rPrXml) &&
      !/<w:highlight\b[^>]*w:val="none"/i.test(rPrXml)) ||
    (/<w:shd\b[^>]*w:fill="([^"]+)"/i.test(rPrXml) &&
      !/<w:shd\b[^>]*w:fill="(?:auto|FFFFFF|000000)"/i.test(rPrXml));

  const colorMatch = rPrXml.match(/<w:color\b[^>]*w:val="([^"]+)"/i);
  const colorVal = colorMatch ? colorMatch[1].toUpperCase() : '';
  const themeMatch = rPrXml.match(/<w:color\b[^>]*w:themeColor="([^"]+)"/i);
  const themeVal = themeMatch ? themeMatch[1].toUpperCase() : '';
  const color = Boolean(
    (colorVal && !['AUTO', '000000', 'FFFFFF'].includes(colorVal)) ||
    (themeVal && !['DARK1', 'LIGHT1', 'TEXT1', 'BACKGROUND1', 'TX1', 'BG1'].includes(themeVal))
  );

  return { bold, underline, highlight, color };
}

function extractParagraphRPrStyle(pXml) {
  const pPrMatch = pXml.match(/<w:pPr\b[^>]*>([\s\S]*?)<\/w:pPr>/);
  if (!pPrMatch) return { bold: false, underline: false, highlight: false, color: false };
  const pRPrMatch = pPrMatch[1].match(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/);
  return hasStyledMark(pRPrMatch ? pRPrMatch[1] : '');
}

function mergeRunWithParagraphStyle(runStyle, pStyle) {
  return {
    bold: Boolean(runStyle.bold || pStyle.bold),
    underline: Boolean(runStyle.underline || pStyle.underline),
    highlight: Boolean(runStyle.highlight || pStyle.highlight),
    color: Boolean(runStyle.color || pStyle.color),
  };
}

function extractRunsFromParagraphXml(pXml) {
  const pStyle = extractParagraphRPrStyle(pXml);
  const runs = [];
  const runRe = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g;
  let m;
  while ((m = runRe.exec(pXml)) !== null) {
    const rXml = m[1];
    const rPrMatch = rXml.match(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/);
    const rPrXml = rPrMatch ? rPrMatch[1] : '';
    const explicitStyle = hasStyledMark(rPrXml);
    const style = {
      bold: /<w:b\s+w:val="(?:0|false)"/i.test(rPrXml) ? false : Boolean(explicitStyle.bold || pStyle.bold),
      underline: /<w:u\b[^>]*w:val="none"/i.test(rPrXml)
        ? false
        : Boolean(explicitStyle.underline || pStyle.underline),
      highlight: /<w:highlight\b[^>]*w:val="none"/i.test(rPrXml)
        ? false
        : Boolean(explicitStyle.highlight || pStyle.highlight),
      color: /<w:color\b[^>]*w:val="(?:auto|000000)"/i.test(rPrXml)
        ? false
        : Boolean(explicitStyle.color || pStyle.color),
    };

    // Preserve text, tabs, and soft line breaks inside the run
    const tokenRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g;
    let text = '';
    let tm;
    while ((tm = tokenRe.exec(rXml)) !== null) {
      if (tm[1] !== undefined) {
        text += decodeXmlEntities(tm[1]);
      } else if (tm[0].startsWith('<w:tab')) {
        text += '\t';
      } else {
        text += '\n';
      }
    }
    if (text) {
      runs.push({ text, style });
    }
  }
  return { runs, pStyle: mergeRunWithParagraphStyle({}, pStyle) };
}

function splitRunsIntoLines(runs) {
  const lines = [{ text: '', spans: [] }];

  for (const run of runs) {
    const parts = run.text.split('\n');
    parts.forEach((part, idx) => {
      if (idx > 0) {
        lines.push({ text: '', spans: [] });
      }
      if (part) {
        const current = lines[lines.length - 1];
        const start = current.text.length;
        current.text += part;
        current.spans.push({ start, end: current.text.length, style: run.style });
      }
    });
  }

  return lines;
}

function toRoman(num, upper = true) {
  const table = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return upper ? out : out.toLowerCase();
}

function formatListCounter(num, numFmt) {
  const n = Math.max(1, num);
  switch (numFmt) {
    case 'decimal':
    case 'decimalZero':
      return numFmt === 'decimalZero' && n < 10 ? `0${n}` : String(n);
    case 'upperLetter':
      return String.fromCharCode(65 + ((n - 1) % 26));
    case 'lowerLetter':
      return String.fromCharCode(97 + ((n - 1) % 26));
    case 'upperRoman':
      return toRoman(n, true);
    case 'lowerRoman':
      return toRoman(n, false);
    default:
      return '';
  }
}

function parseWordNumberingXml(numberingXml, stylesXml = '') {
  const abstractMap = new Map(); // abstractNumId -> Map(ilvl -> { start, numFmt, lvlText, lvlRestart })
  const absRe = /<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g;
  let absMatch;
  while ((absMatch = absRe.exec(numberingXml || '')) !== null) {
    const absId = absMatch[1];
    const lvlMap = new Map();
    const lvlRe = /<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g;
    let lvlMatch;
    while ((lvlMatch = lvlRe.exec(absMatch[2])) !== null) {
      const ilvl = Number(lvlMatch[1]);
      const lvlBody = lvlMatch[2];
      const startMatch = lvlBody.match(/<w:start\b[^>]*w:val="(\d+)"/);
      const fmtMatch = lvlBody.match(/<w:numFmt\b[^>]*w:val="([^"]+)"/);
      const txtMatch = lvlBody.match(/<w:lvlText\b[^>]*w:val="([^"]*)"/);
      const restartMatch = lvlBody.match(/<w:lvlRestart\b[^>]*w:val="(\d+)"/);
      lvlMap.set(ilvl, {
        start: startMatch ? Number(startMatch[1]) : 1,
        numFmt: fmtMatch ? fmtMatch[1] : 'decimal',
        lvlText: txtMatch ? decodeXmlEntities(txtMatch[1]) : '%1.',
        lvlRestart: restartMatch ? Number(restartMatch[1]) : null,
      });
    }
    abstractMap.set(absId, lvlMap);
  }

  const numToAbstract = new Map(); // numId -> { abstractNumId, startOverrides }
  const numRe = /<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g;
  let numMatch;
  while ((numMatch = numRe.exec(numberingXml || '')) !== null) {
    const numId = numMatch[1];
    const body = numMatch[2];
    const absRef = body.match(/<w:abstractNumId\b[^>]*w:val="(\d+)"/);
    if (!absRef) continue;
    const startOverrides = new Map();
    const ovRe = /<w:lvlOverride\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvlOverride>/g;
    let ovMatch;
    while ((ovMatch = ovRe.exec(body)) !== null) {
      const st = ovMatch[2].match(/<w:startOverride\b[^>]*w:val="(\d+)"/);
      if (st) startOverrides.set(Number(ovMatch[1]), Number(st[1]));
    }
    numToAbstract.set(numId, {
      abstractNumId: absRef[1],
      startOverrides,
    });
  }

  // Optional styleId -> { numId, ilvl } fallback
  const styleNumMap = new Map();
  const styleRe = /<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g;
  let stMatch;
  while ((stMatch = styleRe.exec(stylesXml || '')) !== null) {
    const numPrMatch = stMatch[2].match(/<w:numPr\b[^>]*>([\s\S]*?)<\/w:numPr>/);
    if (!numPrMatch) continue;
    const numIdM = numPrMatch[1].match(/<w:numId\b[^>]*w:val="(\d+)"/);
    const ilvlM = numPrMatch[1].match(/<w:ilvl\b[^>]*w:val="(\d+)"/);
    if (numIdM && numIdM[1] !== '0') {
      styleNumMap.set(stMatch[1], {
        numId: numIdM[1],
        ilvl: ilvlM ? Number(ilvlM[1]) : 0,
      });
    }
  }

  const countersByNumId = new Map(); // numId -> Map(ilvl -> currentCount)

  return function resolveParagraphListPrefix(pXml, plainText) {
    const trimmed = String(plainText || '').trim();
    if (!trimmed) return '';

    const pPrMatch = pXml.match(/<w:pPr\b[^>]*>([\s\S]*?)<\/w:pPr>/);
    if (!pPrMatch) return '';

    let numId = null;
    let ilvl = 0;

    const numPrMatch = pPrMatch[1].match(/<w:numPr\b[^>]*>([\s\S]*?)<\/w:numPr>/);
    if (numPrMatch) {
      const idM = numPrMatch[1].match(/<w:numId\b[^>]*w:val="(\d+)"/);
      const lvlM = numPrMatch[1].match(/<w:ilvl\b[^>]*w:val="(\d+)"/);
      if (idM && idM[1] !== '0') {
        numId = idM[1];
        ilvl = lvlM ? Number(lvlM[1]) : 0;
      }
    } else {
      const pStyleM = pPrMatch[1].match(/<w:pStyle\b[^>]*w:val="([^"]+)"/);
      if (pStyleM && styleNumMap.has(pStyleM[1])) {
        const ref = styleNumMap.get(pStyleM[1]);
        numId = ref.numId;
        ilvl = ref.ilvl;
      }
    }

    if (!numId || !numToAbstract.has(numId)) return '';
    const numDef = numToAbstract.get(numId);
    const lvlMap = abstractMap.get(numDef.abstractNumId);
    const lvlDef = lvlMap?.get(ilvl);
    if (!lvlDef || lvlDef.numFmt === 'bullet' || lvlDef.numFmt === 'none') return '';

    let levelCounters = countersByNumId.get(numId);
    if (!levelCounters) {
      levelCounters = new Map();
      countersByNumId.set(numId, levelCounters);
    }

    const startVal = numDef.startOverrides.get(ilvl) ?? lvlDef.start ?? 1;
    const nextVal = levelCounters.has(ilvl) ? levelCounters.get(ilvl) + 1 : startVal;
    levelCounters.set(ilvl, nextVal);

    // Reset deeper levels whenever a parent level increments
    for (const existingLvl of [...levelCounters.keys()]) {
      if (existingLvl > ilvl) {
        levelCounters.delete(existingLvl);
      }
    }

    // When a decimal question-number list advances, reset separate standalone letter option lists
    if (lvlDef.numFmt === 'decimal' || lvlDef.numFmt === 'decimalZero') {
      for (const [otherNumId, otherCounters] of countersByNumId.entries()) {
        if (otherNumId === numId) continue;
        const otherDef = numToAbstract.get(otherNumId);
        const otherLvl0 = abstractMap.get(otherDef?.abstractNumId)?.get(0);
        if (otherLvl0 && (otherLvl0.numFmt === 'lowerLetter' || otherLvl0.numFmt === 'upperLetter')) {
          otherCounters.clear();
        }
      }
    }

    // Do not double-prepend if paragraph text already carries an explicit marker of matching kind
    const isLetterList = lvlDef.numFmt === 'lowerLetter' || lvlDef.numFmt === 'upperLetter';
    const alreadyHasMarker = isLetterList
      ? /^\*?\s*(?:\([A-Da-d]\)|\[[A-Da-d]\]|[A-Da-d]\s*[.)](?=\s|$))/.test(trimmed)
      : /^(?:(?:Câu|Cau|Bài|Bai|Question)\s*\d+|Q\.?\s*\d+|\d+\s*[.)](?=\s|$))/i.test(trimmed);
    if (alreadyHasMarker) {
      return '';
    }

    let rendered = lvlDef.lvlText || '%1.';
    rendered = rendered.replace(/%([1-9])/g, (_, dStr) => {
      const targetLvl = Number(dStr) - 1;
      const targetDef = lvlMap?.get(targetLvl);
      const val =
        levelCounters.get(targetLvl) ??
        numDef.startOverrides.get(targetLvl) ??
        targetDef?.start ??
        1;
      return formatListCounter(val, targetDef?.numFmt || lvlDef.numFmt);
    });

    rendered = rendered.trim();
    if (!rendered) return '';
    if (!/[:.)\]]$/.test(rendered)) {
      rendered += '.';
    }
    return `${rendered} `;
  };
}

function accumulateStyleMetrics(target, lineText, spans, start, end) {
  const slice = String(lineText || '').slice(start, end);
  target.nonSpaceTotal += slice.replace(/\s+/g, '').length;

  for (const sp of spans) {
    const segStart = Math.max(start, sp.start);
    const segEnd = Math.min(end, sp.end);
    if (segEnd <= segStart) continue;
    const nonSpaceLen = String(lineText || '')
      .slice(segStart, segEnd)
      .replace(/\s+/g, '').length;
    if (nonSpaceLen === 0) continue;
    if (sp.style.bold) target.styledCounts.bold += nonSpaceLen;
    if (sp.style.underline) target.styledCounts.underline += nonSpaceLen;
    if (sp.style.highlight) target.styledCounts.highlight += nonSpaceLen;
    if (sp.style.color) target.styledCounts.color += nonSpaceLen;
  }
}

function finalizeEntryFlags(entry) {
  const denom = Math.max(1, entry.nonSpaceTotal);
  const c = entry.styledCounts;
  return {
    ...entry,
    flags: {
      bold: c.bold > 0,
      underline: c.underline > 0,
      highlight: c.highlight > 0,
      color: c.color > 0,
      ratios: {
        bold: c.bold / denom,
        underline: c.underline / denom,
        highlight: c.highlight / denom,
        color: c.color / denom,
      },
    },
  };
}

function getStyleMetricsInRange(lineText, spans, start, end) {
  const target = {
    nonSpaceTotal: 0,
    styledCounts: { bold: 0, underline: 0, highlight: 0, color: 0 },
  };
  accumulateStyleMetrics(target, lineText, spans, start, end);
  return finalizeEntryFlags(target).flags;
}

function pickUniquelyStyledItem(entries) {
  for (const axis of ['highlight', 'underline', 'color', 'bold']) {
    const matching = entries.filter((e) => e.flags[axis]);
    if (matching.length === 1) {
      return matching[0];
    }
    if (matching.length > 1) {
      const dominant = matching.filter((e) => (e.flags.ratios?.[axis] || 0) >= 0.75);
      const minor = matching.filter((e) => (e.flags.ratios?.[axis] || 0) <= 0.45);
      if (dominant.length === 1 && minor.length === matching.length - 1) {
        return dominant[0];
      }
    }
  }
  return null;
}

const UNLABELED_STEM_HINT_RE =
  /(?:[?:>…]|\.{3}|(?:là gì|thế nào|như thế nào|bao nhiêu|ở đâu|khi nào|năm nào|lúc nào|vì sao|tại sao|những ai|của ai|nào sau đây|phương án nào|biểu hiện|tác phẩm nào)\s*$|\b(?:có mấy|bao nhiêu|vì sao|tại sao|như thế nào|thế nào|ở đâu|khi nào|năm nào|chọn đáp án|chọn phương án|câu nào|ý nào)\b)/i;

function isPostOptionMetaLine(trimmed) {
  return /^(?:Đáp\s*án|ĐA\b|Key|Answer|Chọn(?:\s*đáp\s*án)?|Giải\s*thích|Lời\s*giải|Hướng\s*dẫn|Độ\s*khó|Mức\s*độ|Chủ\s*đề|Chuyên\s*đề|Chương)\b/i.test(
    trimmed
  );
}

function splitUnlabeledStyledBlocks(lines) {
  const blocks = [];
  let buf = [];
  let blankSeenSinceContent = false;

  const flush = () => {
    if (buf.length > 0) {
      blocks.push(buf);
      buf = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.text.trim();
    if (!trimmed) {
      blankSeenSinceContent = buf.length > 0;
      continue;
    }

    const nonEmptyCount = buf.length;
    if (
      (blankSeenSinceContent && nonEmptyCount >= 5) ||
      (nonEmptyCount >= 5 &&
        UNLABELED_STEM_HINT_RE.test(trimmed) &&
        !buf.slice(-4).some((prev) => UNLABELED_STEM_HINT_RE.test(prev.text.trim())))
    ) {
      flush();
    }

    blankSeenSinceContent = false;
    buf.push(line);
  }
  flush();
  return blocks;
}

function annotateStyledOptionLines(styledLines) {
  const OPTION_LINE_START_RE =
    /^\s*(?:\*?)\s*(?:\(([A-Da-dĐđ])\)|\[([A-Da-dĐđ])\]|([A-Da-dĐđ])\s*[.)](?=\s|$))\s*/;
  const LOOSE_OPTION_SPACE_RE = /^\s*(\*?)\s*([A-D])\s+(\S.*)$/;
  const OPTION_PREFIX_GLOBAL_RE =
    /(?:^|\s{2,}|\t|\s+)(?:\*?)\s*(?:\(([A-Da-dĐđ])\)|\[([A-Da-dĐđ])\]|([A-Da-dĐđ])\s*[.)](?=\s|$))\s*/g;
  const Q_HEADER_RE = /^\s*(?:(?:Câu|Cau|Bài|Bai|Question)\s*\d+|Q\.?\s*\d+|[1-9]\d{0,3}\s*[.)](?=\s|$))/i;
  const GLOBAL_END_HEADING_RE =
    /^\s*(?:[-=_*]{2,}\s*)?(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+(?:THAM\s+KHẢO|CHÍNH\s+THỨC|TRẮC\s+NGHIỆM|ĐỀ\s+THI))?|ANSWER\s*KEY|KEYS?|LỜI\s+GIẢI\s+CHI\s+TIẾT|HƯỚNG\s+DẪN\s+GIẢI)\b/i;

  const matchSequentialLooseOption = (lineText, seen) => {
    const lm = lineText.match(LOOSE_OPTION_SPACE_RE);
    if (!lm) return null;
    const key = lm[2];
    const prevKey = key === 'B' ? 'A' : key === 'C' ? 'B' : key === 'D' ? 'C' : '';
    if (!prevKey || !seen.has(prevKey) || seen.has(key)) return null;
    const start = lineText.length - lineText.trimStart().length;
    return { key, start, alreadyAsterisk: Boolean(lm[1]) };
  };

  // Group into question segments to evaluate style uniqueness across options A..D of the same question
  const groups = [];
  let currentGroup = [];
  let seenKeys = new Set();
  let sawBlankAfterComplete = false;

  const pushCurrentGroup = () => {
    if (currentGroup.length > 0) {
      groups.push(currentGroup);
      currentGroup = [];
      seenKeys = new Set();
      sawBlankAfterComplete = false;
    }
  };

  for (let idx = 0; idx < styledLines.length; idx += 1) {
    const line = styledLines[idx];
    const trimmed = line.text.trim();

    if (!trimmed) {
      if (seenKeys.has('D') || seenKeys.size >= 3) {
        sawBlankAfterComplete = true;
      }
      currentGroup.push(line);
      continue;
    }

    if (GLOBAL_END_HEADING_RE.test(trimmed)) {
      pushCurrentGroup();
      for (let j = idx; j < styledLines.length; j += 1) {
        currentGroup.push(styledLines[j]);
      }
      pushCurrentGroup();
      break;
    }

    const stdMatch = line.text.match(OPTION_LINE_START_RE);
    const looseOpt = !stdMatch ? matchSequentialLooseOption(line.text, seenKeys) : null;
    const isOptionHere = Boolean(stdMatch || looseOpt);

    if (Q_HEADER_RE.test(trimmed) && currentGroup.some((l) => l.text.trim())) {
      pushCurrentGroup();
    } else if (seenKeys.size >= 2 && stdMatch) {
      const rawKey = (stdMatch[1] || stdMatch[2] || stdMatch[3] || '').toUpperCase();
      if (rawKey === 'A' && seenKeys.has('A')) {
        pushCurrentGroup();
      }
    } else if (
      (seenKeys.has('D') || (seenKeys.has('A') && seenKeys.has('B') && seenKeys.has('C'))) &&
      !isOptionHere &&
      !isPostOptionMetaLine(trimmed)
    ) {
      // Look ahead briefly to verify if an 'A' option follows, or if blank/stem ended the previous question
      let upcomingHasA = false;
      for (let j = idx + 1; j < Math.min(styledLines.length, idx + 7); j += 1) {
        const nextTxt = styledLines[j].text.trim();
        if (!nextTxt) continue;
        const nm = nextTxt.match(OPTION_LINE_START_RE);
        if (nm) {
          const nk = (nm[1] || nm[2] || nm[3] || '').toUpperCase();
          if (nk === 'A') upcomingHasA = true;
          break;
        }
      }
      if (sawBlankAfterComplete || upcomingHasA || UNLABELED_STEM_HINT_RE.test(trimmed)) {
        pushCurrentGroup();
      }
    }

    sawBlankAfterComplete = false;
    currentGroup.push(line);

    if (stdMatch) {
      let k = (stdMatch[1] || stdMatch[2] || stdMatch[3]).toUpperCase();
      if (k === 'Đ' && seenKeys.has('A') && !seenKeys.has('B')) k = 'B';
      if (['A', 'B', 'C', 'D'].includes(k)) {
        seenKeys.add(k);
      }
    } else if (looseOpt) {
      seenKeys.add(looseOpt.key);
    }
  }
  pushCurrentGroup();

  let styledAnswerCount = 0;
  const annotatedLines = [];

  for (const group of groups) {
    const rawEntries = [];
    const seenInGroup = new Set();
    let lastOptionEntry = null;

    group.forEach((lineObj, lineIdx) => {
      const text = lineObj.text;
      const trimmed = text.trim();
      if (!trimmed) return;

      if (OPTION_LINE_START_RE.test(text)) {
        const matches = [];
        let m;
        OPTION_PREFIX_GLOBAL_RE.lastIndex = 0;
        while ((m = OPTION_PREFIX_GLOBAL_RE.exec(text)) !== null) {
          let key = (m[1] || m[2] || m[3]).toUpperCase();
          if (key === 'Đ') key = 'B';
          const leadingSpaceLen = m[0].length - m[0].trimStart().length;
          const tokenStart = m.index + leadingSpaceLen;
          matches.push({ key, start: tokenStart, prefixEnd: OPTION_PREFIX_GLOBAL_RE.lastIndex });
        }

        matches.forEach((entry, idx) => {
          const rangeEnd = idx + 1 < matches.length ? matches[idx + 1].start : text.length;
          const alreadyAsterisk = text.slice(entry.start, entry.prefixEnd).includes('*');
          const built = {
            lineIdx,
            key: entry.key,
            start: entry.start,
            alreadyAsterisk,
            nonSpaceTotal: 0,
            styledCounts: { bold: 0, underline: 0, highlight: 0, color: 0 },
          };
          accumulateStyleMetrics(built, text, lineObj.spans, entry.start, rangeEnd);
          rawEntries.push(built);
          seenInGroup.add(entry.key);
          lastOptionEntry = built;
        });
        return;
      }

      const looseOpt = matchSequentialLooseOption(text, seenInGroup);
      if (looseOpt) {
        const built = {
          lineIdx,
          key: looseOpt.key,
          start: looseOpt.start,
          alreadyAsterisk: looseOpt.alreadyAsterisk,
          nonSpaceTotal: 0,
          styledCounts: { bold: 0, underline: 0, highlight: 0, color: 0 },
        };
        accumulateStyleMetrics(built, text, lineObj.spans, looseOpt.start, text.length);
        rawEntries.push(built);
        seenInGroup.add(looseOpt.key);
        lastOptionEntry = built;
        return;
      }

      if (isPostOptionMetaLine(trimmed)) {
        lastOptionEntry = null;
      } else if (lastOptionEntry) {
        // Aggregate styles on wrapped continuation lines of the active option
        accumulateStyleMetrics(lastOptionEntry, text, lineObj.spans, 0, text.length);
      }
    });

    const optionEntries = rawEntries.map(finalizeEntryFlags);

    if (optionEntries.length >= 2) {
      const hasExplicitStar = optionEntries.some((e) => e.alreadyAsterisk);
      const chosenEntry = hasExplicitStar ? null : pickUniquelyStyledItem(optionEntries);

      group.forEach((lineObj, lineIdx) => {
        let text = lineObj.text;
        if (chosenEntry && chosenEntry.lineIdx === lineIdx) {
          text = `${text.slice(0, chosenEntry.start)}*${text.slice(chosenEntry.start)}`;
          styledAnswerCount += 1;
        }
        annotatedLines.push(text);
      });
      continue;
    }

    // Fallback for unprefixed Word question blocks (1+ stem lines + 4 plain option lines with styling)
    const subBlocks = splitUnlabeledStyledBlocks(group);
    for (const block of subBlocks) {
      if (block.length >= 5) {
        const stemPart = block.slice(0, -4);
        const optPart = block.slice(-4);
        const optEntries = optPart.map((lineObj, idx) => ({
          idx,
          flags: getStyleMetricsInRange(lineObj.text, lineObj.spans, 0, lineObj.text.length),
        }));
        const chosenOpt = pickUniquelyStyledItem(optEntries);
        const chosenOptIdx = chosenOpt ? chosenOpt.idx : -1;

        if (chosenOptIdx !== -1) {
          stemPart.forEach((l) => annotatedLines.push(l.text));
          const letters = ['A', 'B', 'C', 'D'];
          optPart.forEach((l, idx) => {
            const star = idx === chosenOptIdx ? '*' : '';
            annotatedLines.push(`${star}${letters[idx]}. ${l.text.trim()}`);
          });
          annotatedLines.push('');
          styledAnswerCount += 1;
          continue;
        }
      }

      block.forEach((l) => annotatedLines.push(l.text));
    }
  }

  return {
    text: annotatedLines.join('\n'),
    styledAnswerCount,
  };
}

function parseTableXmlRows(tblXml) {
  const rows = [];
  const trRe = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
  let trMatch;
  while ((trMatch = trRe.exec(tblXml)) !== null) {
    const cells = [];
    const tcRe = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
    let tcMatch;
    while ((tcMatch = tcRe.exec(trMatch[1])) !== null) {
      const pTexts = [];
      const pRe = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
      let pMatch;
      while ((pMatch = pRe.exec(tcMatch[1])) !== null) {
        const { runs } = extractRunsFromParagraphXml(pMatch[1]);
        const txt = runs.map((r) => r.text).join('').trim();
        if (txt) pTexts.push(txt);
      }
      cells.push(pTexts.join(' ').trim());
    }
    if (cells.some((c) => c.length > 0)) {
      rows.push(cells);
    }
  }
  return rows;
}

function findNextTag(xml, tagName, fromIndex) {
  const re = new RegExp(`<${tagName}(?=[\\s>/])`, 'g');
  re.lastIndex = fromIndex;
  const m = re.exec(xml);
  return m ? m.index : -1;
}

function findClosingTagIndex(xml, tagName, startIndex) {
  const openRe = new RegExp(`<${tagName}(?=[\\s>])`, 'g');
  const closeTag = `</${tagName}>`;
  let depth = 1;
  let pos = startIndex;
  while (depth > 0) {
    openRe.lastIndex = pos;
    const openMatch = openRe.exec(xml);
    const nextClose = xml.indexOf(closeTag, pos);
    if (nextClose === -1) return -1;
    if (openMatch && openMatch.index < nextClose) {
      depth += 1;
      pos = openMatch.index + tagName.length + 1;
    } else {
      depth -= 1;
      pos = nextClose + closeTag.length;
    }
  }
  return pos;
}

function splitWordBodyElements(bodyXml) {
  // Walk top-level <w:p> and <w:tbl> elements cleanly
  const elements = [];
  let cursor = 0;

  while (cursor < bodyXml.length) {
    const nextP = findNextTag(bodyXml, 'w:p', cursor);
    const nextTbl = findNextTag(bodyXml, 'w:tbl', cursor);

    if (nextP === -1 && nextTbl === -1) break;

    if (nextTbl !== -1 && (nextP === -1 || nextTbl < nextP)) {
      const openEnd = bodyXml.indexOf('>', nextTbl);
      if (openEnd === -1) break;
      const endTbl = findClosingTagIndex(bodyXml, 'w:tbl', openEnd + 1);
      if (endTbl === -1) break;
      elements.push({ type: 'table', xml: bodyXml.slice(nextTbl, endTbl) });
      cursor = endTbl;
    } else {
      const openEnd = bodyXml.indexOf('>', nextP);
      if (openEnd === -1) break;
      if (bodyXml[openEnd - 1] === '/') {
        elements.push({ type: 'paragraph', xml: bodyXml.slice(nextP, openEnd + 1) });
        cursor = openEnd + 1;
      } else {
        const endP = bodyXml.indexOf('</w:p>', openEnd);
        if (endP === -1) break;
        elements.push({ type: 'paragraph', xml: bodyXml.slice(nextP, endP + 6) });
        cursor = endP + 6;
      }
    }
  }

  return elements;
}

function mapSpreadsheetColumnIndexes(headerRow) {
  const normalized = headerRow.map((cell) => stripAccents(cell));
  const used = new Set();

  const findExactOrSub = (patterns, allowSubstring = true) => {
    for (const p of patterns) {
      const idx = normalized.findIndex((h, i) => !used.has(i) && h === p);
      if (idx !== -1) {
        used.add(idx);
        return idx;
      }
    }
    if (allowSubstring) {
      for (const p of patterns) {
        const idx = normalized.findIndex((h, i) => !used.has(i) && h.includes(p));
        if (idx !== -1) {
          used.add(idx);
          return idx;
        }
      }
    }
    return -1;
  };

  const contentIdx = findExactOrSub([
    'noi dung cau hoi',
    'cau hoi',
    'content',
    'question',
    'de bai',
    'noi dung',
  ]);
  const aIdx = findExactOrSub(
    ['a', 'lua chon a', 'dap an a', 'phuong an a', 'option a', 'optiona'],
    false
  );
  const bIdx = findExactOrSub(
    ['b', 'lua chon b', 'dap an b', 'phuong an b', 'option b', 'optionb'],
    false
  );
  const cIdx = findExactOrSub(
    ['c', 'lua chon c', 'dap an c', 'phuong an c', 'option c', 'optionc'],
    false
  );
  const dIdx = findExactOrSub(
    ['d', 'lua chon d', 'dap an d', 'phuong an d', 'option d', 'optiond'],
    false
  );
  const ansIdx = findExactOrSub([
    'dap an dung',
    'correctanswer',
    'correct answer',
    'correct',
    'answer',
    'dap an',
    'ket qua',
    'key',
  ]);
  const expIdx = findExactOrSub(['giai thich', 'loi giai', 'huong dan', 'explanation']);
  const subjIdx = findExactOrSub(['mon hoc', 'mon', 'subject']);
  const topicIdx = findExactOrSub(['chu de', 'chuyen de', 'chuong', 'topic']);
  const diffIdx = findExactOrSub(['do kho', 'muc do', 'difficulty', 'level']);
  const gradeIdx = findExactOrSub(['khoi lop', 'khoi', 'lop', 'grade']);

  const hasStructuredHeaders =
    contentIdx !== -1 && aIdx !== -1 && bIdx !== -1 && cIdx !== -1 && dIdx !== -1;

  if (!hasStructuredHeaders) return null;

  return {
    contentIdx,
    aIdx,
    bIdx,
    cIdx,
    dIdx,
    ansIdx,
    expIdx,
    subjIdx,
    topicIdx,
    diffIdx,
    gradeIdx,
  };
}

function resolveAnswerFromRow(rawAnswer, options) {
  const ans = String(rawAnswer || '').trim();
  if (!ans) return '';

  const upper = ans.toUpperCase();
  if (['A', 'B', 'C', 'D'].includes(upper)) return upper;

  const letterMatch = upper.match(/^(?:ĐÁP\s*ÁN\s*[:.]?\s*)?([ABCD])(?:[.)]|\s|$)/);
  if (letterMatch) return letterMatch[1];

  if (['1', '2', '3', '4'].includes(ans)) {
    return ['A', 'B', 'C', 'D'][Number(ans) - 1];
  }

  // Match answer text directly against option texts
  const normalizedAns = stripAccents(ans);
  const byText = options.find((o) => stripAccents(o.text) === normalizedAns);
  return byText ? byText.key : '';
}

function parseTabularRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }

  // Locate header row among first 5 rows
  let headerRowIdx = -1;
  let colMap = null;
  for (let i = 0; i < Math.min(5, rows.length); i += 1) {
    const candidate = mapSpreadsheetColumnIndexes(rows[i]);
    if (candidate) {
      headerRowIdx = i;
      colMap = candidate;
      break;
    }
  }

  // Fallback positional layout without header: [Content, A, B, C, D, Correct, Explanation?]
  let dataStartIdx = headerRowIdx + 1;
  if (!colMap) {
    const firstWide = rows.find((r) => r.filter((c) => String(c || '').trim()).length >= 6);
    if (!firstWide) return null;

    // Check if column 0 is numeric index (STT)
    const startsWithStt = /^\d+$/.test(String(firstWide[0] || '').trim());
    const offset = startsWithStt ? 1 : 0;
    if (firstWide.length < offset + 6) return null;

    colMap = {
      contentIdx: offset,
      aIdx: offset + 1,
      bIdx: offset + 2,
      cIdx: offset + 3,
      dIdx: offset + 4,
      ansIdx: offset + 5,
      expIdx: offset + 6 < firstWide.length ? offset + 6 : -1,
      subjIdx: -1,
      topicIdx: -1,
      diffIdx: -1,
      gradeIdx: -1,
    };
    dataStartIdx = 0;
  }

  const questions = [];
  const incompleteQuestions = [];
  const errors = [];

  for (let i = dataStartIdx; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || row.every((c) => !String(c || '').trim())) continue;

    const rowNum = i + 1;
    const content = String(row[colMap.contentIdx] || '').trim();
    const aText = String(row[colMap.aIdx] || '').trim();
    const bText = String(row[colMap.bIdx] || '').trim();
    const cText = String(row[colMap.cIdx] || '').trim();
    const dText = String(row[colMap.dIdx] || '').trim();

    if (!content && !aText && !bText && !cText && !dText) continue;

    const explanation =
      colMap.expIdx !== -1 ? String(row[colMap.expIdx] || '').trim() : '';
    const subject =
      colMap.subjIdx !== -1 ? String(row[colMap.subjIdx] || '').trim() : '';
    const topic =
      colMap.topicIdx !== -1 ? String(row[colMap.topicIdx] || '').trim() : '';
    const grade =
      colMap.gradeIdx !== -1 && row[colMap.gradeIdx]
        ? normalizeThptGrade(row[colMap.gradeIdx], '')
        : '';
    const difficulty =
      colMap.diffIdx !== -1 && row[colMap.diffIdx]
        ? normalizeDifficulty(row[colMap.diffIdx])
        : undefined;

    if (!content) {
      errors.push({
        blockIndex: questions.length + errors.length + 1,
        line: rowNum,
        label: `Dòng ${rowNum}`,
        message: `Dòng ${rowNum} thiếu nội dung câu hỏi.`,
      });
      continue;
    }

    const options = [
      { key: 'A', text: aText },
      { key: 'B', text: bText },
      { key: 'C', text: cText },
      { key: 'D', text: dText },
    ];
    const emptyOpts = options.filter((o) => !o.text).map((o) => o.key);
    const rawAns = colMap.ansIdx !== -1 ? row[colMap.ansIdx] : '';
    const correctAnswer = resolveAnswerFromRow(rawAns, options);

    if (emptyOpts.length > 0 || !correctAnswer) {
      const warnings = [];
      if (emptyOpts.length > 0) {
        warnings.push(`Dòng ${rowNum} thiếu lựa chọn: ${emptyOpts.join(', ')}.`);
      }
      if (!correctAnswer) {
        warnings.push(`Dòng ${rowNum} thiếu đáp án đúng hợp lệ (A/B/C/D).`);
      }
      errors.push({
        blockIndex: questions.length + errors.length + 1,
        line: rowNum,
        label: `Dòng ${rowNum}`,
        message: warnings[0],
      });
      incompleteQuestions.push({
        blockIndex: questions.length + errors.length,
        label: `Dòng ${rowNum}`,
        content,
        options,
        correctAnswer: correctAnswer || '',
        ...(explanation ? { explanation } : {}),
        ...(subject ? { subject } : {}),
        ...(topic ? { topic } : {}),
        ...(grade ? { grade } : {}),
        ...(difficulty ? { difficulty } : {}),
        warnings,
        severity: emptyOpts.length > 0 ? 'error' : 'warning',
      });
      continue;
    }

    questions.push({
      content,
      options,
      correctAnswer,
      ...(explanation ? { explanation } : {}),
      ...(subject ? { subject } : {}),
      ...(topic ? { topic } : {}),
      ...(grade ? { grade } : {}),
      ...(difficulty ? { difficulty } : {}),
    });
  }

  return {
    questions,
    incompleteQuestions,
    errors,
    detectedForm: 'Bảng dữ liệu câu hỏi theo cột',
  };
}

function parseCsvLine(line, delimiter) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCsvTextToRows(csvText) {
  const clean = String(csvText || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const firstLine = clean.split('\n').find((l) => l.trim().length > 0) || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  // Split logical lines honoring quoted newlines
  const rows = [];
  let rowBuf = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '"') inQuotes = !inQuotes;
    if (ch === '\n' && !inQuotes) {
      if (rowBuf.trim()) rows.push(parseCsvLine(rowBuf, delimiter));
      rowBuf = '';
    } else {
      rowBuf += ch;
    }
  }
  if (rowBuf.trim()) rows.push(parseCsvLine(rowBuf, delimiter));

  return rows;
}

async function extractFromDocx(buffer) {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const docEntry = zip.file('word/document.xml');
    if (docEntry) {
      const xml = await docEntry.async('string');
      const numberingXml = (await zip.file('word/numbering.xml')?.async('string')) || '';
      const stylesXml = (await zip.file('word/styles.xml')?.async('string')) || '';
      const resolveListPrefix = numberingXml
        ? parseWordNumberingXml(numberingXml, stylesXml)
        : null;

      const bodyMatch = xml.match(/<w:body\b[^>]*>([\s\S]*?)<\/w:body>/);
      if (bodyMatch) {
        const elements = splitWordBodyElements(bodyMatch[1]);
        const styledLines = [];
        const tabularQuestions = [];
        const tabularIncomplete = [];
        const tabularErrors = [];

        for (const el of elements) {
          if (el.type === 'paragraph') {
            const { runs, pStyle } = extractRunsFromParagraphXml(el.xml);
            if (resolveListPrefix && runs.length > 0) {
              const plainText = runs.map((r) => r.text).join('');
              const prefix = resolveListPrefix(el.xml, plainText);
              if (prefix) {
                runs.unshift({ text: prefix, style: pStyle });
              }
            }
            const lines = splitRunsIntoLines(runs);
            for (const l of lines) {
              styledLines.push(l);
            }
          } else if (el.type === 'table') {
            const tableRows = parseTableXmlRows(el.xml);
            const tabular = parseTabularRows(tableRows);
            if (tabular && (tabular.questions.length > 0 || tabular.incompleteQuestions?.length > 0)) {
              tabularQuestions.push(...tabular.questions);
              tabularIncomplete.push(...(tabular.incompleteQuestions || []));
              tabularErrors.push(...tabular.errors);
            } else {
              for (const r of tableRows) {
                const joined = r.join(' | ');
                styledLines.push({
                  text: joined,
                  spans: [{ start: 0, end: joined.length, style: {} }],
                });
              }
            }
          }
        }

        const { text, styledAnswerCount } = annotateStyledOptionLines(styledLines);
        return {
          extractedText: text,
          tabularResult:
            tabularQuestions.length > 0 || tabularIncomplete.length > 0
              ? {
                questions: tabularQuestions,
                incompleteQuestions: tabularIncomplete,
                errors: tabularErrors,
                detectedForm: 'Word (.docx) dạng bảng câu hỏi',
              }
              : null,
          styledAnswerCount,
        };
      }
    }
  } catch {
    // Fall back to mammoth plain text extraction
  }

  const mammothResult = await mammoth.extractRawText({ buffer });
  return {
    extractedText: mammothResult.value || '',
    tabularResult: null,
    styledAnswerCount: 0,
  };
}

function getCellText(cellValue) {
  if (cellValue === null || cellValue === undefined) return '';
  if (typeof cellValue === 'object') {
    if (Array.isArray(cellValue.richText)) {
      return cellValue.richText.map((r) => r.text || '').join('').trim();
    }
    if (cellValue.text !== undefined) return String(cellValue.text).trim();
    if (cellValue.result !== undefined) return String(cellValue.result).trim();
  }
  return String(cellValue).trim();
}

async function extractFromXlsx(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const allQuestions = [];
  const allIncomplete = [];
  const allErrors = [];
  const fallbackTextLines = [];

  for (const worksheet of workbook.worksheets) {
    const rows = [];
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const cells = [];
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cells[colNumber - 1] = getCellText(cell.value);
      });
      if (cells.some((c) => c)) {
        rows.push(cells.map((c) => c || ''));
      }
    });

    const parsed = parseTabularRows(rows);
    if (
      parsed &&
      (parsed.questions.length > 0 ||
        parsed.incompleteQuestions?.length > 0 ||
        parsed.errors.length > 0)
    ) {
      allQuestions.push(...parsed.questions);
      allIncomplete.push(...(parsed.incompleteQuestions || []));
      allErrors.push(...parsed.errors);
    } else {
      for (const r of rows) {
        fallbackTextLines.push(r.filter(Boolean).join(' '));
      }
    }
  }

  if (allQuestions.length > 0 || allIncomplete.length > 0 || allErrors.length > 0) {
    return {
      tabularResult: {
        questions: allQuestions,
        incompleteQuestions: allIncomplete,
        errors: allErrors,
        detectedForm: 'Bảng tính Excel (.xlsx)',
      },
      extractedText: fallbackTextLines.join('\n'),
    };
  }

  return {
    tabularResult: null,
    extractedText: fallbackTextLines.join('\n'),
  };
}

function parseJsonQuestions(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(String(rawText || '').replace(/^\uFEFF/, ''));
  } catch {
    throw new AppError(400, 'Tệp JSON không hợp lệ hoặc bị sai cú pháp.', 'INVALID_JSON');
  }

  const list = Array.isArray(parsed) ? parsed : parsed?.questions;
  if (!Array.isArray(list)) {
    throw new AppError(
      400,
      'Tệp JSON phải là mảng câu hỏi hoặc đối tượng có trường "questions".',
      'INVALID_JSON'
    );
  }

  const questions = [];
  const incompleteQuestions = [];
  const errors = [];

  list.forEach((item, idx) => {
    const num = idx + 1;
    const label = `Câu ${num}`;
    const content = String(item?.content ?? item?.question ?? '').trim();
    if (!content) {
      errors.push({
        blockIndex: num,
        line: num,
        label,
        message: `${label} trong tệp JSON thiếu nội dung câu hỏi.`,
      });
      return;
    }

    const optMap = new Map();
    if (Array.isArray(item?.options)) {
      if (typeof item.options[0] === 'string') {
        ['A', 'B', 'C', 'D'].forEach((k, i) => {
          if (item.options[i] !== undefined) optMap.set(k, String(item.options[i]).trim());
        });
      } else {
        for (const opt of item.options) {
          const k = String(opt?.key || '').trim().toUpperCase();
          if (['A', 'B', 'C', 'D'].includes(k)) {
            optMap.set(k, String(opt?.text ?? '').trim());
          }
        }
      }
    } else {
      ['A', 'B', 'C', 'D'].forEach((k) => {
        const val = item?.[k] ?? item?.[k.toLowerCase()] ?? item?.[`option${k}`];
        if (val !== undefined) optMap.set(k, String(val).trim());
      });
    }

    const options = ['A', 'B', 'C', 'D'].map((key) => ({
      key,
      text: optMap.get(key) || '',
    }));
    const emptyOpts = options.filter((o) => !o.text).map((o) => o.key);
    const correctAnswer = resolveAnswerFromRow(
      item?.correctAnswer ?? item?.answer ?? item?.correct ?? '',
      options
    );
    const explanation = String(item?.explanation ?? '').trim();
    const subject = String(item?.subject ?? '').trim();
    const topic = String(item?.topic ?? '').trim();
    const grade = item?.grade ? normalizeThptGrade(item.grade, '') : '';
    const difficulty = item?.difficulty ? normalizeDifficulty(item.difficulty) : undefined;

    if (emptyOpts.length > 0 || !correctAnswer) {
      const warnings = [];
      if (emptyOpts.length > 0) warnings.push(`${label} thiếu lựa chọn: ${emptyOpts.join(', ')}.`);
      if (!correctAnswer) warnings.push(`${label} thiếu đáp án đúng (A/B/C/D).`);
      errors.push({ blockIndex: num, line: num, label, message: warnings[0] });
      incompleteQuestions.push({
        blockIndex: num,
        label,
        content,
        options,
        correctAnswer: correctAnswer || '',
        ...(explanation ? { explanation } : {}),
        ...(subject ? { subject } : {}),
        ...(topic ? { topic } : {}),
        ...(grade ? { grade } : {}),
        ...(difficulty ? { difficulty } : {}),
        warnings,
        severity: emptyOpts.length > 0 ? 'error' : 'warning',
      });
      return;
    }

    questions.push({
      content,
      options,
      correctAnswer,
      ...(explanation ? { explanation } : {}),
      ...(subject ? { subject } : {}),
      ...(topic ? { topic } : {}),
      ...(grade ? { grade } : {}),
      ...(difficulty ? { difficulty } : {}),
    });
  });

  return {
    questions,
    incompleteQuestions,
    errors,
    detectedForm: 'Dữ liệu chuẩn JSON (.json)',
  };
}

async function extractFromPdf(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result?.text || '';
  } finally {
    await parser.destroy();
  }
}

export async function importQuestionsFromDocument({
  buffer,
  originalName = 'document.txt',
  mode = 'auto',
}) {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.doc') {
    throw new AppError(
      400,
      'Định dạng .doc cũ chưa được hỗ trợ trực tiếp. Vui lòng lưu lại thành .docx, .pdf hoặc .txt.',
      'UNSUPPORTED_FORMAT'
    );
  }

  if (!SUPPORTED_IMPORT_EXTENSIONS.has(ext)) {
    throw new AppError(
      400,
      `Định dạng tệp "${ext || 'không xác định'}" chưa hỗ trợ. Chấp nhận: .docx, .pdf, .xlsx, .csv, .txt, .md, .json.`,
      'UNSUPPORTED_FORMAT'
    );
  }

  const aiStatus = getAiConfigStatus();
  let extractedText = '';
  let tabularResult = null;
  let styledAnswerCount = 0;

  if (ext === '.docx') {
    const docxData = await extractFromDocx(buffer);
    extractedText = docxData.extractedText;
    tabularResult = docxData.tabularResult;
    styledAnswerCount = docxData.styledAnswerCount;
  } else if (ext === '.pdf') {
    extractedText = await extractFromPdf(buffer);
  } else if (ext === '.xlsx') {
    const xlsxData = await extractFromXlsx(buffer);
    tabularResult = xlsxData.tabularResult;
    extractedText = xlsxData.extractedText;
  } else if (ext === '.csv') {
    const rawCsv = buffer.toString('utf8');
    const rows = parseCsvTextToRows(rawCsv);
    tabularResult = parseTabularRows(rows);
    if (tabularResult) {
      tabularResult.detectedForm = 'Tệp bảng CSV (.csv)';
    }
    extractedText = rawCsv;
  } else if (ext === '.json') {
    extractedText = buffer.toString('utf8');
    tabularResult = parseJsonQuestions(extractedText);
  } else {
    extractedText = buffer.toString('utf8');
  }

  let ruleResult = tabularResult;
  if (!ruleResult) {
    ruleResult = parseQuestionsText(extractedText);
    if (styledAnswerCount > 0) {
      ruleResult.detectedForm = 'Word (.docx) — nhận diện đáp án tô màu / gạch chân / in đậm';
    } else if (ext === '.pdf' && ruleResult.questions.length > 0) {
      ruleResult.detectedForm = `PDF (.pdf) — ${ruleResult.detectedForm}`;
    } else if (ext === '.docx' && ruleResult.questions.length > 0) {
      ruleResult.detectedForm = `Word (.docx) — ${ruleResult.detectedForm}`;
    }
  }

  const structuralErrors = (ruleResult.errors || []).filter(
    (e) => !/thiếu đáp án đúng/i.test(String(e?.message || ''))
  );
  const totalRuleCandidates =
    (ruleResult.questions?.length || 0) + (ruleResult.incompleteQuestions?.length || 0);

  const shouldTryAi =
    aiStatus.available &&
    mode !== 'rule' &&
    (mode === 'ai' ||
      (mode === 'auto' &&
        ((ruleResult.questions.length === 0 && totalRuleCandidates === 0) ||
          structuralErrors.length > ruleResult.questions.length)));

  if (shouldTryAi && extractedText.trim()) {
    try {
      const aiRes = await parseQuestionsWithAi(extractedText);
      const aiIncomplete = aiRes.incompleteQuestions || [];
      if (
        aiRes.questions.length > ruleResult.questions.length ||
        (ruleResult.questions.length === 0 &&
          aiRes.questions.length + aiIncomplete.length > totalRuleCandidates)
      ) {
        return {
          questions: aiRes.questions,
          incompleteQuestions: aiIncomplete,
          errors: aiIncomplete.map((iq) => ({
            blockIndex: iq.blockIndex,
            line: 1,
            label: iq.label,
            message: iq.warnings?.[0] || `${iq.label} thiếu đáp án đúng.`,
          })),
          extractedTextPreview: extractedText.slice(0, 4000),
          parserUsed: aiRes.provider,
          detectedForm: 'AI chuẩn hóa tài liệu tự do',
          detectedMeta: detectDocumentMetadata(
            extractedText,
            [...aiRes.questions, ...aiIncomplete],
            originalName
          ),
          aiAvailable: aiStatus.available,
          sourceType: ext.slice(1),
          sourceFileName: originalName,
        };
      }
    } catch {
      // If AI fails, fall back cleanly to rule-based result
    }
  }

  const finalQuestions = ruleResult.questions || [];
  const finalIncomplete = ruleResult.incompleteQuestions || [];

  return {
    questions: finalQuestions,
    incompleteQuestions: finalIncomplete,
    errors: ruleResult.errors || [],
    extractedTextPreview: extractedText.slice(0, 4000),
    parserUsed:
      ext === '.json'
        ? 'json'
        : styledAnswerCount > 0
          ? 'docx-styled'
          : tabularResult
            ? 'spreadsheet'
            : 'rule-based',
    detectedForm: ruleResult.detectedForm || 'Tài liệu trắc nghiệm',
    detectedMeta: detectDocumentMetadata(
      extractedText,
      [...finalQuestions, ...finalIncomplete],
      originalName
    ),
    aiAvailable: aiStatus.available,
    sourceType: ext.slice(1),
    sourceFileName: originalName,
  };
}

export async function buildSampleExcelTemplateBuffer() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('NganHangCauHoiTHPT');

  sheet.columns = [
    { header: 'Nội dung câu hỏi', key: 'content', width: 52 },
    { header: 'Đáp án A', key: 'a', width: 24 },
    { header: 'Đáp án B', key: 'b', width: 24 },
    { header: 'Đáp án C', key: 'c', width: 24 },
    { header: 'Đáp án D', key: 'd', width: 24 },
    { header: 'Đáp án đúng', key: 'correctAnswer', width: 14 },
    { header: 'Lời giải', key: 'explanation', width: 42 },
    { header: 'Môn học', key: 'subject', width: 16 },
    { header: 'Khối lớp', key: 'grade', width: 14 },
    { header: 'Chủ đề', key: 'topic', width: 22 },
    { header: 'Mức độ', key: 'difficulty', width: 16 },
  ];

  sheet.getRow(1).font = { bold: true };
  sheet.addRow({
    content: 'Đạo hàm của hàm số $y = x^3 - 3x^2 + 2$ là biểu thức nào?',
    a: "$y' = 3x^2 - 6x$",
    b: "$y' = 3x^2 - 3x$",
    c: "$y' = x^2 - 6x$",
    d: "$y' = 3x^2 - 6x + 2$",
    correctAnswer: 'A',
    explanation: "Áp dụng công thức $(x^n)' = nx^{n-1}$ thu được $y' = 3x^2 - 6x$.",
    subject: 'Toán học',
    grade: 'Lớp 12',
    topic: 'Đạo hàm & Khảo sát hàm số',
    difficulty: 'Nhận biết',
  });
  sheet.addRow({
    content: 'Dung dịch axit sunfuric đặc nguội ($H_2SO_4$) không tác dụng với kim loại nào sau đây?',
    a: 'Cu',
    b: 'Zn',
    c: 'Fe',
    d: 'Mg',
    correctAnswer: 'C',
    explanation: 'Fe, Al, Cr bị thụ động hóa trong dung dịch $H_2SO_4$ đặc nguội.',
    subject: 'Hóa học',
    grade: 'Lớp 12',
    topic: 'Kim loại & Hợp chất',
    difficulty: 'Thông hiểu',
  });

  return workbook.xlsx.writeBuffer();
}
