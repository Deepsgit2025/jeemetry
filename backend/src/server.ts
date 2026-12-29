import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { getDb } from './db/client.js';
import { initSchema } from './db/schema.js';
import { seedDatabase } from './db/seed.js';
import { adminRouter } from './routes/admin.js';
import { adsRouter } from './routes/ads.js';
import { analyticsRouter } from './routes/analytics.js';
import { authRouter } from './routes/auth.js';
import { challengesRouter } from './routes/challenges.js';
import { focusRouter } from './routes/focus.js';
import { goalsRouter } from './routes/goals.js';
import { intelligenceRouter } from './routes/intelligence.js';
import { licensingRouter } from './routes/licensing.js';
import { plannerRouter } from './routes/planner.js';
import { questionsRouter } from './routes/questions.js';
import { rewardsRouter } from './routes/rewards.js';
import { syllabusRouter } from './routes/syllabus.js';
import { tasksRouter } from './routes/tasks.js';
import { workspaceRouter } from './routes/workspace.js';

initSchema();
seedDatabase();

const app = express();

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: true, credentials: true }));
app.use(
  express.json({
    limit: '4mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);

app.get('/api/health', (_req, res) => {
  const db = getDb();
  const counts = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM subjects) as subjects,
         (SELECT COUNT(*) FROM chapters) as chapters,
         (SELECT COUNT(*) FROM topics) as topics,
         (SELECT COUNT(*) FROM questions) as questions`,
    )
    .get();
  res.json({
    ok: true,
    appName: env.brand.internalName,
    version: '1.0.0',
    counts,
  });
});

app.get('/api/config', (_req, res) => {
  res.json({
    brand: env.brand,
    googleAuthEnabled: Boolean(env.googleClientId),
    googleClientId: env.googleClientId || null,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/syllabus', syllabusRouter);
app.use('/api/questions', questionsRouter);
app.use('/api/goals', goalsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/challenges', challengesRouter);
app.use('/api/focus', focusRouter);
app.use('/api/rewards', rewardsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/licensing', licensingRouter);
app.use('/api/admin', adminRouter);
app.use('/api/ads', adsRouter);
app.use('/api/workspace', workspaceRouter);
app.use('/api/intelligence', intelligenceRouter);
app.use('/api/planner', plannerRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[api-error]', err);
  res.status(500).json({ error: 'Internal server error' });
});

if (process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js')) {
  app.listen(env.port, '127.0.0.1', () => {
    console.log(`[${env.brand.internalName}] API listening on http://127.0.0.1:${env.port}`);
  });
}

export { app };
