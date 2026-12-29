import { getDb } from './client.js';

export function initSchema(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      google_sub TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      exam_track TEXT NOT NULL DEFAULT 'JEE_MAIN_ADVANCED',
      target_year INTEGER NOT NULL DEFAULT 2027,
      prep_level TEXT NOT NULL DEFAULT 'INTERMEDIATE',
      daily_hours REAL NOT NULL DEFAULT 6,
      target_score_or_percentile TEXT NOT NULL DEFAULT '99+ percentile',
      xp INTEGER NOT NULL DEFAULT 0,
      coins INTEGER NOT NULL DEFAULT 0,
      streak_days INTEGER NOT NULL DEFAULT 0,
      last_study_date TEXT,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      refresh_token_hash TEXT NOT NULL,
      device_id TEXT NOT NULL,
      device_name TEXT NOT NULL,
      revoked_at TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      exam_scope TEXT NOT NULL DEFAULT 'BOTH',
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      exam_scope TEXT NOT NULL DEFAULT 'BOTH',
      weightage_tag TEXT NOT NULL DEFAULT 'CORE',
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      exam_scope TEXT NOT NULL DEFAULT 'BOTH',
      subtopics_json TEXT NOT NULL DEFAULT '[]',
      checklist_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_topic_progress (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'NOT_STARTED',
      completion_pct INTEGER NOT NULL DEFAULT 0,
      checklist_done_json TEXT NOT NULL DEFAULT '[]',
      questions_attempted INTEGER NOT NULL DEFAULT 0,
      correct_answers INTEGER NOT NULL DEFAULT 0,
      time_spent_seconds INTEGER NOT NULL DEFAULT 0,
      last_studied_at TEXT,
      challenge_unlocked_at TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, topic_id)
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      exam_type TEXT NOT NULL,
      exam_year INTEGER,
      source_label TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      question_type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      options_json TEXT NOT NULL DEFAULT '[]',
      correct_answer TEXT NOT NULL,
      explanation TEXT NOT NULL,
      is_verified_pyq INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS question_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      context TEXT NOT NULL DEFAULT 'PRACTICE',
      student_answer TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      is_correct INTEGER NOT NULL,
      time_taken_seconds INTEGER NOT NULL,
      attempt_number INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookmarked_questions (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      period TEXT NOT NULL,
      metric_type TEXT NOT NULL,
      target_value INTEGER NOT NULL,
      current_value INTEGER NOT NULL DEFAULT 0,
      topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reward_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      xp_delta INTEGER NOT NULL DEFAULT 0,
      coins_delta INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      icon TEXT NOT NULL,
      xp_reward INTEGER NOT NULL DEFAULT 0,
      coins_reward INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_achievements (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
      unlocked_at TEXT NOT NULL,
      PRIMARY KEY (user_id, achievement_id)
    );

    CREATE TABLE IF NOT EXISTS purchase_entitlements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_code TEXT NOT NULL,
      provider TEXT NOT NULL,
      order_id TEXT,
      payment_id TEXT,
      amount_inr INTEGER NOT NULL,
      status TEXT NOT NULL,
      purchased_at TEXT NOT NULL,
      verified_at TEXT
    );

    CREATE TABLE IF NOT EXISTS device_registrations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_id TEXT NOT NULL,
      device_name TEXT NOT NULL,
      platform TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, device_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'INFO',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_categories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#A995E8',
      created_at TEXT NOT NULL,
      UNIQUE(user_id, name)
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category_id TEXT REFERENCES custom_categories(id) ON DELETE SET NULL,
      subject_label TEXT NOT NULL DEFAULT 'General',
      topic_label TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'MEDIUM',
      sort_order INTEGER NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      recurrence TEXT NOT NULL DEFAULT 'NONE',
      estimated_minutes INTEGER NOT NULL DEFAULT 30,
      actual_minutes INTEGER NOT NULL DEFAULT 0,
      checklist_json TEXT NOT NULL DEFAULT '[]',
      progress_pct INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'TODO',
      notes TEXT NOT NULL DEFAULT '',
      reward_granted INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      metric_type TEXT NOT NULL,
      target_value INTEGER NOT NULL,
      current_value INTEGER NOT NULL DEFAULT 0,
      duration_days INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      xp_reward INTEGER NOT NULL DEFAULT 100,
      coins_reward INTEGER NOT NULL DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      is_predefined INTEGER NOT NULL DEFAULT 0,
      reward_granted INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entry_date TEXT NOT NULL,
      studied TEXT NOT NULL DEFAULT '',
      understood TEXT NOT NULL DEFAULT '',
      difficulties TEXT NOT NULL DEFAULT '',
      learnings TEXT NOT NULL DEFAULT '',
      next_day_notes TEXT NOT NULL DEFAULT '',
      prompt_question TEXT NOT NULL DEFAULT 'What did you improve today?',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doubts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_label TEXT NOT NULL DEFAULT 'Physics',
      chapter_label TEXT NOT NULL DEFAULT '',
      topic_label TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      attachment_data TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'MEDIUM',
      status TEXT NOT NULL DEFAULT 'UNRESOLVED',
      resolution_notes TEXT NOT NULL DEFAULT '',
      resolved_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_materials (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      subject_label TEXT NOT NULL DEFAULT 'General',
      chapter_label TEXT NOT NULL DEFAULT '',
      topic_label TEXT NOT NULL DEFAULT '',
      resource_type TEXT NOT NULL DEFAULT 'LINK',
      url_or_ref TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      file_mime TEXT NOT NULL DEFAULT '',
      file_size INTEGER NOT NULL DEFAULT 0,
      file_data TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS topic_notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL,
      subject_label TEXT NOT NULL DEFAULT '',
      topic_label TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      content_markdown TEXT NOT NULL DEFAULT '',
      formulas TEXT NOT NULL DEFAULT '',
      examples TEXT NOT NULL DEFAULT '',
      observations TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, topic_id)
    );

    CREATE TABLE IF NOT EXISTS test_reviews (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      test_name TEXT NOT NULL,
      test_date TEXT NOT NULL,
      total_questions INTEGER NOT NULL,
      correct_count INTEGER NOT NULL DEFAULT 0,
      incorrect_count INTEGER NOT NULL DEFAULT 0,
      unattempted_count INTEGER NOT NULL DEFAULT 0,
      time_taken_minutes INTEGER NOT NULL DEFAULT 0,
      subject_breakdown_json TEXT NOT NULL DEFAULT '{}',
      chapter_breakdown_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS test_review_questions (
      id TEXT PRIMARY KEY,
      test_review_id TEXT NOT NULL REFERENCES test_reviews(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question_ref TEXT NOT NULL,
      subject_label TEXT NOT NULL DEFAULT 'Physics',
      chapter_label TEXT NOT NULL DEFAULT '',
      is_correct INTEGER NOT NULL DEFAULT 0,
      unattempted INTEGER NOT NULL DEFAULT 0,
      time_spent_sec INTEGER NOT NULL DEFAULT 0,
      difficulty TEXT NOT NULL DEFAULT 'MEDIUM',
      mistake_reason TEXT NOT NULL DEFAULT '',
      next_time_plan TEXT NOT NULL DEFAULT '',
      to_revise INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exam_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      event_type TEXT NOT NULL DEFAULT 'DEADLINE',
      event_date TEXT NOT NULL,
      is_verified INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'REVISION',
      remind_at TEXT NOT NULL,
      repeat_rule TEXT NOT NULL DEFAULT 'NONE',
      status TEXT NOT NULL DEFAULT 'PENDING',
      snoozed_until TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chapters_subject ON chapters(subject_id);
    CREATE INDEX IF NOT EXISTS idx_topics_chapter ON topics(chapter_id);
    CREATE INDEX IF NOT EXISTS idx_questions_topic ON questions(topic_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_user_topic ON question_attempts(user_id, topic_id);
    CREATE INDEX IF NOT EXISTS idx_goals_user ON goals(user_id, due_date);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON study_sessions(user_id, started_at);
    CREATE INDEX IF NOT EXISTS idx_rewards_user ON reward_events(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON tasks(user_id, due_date, status);
    CREATE INDEX IF NOT EXISTS idx_challenges_user ON challenges(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_journal_user_date ON journal_entries(user_id, entry_date);
    CREATE INDEX IF NOT EXISTS idx_doubts_user_status ON doubts(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_materials_user ON study_materials(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_notes_user_topic ON topic_notes(user_id, topic_id);
    CREATE INDEX IF NOT EXISTS idx_test_reviews_user ON test_reviews(user_id, test_date);
    CREATE INDEX IF NOT EXISTS idx_test_q_review ON test_review_questions(test_review_id, user_id);
    CREATE TABLE IF NOT EXISTS revision_schedule (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'REV_1',
      due_date TEXT NOT NULL,
      completed_at TEXT,
      accuracy_pct INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, topic_id, stage)
    );

    CREATE TABLE IF NOT EXISTS study_plan_recommendations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_date TEXT NOT NULL,
      topic_id TEXT,
      title TEXT NOT NULL,
      reason TEXT NOT NULL,
      priority_score INTEGER NOT NULL DEFAULT 50,
      estimated_minutes INTEGER NOT NULL DEFAULT 45,
      status TEXT NOT NULL DEFAULT 'PENDING',
      task_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_targets (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      target_percentile REAL NOT NULL DEFAULT 99.0,
      target_score INTEGER NOT NULL DEFAULT 220,
      target_exam_date TEXT NOT NULL DEFAULT '',
      target_daily_minutes INTEGER NOT NULL DEFAULT 240,
      physics_target_pct INTEGER NOT NULL DEFAULT 85,
      chemistry_target_pct INTEGER NOT NULL DEFAULT 85,
      math_target_pct INTEGER NOT NULL DEFAULT 85,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mistake_notebook (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question_id TEXT,
      question_ref TEXT NOT NULL,
      subject_label TEXT NOT NULL DEFAULT 'Physics',
      chapter_label TEXT NOT NULL DEFAULT '',
      topic_label TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'CONCEPTUAL',
      reason TEXT NOT NULL DEFAULT '',
      personal_notes TEXT NOT NULL DEFAULT '',
      is_resolved INTEGER NOT NULL DEFAULT 0,
      reattempt_count INTEGER NOT NULL DEFAULT 0,
      last_reattempted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_user_date ON exam_events(user_id, event_date);
    CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_id, status, remind_at);
    CREATE INDEX IF NOT EXISTS idx_rev_user_due ON revision_schedule(user_id, due_date, completed_at);
    CREATE INDEX IF NOT EXISTS idx_planner_user_date ON study_plan_recommendations(user_id, plan_date, status);
    CREATE TABLE IF NOT EXISTS payment_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'RAZORPAY',
      order_id TEXT NOT NULL UNIQUE,
      amount_paise INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'CREATED',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      event_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'RAZORPAY',
      event_type TEXT NOT NULL,
      order_id TEXT,
      payment_id TEXT,
      payload_hash TEXT NOT NULL,
      processed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS security_audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      device_id TEXT,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_action TEXT NOT NULL,
      target_payment_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      bank_ref_confirmed INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_mistakes_user ON mistake_notebook(user_id, is_resolved, category);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON payment_orders(user_id, order_id);
    CREATE INDEX IF NOT EXISTS idx_audit_user ON security_audit_logs(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_mistakes_user ON mistake_notebook(user_id, is_resolved, category);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON payment_orders(user_id, order_id);
    CREATE INDEX IF NOT EXISTS idx_audit_user ON security_audit_logs(user_id, created_at);
  `);

  // Safe idempotent column migrations for existing databases
  const safeAlter = (sql: string) => {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  };
  safeAlter(`ALTER TABLE profiles ADD COLUMN longest_streak INTEGER NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN profile_theme TEXT NOT NULL DEFAULT 'VIOLET'`);
  safeAlter(`ALTER TABLE achievements ADD COLUMN rarity TEXT NOT NULL DEFAULT 'COMMON'`);
  safeAlter(`ALTER TABLE achievements ADD COLUMN unlock_condition TEXT NOT NULL DEFAULT ''`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN utr_number TEXT`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN payer_upi TEXT`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN admin_note TEXT`);
  safeAlter(`ALTER TABLE tasks ADD COLUMN jee_topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN target_exam_date TEXT`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN target_college TEXT NOT NULL DEFAULT ''`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN target_pyq_count INTEGER NOT NULL DEFAULT 1000`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN target_mock_count INTEGER NOT NULL DEFAULT 25`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN physics_marks REAL NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN chemistry_marks REAL NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN math_marks REAL NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN total_score REAL NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN max_score REAL NOT NULL DEFAULT 300`);
  safeAlter(`ALTER TABLE study_sessions ADD COLUMN session_notes TEXT NOT NULL DEFAULT ''`);
  safeAlter(`ALTER TABLE study_sessions ADD COLUMN questions_solved INTEGER NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE study_sessions ADD COLUMN session_outcome TEXT NOT NULL DEFAULT 'PRODUCTIVE'`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN activated_at TEXT`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN refunded_at TEXT`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN failure_reason TEXT NOT NULL DEFAULT ''`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN expires_at TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN youpi_payment_id TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN checkout_url TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN upi_uri TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN submitted_utr TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN reconciliation_status TEXT NOT NULL DEFAULT 'CREATED'`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN physics_marks REAL NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN chemistry_marks REAL NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN math_marks REAL NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN total_score REAL NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE test_reviews ADD COLUMN max_score REAL NOT NULL DEFAULT 300`);
  safeAlter(`ALTER TABLE study_sessions ADD COLUMN session_notes TEXT NOT NULL DEFAULT ''`);
  safeAlter(`ALTER TABLE study_sessions ADD COLUMN questions_solved INTEGER NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE study_sessions ADD COLUMN session_outcome TEXT NOT NULL DEFAULT 'PRODUCTIVE'`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN activated_at TEXT`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN refunded_at TEXT`);
  safeAlter(`ALTER TABLE purchase_entitlements ADD COLUMN failure_reason TEXT NOT NULL DEFAULT ''`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN expires_at TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN youpi_payment_id TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN checkout_url TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN upi_uri TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN submitted_utr TEXT`);
  safeAlter(`ALTER TABLE payment_orders ADD COLUMN reconciliation_status TEXT NOT NULL DEFAULT 'CREATED'`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS journey_milestone_dates (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      milestone_key TEXT NOT NULL,
      completed_at TEXT NOT NULL,
      PRIMARY KEY (user_id, milestone_key)
    );

    CREATE TABLE IF NOT EXISTS email_verifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS advertisements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      cta_text TEXT NOT NULL DEFAULT 'Learn More',
      destination_url TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      placement TEXT NOT NULL DEFAULT 'DASHBOARD_CARD',
      is_active INTEGER NOT NULL DEFAULT 1,
      start_date TEXT,
      end_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_diagnostics (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      education_json TEXT NOT NULL DEFAULT '{}',
      background_json TEXT NOT NULL DEFAULT '{}',
      targets_json TEXT NOT NULL DEFAULT '{}',
      mock_json TEXT NOT NULL DEFAULT '{}',
      subject_assessment_json TEXT NOT NULL DEFAULT '{}',
      habits_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chapter_self_assessments (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'NOT_STARTED',
      confidence INTEGER NOT NULL DEFAULT 3,
      approx_pyq_accuracy INTEGER,
      questions_practised INTEGER,
      last_revision_date TEXT,
      struggle_type TEXT NOT NULL DEFAULT 'NONE',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, chapter_id)
    );

    CREATE TABLE IF NOT EXISTS recommendation_actions (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rec_key TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, rec_key)
    );

    CREATE TABLE IF NOT EXISTS study_plans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      duration_months REAL NOT NULL,
      total_days INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      exam_date TEXT NOT NULL,
      daily_hours REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      coverage_summary_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_plan_days (
      id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day_number INTEGER NOT NULL,
      plan_date TEXT NOT NULL,
      is_buffer_day INTEGER NOT NULL DEFAULT 0,
      is_mock_day INTEGER NOT NULL DEFAULT 0,
      checkin_status TEXT,
      checkin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(user_id, plan_date)
    );

    CREATE TABLE IF NOT EXISTS study_plan_tasks (
      id TEXT PRIMARY KEY,
      plan_day_id TEXT NOT NULL REFERENCES study_plan_days(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_code TEXT NOT NULL,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
      task_type TEXT NOT NULL,
      title TEXT NOT NULL,
      estimated_minutes INTEGER NOT NULL,
      actual_minutes INTEGER NOT NULL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'MEDIUM',
      difficulty TEXT NOT NULL DEFAULT 'MEDIUM',
      status TEXT NOT NULL DEFAULT 'PENDING',
      confidence_rating INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_plan_days_user_date ON study_plan_days(user_id, plan_date);
    CREATE INDEX IF NOT EXISTS idx_plan_tasks_day ON study_plan_tasks(plan_day_id, sort_order);
  `);

  // Security, 9-step onboarding, and profile migrations
  safeAlter(`ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE users ADD COLUMN totp_secret TEXT`);
  safeAlter(`ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'STUDENT'`);
  safeAlter(`ALTER TABLE users ADD COLUMN failed_login_attempts INTEGER NOT NULL DEFAULT 0`);
  safeAlter(`ALTER TABLE users ADD COLUMN locked_until TEXT`);

  safeAlter(`ALTER TABLE profiles ADD COLUMN education_stage TEXT NOT NULL DEFAULT 'CLASS_12'`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN desired_rank INTEGER`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN current_mock_score INTEGER`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN coaching_mode TEXT NOT NULL DEFAULT 'SELF_STUDY'`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN physics_confidence INTEGER NOT NULL DEFAULT 3`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN chemistry_confidence INTEGER NOT NULL DEFAULT 3`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN math_confidence INTEGER NOT NULL DEFAULT 3`);
  safeAlter(`ALTER TABLE profiles ADD COLUMN onboarding_step INTEGER NOT NULL DEFAULT 1`);
  safeAlter(`ALTER TABLE chapters ADD COLUMN class_level TEXT NOT NULL DEFAULT 'Class 11'`);
  safeAlter(`ALTER TABLE chapters ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'MEDIUM'`);
  safeAlter(`ALTER TABLE topics ADD COLUMN learning_objective TEXT NOT NULL DEFAULT ''`);
}
