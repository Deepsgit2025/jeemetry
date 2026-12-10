export interface UserProfile {
  userId: string;
  fullName: string;
  examTrack: 'JEE_MAIN' | 'JEE_MAIN_ADVANCED';
  targetYear: number;
  prepLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  dailyHours: number;
  targetScoreOrPercentile: string;
  xp: number;
  coins: number;
  streakDays: number;
  lastStudyDate: string | null;
  onboardingCompleted: boolean;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  user: { id: string; email: string; created_at: string };
  profile: UserProfile | null;
  isPremium: boolean;
}

export type TopicStatus =
  | 'NOT_STARTED'
  | 'LEARNING'
  | 'PRACTICING'
  | 'REVISION_REQUIRED'
  | 'MASTERED';

export interface TopicProgress {
  status: TopicStatus;
  completionPct: number;
  checklistDone: number[];
  questionsAttempted: number;
  correctAnswers: number;
  accuracyPct: number;
  timeSpentSeconds: number;
  lastStudiedAt: string | null;
  challengeUnlockedAt: string | null;
}

export interface Topic {
  id: string;
  chapterId: string;
  name: string;
  examScope: string;
  subtopics: string[];
  checklist: string[];
  progress: TopicProgress;
}

export interface Chapter {
  id: string;
  subjectId: string;
  name: string;
  examScope: string;
  weightageTag: string;
  completionPct: number;
  masteredTopics: number;
  totalTopics: number;
  topics: Topic[];
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  examScope: string;
  completionPct: number;
  masteredTopics: number;
  totalTopics: number;
  chapters: Chapter[];
}

export interface Question {
  id: string;
  topicId: string;
  topicName?: string;
  chapterId?: string;
  chapterName?: string;
  subjectId?: string;
  subjectName?: string;
  subjectCode?: string;
  examType: 'JEE_MAIN' | 'JEE_ADVANCED';
  examYear: number | null;
  sourceLabel: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  questionType: 'MCQ' | 'NUMERICAL';
  prompt: string;
  options: string[];
  correctAnswer?: string;
  explanation?: string;
  isVerifiedPyq: boolean;
  isBookmarked?: boolean;
}

export interface Goal {
  id: string;
  title: string;
  period: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  metricType: 'TOPICS' | 'QUESTIONS' | 'MINUTES' | 'CHAPTERS' | 'MOCK_TESTS';
  targetValue: number;
  currentValue: number;
  topicId: string | null;
  topicName: string | null;
  chapterId: string | null;
  chapterName: string | null;
  subjectId: string | null;
  subjectName: string | null;
  subjectCode: string | null;
  dueDate: string;
  status: 'ACTIVE' | 'COMPLETED' | 'MISSED';
  completedAt: string | null;
  createdAt: string;
}

export interface RewardGrant {
  xpDelta: number;
  coinsDelta: number;
  unlockedAchievements: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    xpReward: number;
    coinsReward: number;
  }>;
}

export interface AnalyticsOverview {
  healthScore: {
    score: number;
    formula: string;
    breakdown: {
      syllabusPct: number;
      accuracyPct: number;
      goalCompletionPct: number;
      consistencyPct: number;
    };
  };
  totals: {
    questionsAttempted: number;
    correctAnswers: number;
    incorrectAnswers: number;
    accuracyPct: number;
    avgTimePerQuestionSeconds: number;
    totalFocusSeconds: number;
    streakDays: number;
    xp: number;
    coins: number;
    goalCompletionPct: number;
  };
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    completionPct: number;
    masteredTopics: number;
    totalTopics: number;
    attempted: number;
    correct: number;
    accuracyPct: number;
    timeSpentSeconds: number;
  }>;
  chapters: Array<{
    id: string;
    name: string;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    completionPct: number;
    attempted: number;
    correct: number;
    accuracyPct: number | null;
    timeSpentSeconds: number;
  }>;
  strongestChapters: Array<{
    id: string;
    name: string;
    subjectCode: string;
    attempted: number;
    accuracyPct: number | null;
  }>;
  weakestChapters: Array<{
    id: string;
    name: string;
    subjectCode: string;
    attempted: number;
    accuracyPct: number | null;
  }>;
  topicsRequiringRevision: Array<{
    id: string;
    name: string;
    chapterName: string;
    subjectCode: string;
    status: string;
    attempted: number;
    accuracyPct: number;
  }>;
  dailyTrend: Array<{
    date: string;
    focusMinutes: number;
    attempts: number;
    accuracyPct: number;
  }>;
  recommendations: string[];
}
