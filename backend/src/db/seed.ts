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
      classLevel?: string;
      difficulty?: string;
      weightageTag: string;
      sortOrder: number;
      topics: Array<{
        id: string;
        name: string;
        examScope: string;
        learningObjective?: string;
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
    id: 'ach-first-step',
    code: 'FIRST_STEP',
    title: 'First Step',
    description: 'Complete your first custom study task.',
    category: 'TASKS',
    icon: 'check-square',
    rarity: 'COMMON',
    unlockCondition: 'Complete 1 task',
    xpReward: 40,
    coinsReward: 10,
  },
  {
    id: 'ach-first-topic',
    code: 'FIRST_TOPIC_MASTERED',
    title: 'First Milestone',
    description: 'Complete your first topic checklist and pass its 2-question challenge.',
    category: 'MASTERY',
    icon: 'trophy',
    rarity: 'COMMON',
    unlockCondition: 'Master 1 syllabus topic',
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
    rarity: 'COMMON',
    unlockCondition: 'Reach a 3-day streak',
    xpReward: 75,
    coinsReward: 20,
  },
  {
    id: 'ach-streak-7',
    code: 'STREAK_7',
    title: 'Consistent',
    description: 'Complete tasks or study for 7 consecutive days.',
    category: 'STREAK',
    icon: 'flame',
    rarity: 'RARE',
    unlockCondition: 'Reach a 7-day study streak',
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
    rarity: 'RARE',
    unlockCondition: 'Log 5 hours in Focus Timer',
    xpReward: 150,
    coinsReward: 35,
  },
  {
    id: 'ach-focus-master',
    code: 'FOCUS_MASTER',
    title: 'Focus Master',
    description: 'Complete 20 verified focus sessions.',
    category: 'FOCUS',
    icon: 'clock',
    rarity: 'EPIC',
    unlockCondition: 'Complete 20 focus sessions',
    xpReward: 220,
    coinsReward: 55,
  },
  {
    id: 'ach-pyq-25',
    code: 'PYQ_SOLVER_25',
    title: 'Problem Solver',
    description: 'Attempt 25 practice or PYQ problems.',
    category: 'PRACTICE',
    icon: 'target',
    rarity: 'COMMON',
    unlockCondition: 'Attempt 25 questions',
    xpReward: 120,
    coinsReward: 30,
  },
  {
    id: 'ach-question-pro',
    code: 'QUESTION_PRO',
    title: 'Question Pro',
    description: 'Solve 500 practice or PYQ questions.',
    category: 'PRACTICE',
    icon: 'target',
    rarity: 'LEGENDARY',
    unlockCondition: 'Attempt 500 questions',
    xpReward: 500,
    coinsReward: 150,
  },
  {
    id: 'ach-perfectionist',
    code: 'PERFECTIONIST',
    title: 'Perfectionist',
    description: 'Achieve 90%+ accuracy in a topic verification challenge.',
    category: 'MASTERY',
    icon: 'sparkles',
    rarity: 'RARE',
    unlockCondition: 'Score 2/2 (100%) on a topic challenge',
    xpReward: 130,
    coinsReward: 35,
  },
  {
    id: 'ach-goal-5',
    code: 'GOALS_5',
    title: 'Goal Crusher',
    description: 'Complete 5 daily or weekly study goals.',
    category: 'GOALS',
    icon: 'check-circle',
    rarity: 'RARE',
    unlockCondition: 'Complete 5 goals',
    xpReward: 120,
    coinsReward: 30,
  },
  {
    id: 'ach-weekly-champion',
    code: 'WEEKLY_CHAMPION',
    title: 'Weekly Champion',
    description: 'Complete at least 3 weekly goals.',
    category: 'GOALS',
    icon: 'award',
    rarity: 'EPIC',
    unlockCondition: 'Complete 3 weekly goals',
    xpReward: 240,
    coinsReward: 60,
  },
  {
    id: 'ach-chapter-complete',
    code: 'CHAPTER_MASTER',
    title: 'Chapter Conqueror',
    description: 'Master all topics within any single chapter.',
    category: 'MASTERY',
    icon: 'award',
    rarity: 'EPIC',
    unlockCondition: 'Master all topics in 1 chapter',
    xpReward: 250,
    coinsReward: 60,
  },
  {
    id: 'ach-chapter-master-10',
    code: 'CHAPTER_MASTER_10',
    title: 'Chapter Master',
    description: 'Complete 10 topic verification challenges.',
    category: 'MASTERY',
    icon: 'trophy',
    rarity: 'EPIC',
    unlockCondition: 'Master 10 syllabus topics',
    xpReward: 350,
    coinsReward: 90,
  },
  {
    id: 'ach-custom-legend',
    code: 'CUSTOM_LEGEND',
    title: 'Custom Legend',
    description: 'Complete 50 custom study or personal tasks.',
    category: 'TASKS',
    icon: 'crown',
    rarity: 'LEGENDARY',
    unlockCondition: 'Complete 50 custom tasks',
    xpReward: 450,
    coinsReward: 120,
  },
  {
    id: 'ach-pyq-100',
    code: 'FIRST_100_PYQS',
    title: 'First 100 PYQs Solved',
    description: 'Solve 100 JEE previous-year questions.',
    category: 'PRACTICE',
    icon: 'target',
    rarity: 'RARE',
    unlockCondition: 'Solve 100 PYQs',
    xpReward: 200,
    coinsReward: 50,
  },
  {
    id: 'ach-focus-100h',
    code: 'FIRST_100_HOURS',
    title: 'First 100 Study Hours',
    description: 'Accumulate 100 hours of verified deep focus study.',
    category: 'FOCUS',
    icon: 'clock',
    rarity: 'LEGENDARY',
    unlockCondition: 'Log 100 study hours',
    xpReward: 600,
    coinsReward: 150,
  },
  {
    id: 'ach-first-mock',
    code: 'FIRST_MOCK_TEST',
    title: 'First Full-Length Mock Test',
    description: 'Complete your first mock test target.',
    category: 'MOCK',
    icon: 'shield',
    rarity: 'RARE',
    unlockCondition: 'Complete 1 mock test goal',
    xpReward: 150,
    coinsReward: 40,
  },
  {
    id: 'ach-first-revision',
    code: 'FIRST_COMPLETE_REVISION',
    title: 'First Complete Revision',
    description: 'Complete a chapter revision goal or revision task.',
    category: 'REVISION',
    icon: 'compass',
    rarity: 'RARE',
    unlockCondition: 'Complete 1 revision goal or task',
    xpReward: 140,
    coinsReward: 35,
  },
  {
    id: 'ach-90-acc-chapter',
    code: 'FIRST_90_ACCURACY_CHAPTER',
    title: 'First 90% Accuracy Chapter',
    description: 'Achieve 90%+ accuracy in a chapter with at least 10 attempted questions.',
    category: 'ACCURACY',
    icon: 'zap',
    rarity: 'EPIC',
    unlockCondition: '90%+ accuracy in a chapter (min 10 Qs)',
    xpReward: 300,
    coinsReward: 75,
  },
  {
    id: 'ach-all-syllabus',
    code: 'ALL_SYLLABUS_COMPLETE',
    title: 'All Three Subject Syllabuses Completed',
    description: 'Master all topics across Physics, Chemistry, and Mathematics.',
    category: 'MASTERY',
    icon: 'trophy',
    rarity: 'LEGENDARY',
    unlockCondition: 'Master 100% of P, C, M topics',
    xpReward: 1000,
    coinsReward: 250,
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
    INSERT INTO chapters (id, subject_id, name, exam_scope, class_level, difficulty, weightage_tag, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      subject_id = excluded.subject_id,
      name = excluded.name,
      exam_scope = excluded.exam_scope,
      class_level = excluded.class_level,
      difficulty = excluded.difficulty,
      weightage_tag = excluded.weightage_tag,
      sort_order = excluded.sort_order
  `);

  const insertTopic = db.prepare(`
    INSERT INTO topics (id, chapter_id, name, exam_scope, learning_objective, subtopics_json, checklist_json, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      chapter_id = excluded.chapter_id,
      name = excluded.name,
      exam_scope = excluded.exam_scope,
      learning_objective = excluded.learning_objective,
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
    INSERT INTO achievements (id, code, title, description, category, icon, rarity, unlock_condition, xp_reward, coins_reward)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      category = excluded.category,
      icon = excluded.icon,
      rarity = excluded.rarity,
      unlock_condition = excluded.unlock_condition,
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
          chapter.classLevel ?? 'Class 11',
          chapter.difficulty ?? 'MEDIUM',
          chapter.weightageTag,
          chapter.sortOrder,
        );
        chapter.topics.forEach((topic, idx) => {
          insertTopic.run(
            topic.id,
            chapter.id,
            topic.name,
            topic.examScope,
            topic.learningObjective ?? '',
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
        a.rarity,
        a.unlockCondition,
        a.xpReward,
        a.coinsReward,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // Idempotently seed default MyBooksX advertisement if advertisements table is empty
  const adCount = (db.prepare('SELECT COUNT(*) as cnt FROM advertisements').get() as { cnt: number }).cnt;
  if (adCount === 0) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO advertisements
        (id, title, description, cta_text, destination_url, image_url, placement, is_active, start_date, end_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, NULL, NULL, ?, ?)`,
    ).run(
      'ad-mybooksx',
      'Build something bigger with MyBooksX.',
      'Discover custom software, websites and digital solutions.',
      'Explore MyBooksX',
      'https://mybooksx.pages.dev/',
      'https://mybooksx.pages.dev/logo/mybooksx-logo.png',
      'DASHBOARD_CARD',
      now,
      now,
    );
  } else {
    db.prepare(
      `UPDATE advertisements SET image_url = ? WHERE id = 'ad-mybooksx' AND (image_url IS NULL OR image_url = '')`,
    ).run('https://mybooksx.pages.dev/logo/mybooksx-logo.png');
  }
}
