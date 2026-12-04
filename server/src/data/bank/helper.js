import { normalizeCognitiveLevel } from '../../constants/thpt.js';

export function q(
  seedKey,
  subject,
  grade,
  topic,
  difficulty,
  content,
  [a, b, c, d],
  correctAnswer,
  explanation,
  tags = []
) {
  return {
    seedKey,
    subject,
    grade,
    topic,
    difficulty: normalizeCognitiveLevel(difficulty, 'thong_hieu'),
    content,
    options: [
      { key: 'A', text: a },
      { key: 'B', text: b },
      { key: 'C', text: c },
      { key: 'D', text: d },
    ],
    correctAnswer,
    explanation,
    tags,
    scope: 'system',
    ownerId: null,
    sourceType: 'seed',
    sourceFileName: 'ngan-hang-thpt',
  };
}
