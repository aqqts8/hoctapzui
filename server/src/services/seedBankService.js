import { Question } from '../models/Question.js';
import { SYSTEM_BANK_QUESTIONS } from '../data/bank/index.js';

export async function upsertSystemQuestionBank() {
  const validKeys = SYSTEM_BANK_QUESTIONS.map((item) => item.seedKey);

  // Remove obsolete non-THPT or retired system bank questions
  await Question.deleteMany({
    scope: 'system',
    seedKey: { $nin: validKeys },
  });

  const ops = SYSTEM_BANK_QUESTIONS.map((item) => ({
    updateOne: {
      filter: { seedKey: item.seedKey },
      update: { $set: item },
      upsert: true,
    },
  }));

  const result = await Question.bulkWrite(ops, { ordered: false });
  const totalSystem = await Question.countDocuments({ scope: 'system' });

  const subjectSummary = await Question.aggregate([
    { $match: { scope: 'system' } },
    { $group: { _id: '$subject', count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  return {
    processed: SYSTEM_BANK_QUESTIONS.length,
    upserted: result.upsertedCount || 0,
    modified: result.modifiedCount || 0,
    totalSystem,
    subjectSummary,
  };
}
