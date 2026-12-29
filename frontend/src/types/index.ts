export interface UserProfile {
  userId: string;
  fullName: string;
  educationStage?: 'CLASS_11' | 'CLASS_12' | 'DROPPER';
  examTrack: 'JEE_MAIN' | 'JEE_ADVANCED' | 'JEE_MAIN_ADVANCED';
  targetYear: number;
  prepLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  dailyHours: number;
  targetScoreOrPercentile: string;
  desiredRank?: number | null;
  currentMockScore?: number | null;
  coachingMode?: 'COACHING' | 'SELF_STUDY' | 'BOTH';
  physicsConfidence?: number;
  chemistryConfidence?: number;
  mathConfidence?: number;
  onboardingStep?: number;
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
  user: {
    id: string;
    email: string;
    emailVerified?: boolean;
    totpEnabled?: boolean;
    role?: string;
    created_at: string;
  };
  profile: UserProfile | null;
  isPremium: boolean;
  devVerificationCode?: string;
}

export interface Advertisement {
  id: string;
  title: string;
  description: string;
  cta_text: string;
  destination_url: string;
  image_url: string;
  placement: 'DASHBOARD_CARD' | 'SECONDARY_BANNER';
  is_active?: number;
  start_date?: string | null;
  end_date?: string | null;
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
  learningObjective?: string;
  subtopics: string[];
  checklist: string[];
  progress: TopicProgress;
}

export interface Chapter {
  id: string;
  subjectId: string;
  name: string;
  examScope: string;
  classLevel?: string;
  difficulty?: string;
  weightageTag: string;
  isLocked?: boolean;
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

export interface CustomCategory {
  id: string;
  name: string;
  color: string;
}

export interface CustomTask {
  id: string;
  title: string;
  description: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  jeeTopicId?: string | null;
  jeeTopicName?: string | null;
  jeeChapterName?: string | null;
  jeeSubjectName?: string | null;
  subjectLabel: string;
  topicLabel: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  sortOrder: number;
  startDate: string;
  dueDate: string;
  recurrence: 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
  estimatedMinutes: number;
  actualMinutes: number;
  checklist: Array<{ text: string; done: boolean }>;
  progressPct: number;
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
  notes: string;
  rewardGranted: boolean;
  completedAt: string | null;
}

export interface TaskDashboardSummary {
  total: number;
  todayCount: number;
  overdueCount: number;
  upcomingCount: number;
  completedCount: number;
  weeklyCompletionRate: number;
  categoryProgress: Array<{
    name: string;
    color: string;
    total: number;
    completed: number;
  }>;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  metricType: 'TASKS' | 'TOPICS' | 'CHAPTERS' | 'QUESTIONS' | 'FOCUS_HOURS' | 'STREAK' | 'REVISION';
  targetValue: number;
  currentValue: number;
  durationDays: number;
  startDate: string;
  endDate: string;
  xpReward: number;
  coinsReward: number;
  status: 'ACTIVE' | 'COMPLETED' | 'EXPIRED';
  isPredefined: boolean;
  completedAt: string | null;
}

export interface ChallengeTemplate {
  key: string;
  title: string;
  description: string;
  metricType: Challenge['metricType'];
  targetValue: number;
  durationDays: number;
  xpReward: number;
  coinsReward: number;
}

export interface VisualAnalytics {
  range: 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  series: Array<{
    label: string;
    date?: string;
    tasksCompleted: number;
    focusMinutes: number;
    questionsAttempted: number;
  }>;
  heatmap: Array<{
    date: string;
    tasksCompleted: number;
    focusMinutes: number;
    questionsAttempted: number;
    score: number;
  }>;
  monthlyCalendar: Array<{
    date: string;
    tasksCompleted: number;
    focusMinutes: number;
    questionsAttempted: number;
    score: number;
  }>;
  categoryStats: Array<{
    name: string;
    color: string;
    total: number;
    completed: number;
  }>;
  subjectFocus: Array<{
    name: string;
    code: string;
    minutes: number;
  }>;
  goalSuccess: {
    total: number;
    completed: number;
    missed: number;
    ratePct: number;
  };
  streaks: {
    currentStreak: number;
    longestStreak: number;
    activeDaysLast30: number;
  };
}
