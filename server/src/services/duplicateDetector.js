import { Exam } from '../models/Exam.js';
import { Question } from '../models/Question.js';
import {
  computePreparedQuestionSimilarity,
  prepareNormalizedQuestion,
} from '../utils/textSimilarity.js';

export const SIMILARITY_THRESHOLD = 0.85;

function classifyMatch(similarity) {
  if (similarity >= 0.995) {
    return { matchType: 'exact', similarityPercent: 100 };
  }
  return {
    matchType: 'similar',
    similarityPercent: Math.min(99, Math.round(similarity * 100)),
  };
}

/**
 * Pure matching function so unit tests can verify without a live database connection.
 */
export function evaluateDuplicatesAgainstCorpus(questions, bankCandidates = []) {
  const inputList = Array.isArray(questions) ? questions : [];
  const preparedInput = inputList.map((q) => prepareNormalizedQuestion(q));
  const preparedCorpus = bankCandidates.map((cand) => ({
    ...cand,
    prepared: prepareNormalizedQuestion(cand),
  }));

  const matchesByIndex = new Map();

  const recordBestMatch = (questionIndex, candidateMatch) => {
    const existing = matchesByIndex.get(questionIndex);
    if (!existing || candidateMatch.similarityPercent > existing.similarityPercent) {
      matchesByIndex.set(questionIndex, candidateMatch);
    }
  };

  // Level 1: Internal duplicates within the same exam (compare i < j so later questions flag conflict)
  for (let i = 0; i < inputList.length; i += 1) {
    if (!preparedInput[i].contentNorm) continue;
    for (let j = i + 1; j < inputList.length; j += 1) {
      if (!preparedInput[j].contentNorm) continue;
      const sim = computePreparedQuestionSimilarity(preparedInput[i], preparedInput[j]);
      if (sim >= SIMILARITY_THRESHOLD) {
        const { matchType, similarityPercent } = classifyMatch(sim);
        recordBestMatch(j, {
          questionIndex: j,
          questionNumber: j + 1,
          questionContent: inputList[j].content || '',
          matchType,
          similarityPercent,
          source: 'internal',
          conflictQuestionIndex: i,
          conflictQuestionNumber: i + 1,
          matchedExamId: null,
          matchedExamTitle: 'Nội bộ trong cùng đề',
          matchedContent: inputList[i].content || '',
          matchedCorrectAnswer: inputList[i].correctAnswer || '',
        });
      }
    }
  }

  // Level 2: Duplicates against approved exams and system question bank in Ngân hàng đề
  for (let idx = 0; idx < inputList.length; idx += 1) {
    const prepA = preparedInput[idx];
    if (!prepA.contentNorm) continue;

    for (const cand of preparedCorpus) {
      const sim = computePreparedQuestionSimilarity(prepA, cand.prepared);
      if (sim >= SIMILARITY_THRESHOLD) {
        const { matchType, similarityPercent } = classifyMatch(sim);
        recordBestMatch(idx, {
          questionIndex: idx,
          questionNumber: idx + 1,
          questionContent: inputList[idx].content || '',
          matchType,
          similarityPercent,
          source: 'bank',
          conflictQuestionIndex: null,
          conflictQuestionNumber: null,
          matchedExamId: cand.examId ? String(cand.examId) : null,
          matchedExamTitle: cand.examTitle || 'Ngân hàng đề',
          matchedContent: cand.content || '',
          matchedCorrectAnswer: cand.correctAnswer || '',
        });
      }
    }
  }

  const matches = [...matchesByIndex.values()].sort(
    (a, b) => a.questionIndex - b.questionIndex
  );

  const internalDuplicateCount = matches.filter((m) => m.source === 'internal').length;
  const bankDuplicateCount = matches.filter((m) => m.source === 'bank').length;
  const exactCount = matches.filter((m) => m.matchType === 'exact').length;
  const highSimilarityCount = matches.filter((m) => m.matchType === 'similar').length;

  return {
    checkedAt: new Date().toISOString(),
    totalQuestions: inputList.length,
    duplicateCount: matches.length,
    internalDuplicateCount,
    bankDuplicateCount,
    exactCount,
    highSimilarityCount,
    hasDuplicates: matches.length > 0,
    matches,
  };
}

/**
 * Queries MongoDB for approved bank exams + system bank questions of the target subject,
 * then checks both internal and Ngân hàng đề duplicates.
 */
export async function detectDuplicates({ questions, subject = '', excludeExamId = null } = {}) {
  const inputList = Array.isArray(questions) ? questions : [];
  if (inputList.length === 0) {
    return evaluateDuplicatesAgainstCorpus([], []);
  }

  const cleanSubject = String(subject || '').trim();
  const approvedFilter = {
    status: 'approved',
    ...(cleanSubject ? { subject: cleanSubject } : {}),
    ...(excludeExamId ? { _id: { $ne: excludeExamId } } : {}),
  };

  const systemBankFilter = {
    scope: 'system',
    ...(cleanSubject ? { subject: cleanSubject } : {}),
  };

  const [approvedExams, systemQuestions] = await Promise.all([
    Exam.find(approvedFilter).select('_id title subject questions').lean(),
    Question.find(systemBankFilter).select('_id content options correctAnswer subject topic').lean(),
  ]);

  const bankCandidates = [];

  for (const exam of approvedExams) {
    for (const q of exam.questions || []) {
      bankCandidates.push({
        examId: exam._id,
        examTitle: exam.title,
        content: q.content,
        options: q.options,
        correctAnswer: q.correctAnswer,
      });
    }
  }

  for (const sq of systemQuestions) {
    bankCandidates.push({
      examId: null,
      examTitle: `Ngân hàng đề (${sq.subject || cleanSubject || 'THPT'})`,
      content: sq.content,
      options: sq.options,
      correctAnswer: sq.correctAnswer,
    });
  }

  return evaluateDuplicatesAgainstCorpus(inputList, bankCandidates);
}

