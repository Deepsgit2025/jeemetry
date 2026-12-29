import { Router } from 'express';
import { getDb } from '../db/client.js';

export const adsRouter = Router();

adsRouter.get('/active', (req, res) => {
  const db = getDb();
  const placement = typeof req.query.placement === 'string' ? req.query.placement : null;
  const today = new Date().toISOString().slice(0, 10);

  const rows = db
    .prepare(
      `SELECT id, title, description, cta_text, destination_url, image_url, placement, start_date, end_date
       FROM advertisements
       WHERE is_active = 1
         AND (start_date IS NULL OR start_date = '' OR start_date <= ?)
         AND (end_date IS NULL OR end_date = '' OR end_date >= ?)
       ORDER BY created_at DESC`,
    )
    .all(today, today) as Array<{
    id: string;
    title: string;
    description: string;
    cta_text: string;
    destination_url: string;
    image_url: string;
    placement: string;
    start_date: string | null;
    end_date: string | null;
  }>;

  const filtered = placement ? rows.filter((r) => r.placement === placement) : rows;
  res.json({ ads: filtered });
});
