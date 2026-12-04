import { normalizeCognitiveLevel } from '../constants/thpt.js';

const SYSTEM_PROMPT = `Bạn là trợ lý chuyển đổi đề thi trắc nghiệm sang JSON chuẩn.
Hãy trích xuất TẤT CẢ các câu hỏi trắc nghiệm 4 lựa chọn (A, B, C, D) từ đoạn văn bản đề thi được cung cấp (kể cả khi câu hỏi không ghi "Câu 1:" hay thiếu ký hiệu A/B/C/D ở đầu dòng).
Trả về DUY NHẤT một JSON object theo mẫu:
{
  "questions": [
    {
      "content": "Nội dung câu hỏi (giữ nguyên công thức LaTeX $...$ nếu có)",
      "options": [
        { "key": "A", "text": "Đáp án A" },
        { "key": "B", "text": "Đáp án B" },
        { "key": "C", "text": "Đáp án C" },
        { "key": "D", "text": "Đáp án D" }
      ],
      "correctAnswer": "A",
      "explanation": "Lời giải chi tiết nếu có, không có để chuỗi rỗng",
      "difficulty": "nhan_biet | thong_hieu | van_dung | van_dung_cao",
      "topic": "Chuyên đề nếu nhận biết được hoặc chuỗi rỗng"
    }
  ]
}
Quy tắc bắt buộc:
- Mỗi câu phải đủ 4 đáp án A, B, C, D (text không rỗng).
- correctAnswer chỉ được là "A", "B", "C", "D" (hoặc chuỗi rỗng "" nếu văn bản đoạn này không ghi rõ đáp án).
- Không bịa nội dung không có trong văn bản.`;

export function getAiConfigStatus() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAi = Boolean(process.env.OPENAI_API_KEY?.trim());
  return {
    available: hasGemini || hasOpenAi,
    provider: hasGemini ? 'gemini' : hasOpenAi ? 'openai' : null,
  };
}

function extractJsonPayload(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const objStart = candidate.indexOf('{');
    const objEnd = candidate.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(candidate.slice(objStart, objEnd + 1));
    }
    throw new Error('AI response is not valid JSON');
  }
}

function normalizeAiQuestions(parsed, startIndex = 0) {
  const list = Array.isArray(parsed) ? parsed : parsed?.questions;
  if (!Array.isArray(list)) return { questions: [], incompleteQuestions: [] };

  const valid = [];
  const incomplete = [];

  for (const item of list) {
    const content = String(item?.content || '').trim();
    if (!content) continue;

    const optMap = new Map();
    for (const opt of item?.options || []) {
      const k = String(opt?.key || '').trim().toUpperCase();
      const t = String(opt?.text || '').trim();
      if (['A', 'B', 'C', 'D'].includes(k) && t) {
        optMap.set(k, t);
      }
    }
    if (['A', 'B', 'C', 'D'].some((k) => !optMap.has(k))) continue;

    const difficulty = item?.difficulty
      ? normalizeCognitiveLevel(item.difficulty, undefined)
      : undefined;
    const options = ['A', 'B', 'C', 'D'].map((key) => ({ key, text: optMap.get(key) }));
    const correctAnswer = String(item?.correctAnswer || '').trim().toUpperCase();
    const explanation = item?.explanation ? String(item.explanation).trim() : '';
    const topic = item?.topic ? String(item.topic).trim() : '';

    if (['A', 'B', 'C', 'D'].includes(correctAnswer)) {
      valid.push({
        content,
        options,
        correctAnswer,
        ...(explanation ? { explanation } : {}),
        ...(difficulty ? { difficulty } : {}),
        ...(topic ? { topic } : {}),
      });
    } else {
      const idxNum = startIndex + valid.length + incomplete.length + 1;
      incomplete.push({
        blockIndex: idxNum,
        label: `Câu ${idxNum}`,
        content,
        options,
        correctAnswer: '',
        ...(explanation ? { explanation } : {}),
        ...(difficulty ? { difficulty } : {}),
        ...(topic ? { topic } : {}),
        warnings: [`Câu ${idxNum} chưa nhận diện được đáp án đúng từ tài liệu.`],
        severity: 'warning',
      });
    }
  }
  return { questions: valid, incompleteQuestions: incomplete };
}

async function callGeminiParser(text, apiKey) {
  const candidates = [
    process.env.GEMINI_MODEL?.trim(),
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.5-flash',
    'gemini-flash-latest',
  ].filter(Boolean);
  const models = [...new Set(candidates)];
  const body = JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [{ text: `${SYSTEM_PROMPT}\n\n--- NỘI DUNG TÀI LIỆU ---\n${text}` }],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  });

  let lastError = null;
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const data = await res.json();
        const outputText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return normalizeAiQuestions(extractJsonPayload(outputText));
      }

      lastError = new Error(`Gemini API HTTP ${res.status}`);
      if (![404, 429, 500, 502, 503, 504].includes(res.status)) {
        throw lastError;
      }
    } catch (err) {
      lastError = err;
      const isRetryable =
        err?.name === 'TimeoutError' ||
        err?.name === 'AbortError' ||
        /HTTP (?:404|429|5\d\d)|not valid JSON/i.test(String(err?.message || ''));
      if (!isRetryable) {
        throw err;
      }
    }
  }

  throw lastError || new Error('Gemini API request failed');
}

async function callOpenAiParser(text, apiKey) {
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(22000),
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: text },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API HTTP ${res.status}`);
  }
  const data = await res.json();
  const outputText = data?.choices?.[0]?.message?.content || '';
  return normalizeAiQuestions(extractJsonPayload(outputText));
}

function splitTextIntoAiChunks(rawText, maxChars = 5500, maxChunks = 12) {
  const lines = String(rawText || '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const chunks = [];
  let current = [];
  let len = 0;

  for (const line of lines) {
    const nextLen = len + line.length + 1;
    if (nextLen > maxChars && current.length > 0) {
      chunks.push(current.join('\n'));
      current = [line];
      len = line.length + 1;
      if (chunks.length >= maxChunks) break;
    } else {
      current.push(line);
      len = nextLen;
    }
  }
  if (current.length > 0 && chunks.length < maxChunks) {
    chunks.push(current.join('\n'));
  }
  return chunks.filter((c) => c.trim().length > 0);
}

export async function parseQuestionsWithAi(rawText) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (!geminiKey && !openAiKey) {
    return { used: false, provider: null, questions: [], incompleteQuestions: [] };
  }

  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { used: false, provider: null, questions: [], incompleteQuestions: [] };
  }

  const chunks = splitTextIntoAiChunks(trimmed, 5500, 12);
  const callFn = geminiKey
    ? (chunk) => callGeminiParser(chunk, geminiKey)
    : (chunk) => callOpenAiParser(chunk, openAiKey);
  const provider = geminiKey ? 'ai-gemini' : 'ai-openai';

  const allQuestions = [];
  const allIncomplete = [];
  let lastError = null;

  // Run 2 chunks at a time to balance throughput and rate limits
  for (let i = 0; i < chunks.length; i += 2) {
    const batch = chunks.slice(i, i + 2);
    const settled = await Promise.allSettled(batch.map((ch) => callFn(ch)));
    for (const res of settled) {
      if (res.status === 'fulfilled') {
        allQuestions.push(...(res.value.questions || []));
        allIncomplete.push(...(res.value.incompleteQuestions || []));
      } else {
        lastError = res.reason;
      }
    }
  }

  if (allQuestions.length === 0 && allIncomplete.length === 0 && lastError) {
    throw lastError;
  }

  const reindexedIncomplete = allIncomplete.map((iq, idx) => ({
    ...iq,
    blockIndex: allQuestions.length + idx + 1,
    label: `Câu ${allQuestions.length + idx + 1}`,
  }));

  return {
    used: true,
    provider,
    questions: allQuestions,
    incompleteQuestions: reindexedIncomplete,
  };
}

