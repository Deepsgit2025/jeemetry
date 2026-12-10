import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from './client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..', '..', '..');

interface SyllabusFile {
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    examScope: string;
    sortOrder: number;
    chapters: Array<{
      id: string;
      name: string;
      examScope: string;
      weightageTag: string;
      sortOrder: number;
      topics: Array<{
        id: string;
        name: string;
        examScope: string;
        subtopics: string[];
        checklist: string[];
      }>;
    }>;
  }>;
}

interface QuestionsFile {
  questions: Array<{
    id: string;
    topicId: string;
    examType: string;
    examYear: number | null;
    sourceLabel: string;
    difficulty: string;
    questionType: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    isVerifiedPyq: boolean;
  }>;
}

const ACHIEVEMENTS = [
  {
    id: 'ach-first-topic',
    code: 'FIRST_TOPIC_MASTERED',
    title: 'First Milestone',
    description: 'Complete your first topic checklist and pass its 2-question challenge.',
    category: 'MASTERY',
    icon: 'trophy',
    xpReward: 100,
    coinsReward: 25,
  },
  {
    id: 'ach-streak-3',
    code: 'STREAK_3',
    title: 'Momentum Builder',
    description: 'Maintain a 3-day consecutive study streak.',
    category: 'STREAK',
    icon: 'flame',
    xpReward: 75,
    coinsReward: 20,
  },
  {
    id: 'ach-streak-7',
    code: 'STREAK_7',
    title: 'Weekly Discipline',
    description: 'Maintain a 7-day consecutive study streak.',
    category: 'STREAK',
    icon: 'flame',
    xpReward: 200,
    coinsReward: 50,
  },
  {
    id: 'ach-focus-5h',
    code: 'FOCUS_5_HOURS',
    title: 'Deep Focus',
    description: 'Log 5 hours of verified focus timer sessions.',
    category: 'FOCUS',
    icon: 'clock',
    xpReward: 150,
    coinsReward: 35,
  },
  {
    id: 'ach-pyq-25',
    code: 'PYQ_SOLVER_25',
    title: 'Problem Solver',
    description: 'Attempt 25 practice or PYQ problems.',
    category: 'PRACTICE',
    icon: 'target',
    xpReward: 120,
    coinsReward: 30,
  },
  {
    id: 'ach-goal-5',
    code: 'GOALS_5',
    title: 'Goal Crusher',
    description: 'Complete 5 daily or weekly study goals.',
    category: 'GOALS',
    icon: 'check-circle',
    xpReward: 120,
    coinsReward: 30,
  },
  {
    id: 'ach-chapter-complete',
    code: 'CHAPTER_MASTER',
    title: 'Chapter Conqueror',
    description: 'Master all topics within any single chapter.',
    category: 'MASTERY',
    icon: 'award',
    xpReward: 250,
    coinsReward: 60,
  },
];

export function seedDatabase(): void {
  const db = getDb();

  const syllabus = JSON.parse(
    readFileSync(resolve(rootDir, 'data', 'syllabus', 'jee-syllabus.json'), 'utf8'),
  ) as SyllabusFile;

  const questionsData = JSON.parse(
    readFileSync(resolve(rootDir, 'data', 'questions', 'starter-questions.json'), 'utf8'),
  ) as QuestionsFile;

  const insertSubject = db.prepare(`
    INSERT INTO subjects (id, code, name, exam_scope, sort_order)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      code = excluded.code,
      name = excluded.name,
      exam_scope = excluded.exam_scope,
      sort_order = excluded.sort_order
  `);

  const insertChapter = db.prepare(`
    INSERT INTO chapters (id, subject_id, name, exam_scope, weightage_tag, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      subject_id = excluded.subject_id,
      name = excluded.name,
      exam_scope = excluded.exam_scope,
      weightage_tag = excluded.weightage_tag,
      sort_order = excluded.sort_order
  `);

  const insertTopic = db.prepare(`
    INSERT INTO topics (id, chapter_id, name, exam_scope, subtopics_json, checklist_json, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      chapter_id = excluded.chapter_id,
      name = excluded.name,
      exam_scope = excluded.exam_scope,
      subtopics_json = excluded.subtopics_json,
      checklist_json = excluded.checklist_json,
      sort_order = excluded.sort_order
  `);

  const insertQuestion = db.prepare(`
    INSERT INTO questions (
      id, topic_id, exam_type, exam_year, source_label, difficulty,
      question_type, prompt, options_json, correct_answer, explanation,
      is_verified_pyq, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);

  const insertAchievement = db.prepare(`
    INSERT INTO achievements (id, code, title, description, category, icon, xp_reward, coins_reward)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      category = excluded.category,
      icon = excluded.icon,
      xp_reward = excluded.xp_reward,
      coins_reward = excluded.coins_reward
  `);

  db.exec('BEGIN');
  try {
    for (const subject of syllabus.subjects) {
      insertSubject.run(subject.id, subject.code, subject.name, subject.examScope, subject.sortOrder);
      for (const chapter of subject.chapters) {
        insertChapter.run(
          chapter.id,
          subject.id,
          chapter.name,
          chapter.examScope,
          chapter.weightageTag,
          chapter.sortOrder,
        );
        chapter.topics.forEach((topic, idx) => {
          insertTopic.run(
            topic.id,
            chapter.id,
            topic.name,
            topic.examScope,
            JSON.stringify(topic.subtopics),
            JSON.stringify(topic.checklist),
            idx + 1,
          );
        });
      }
    }

    const now = new Date().toISOString();
    for (const q of questionsData.questions) {
      insertQuestion.run(
        q.id,
        q.topicId,
        q.examType,
        q.examYear,
        q.sourceLabel,
        q.difficulty,
        q.questionType,
        q.prompt,
        JSON.stringify(q.options ?? []),
        q.correctAnswer,
        q.explanation,
        q.isVerifiedPyq ? 1 : 0,
        now,
      );
    }

    for (const a of ACHIEVEMENTS) {
      insertAchievement.run(
        a.id,
        a.code,
        a.title,
        a.description,
        a.category,
        a.icon,
        a.xpReward,
        a.coinsReward,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
