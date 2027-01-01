import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..', '..', '..');

dotenv.config({ path: resolve(rootDir, '.env') });

interface BrandConfig {
  internalName: string;
  shortName: string;
  tagline: string;
  supportEmail: string;
  websiteUrl: string;
  currency: string;
  priceInr: number;
  upiId: string;
  maxDevicesPerAccount: number;
  androidApplicationId: string;
}

const brandJson = JSON.parse(
  readFileSync(resolve(rootDir, 'config', 'brand.json'), 'utf8'),
) as BrandConfig;

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-change-in-production-secret-key-2026',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ?? 'dev-only-change-in-production-refresh-key-2026',
  adminSecretKey: process.env.ADMIN_SECRET_KEY ?? 'jeetracker-admin-2026',
  adminUsername: process.env.ADMIN_USERNAME ?? 'jeemetry_admin',
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH ?? '',
  databasePath: resolve(rootDir, 'backend', process.env.DATABASE_PATH ?? 'data/jeetracker.db'),
  googleClientId:
    process.env.GOOGLE_CLIENT_ID ||
    '243527800314-0k31la6mcuqjsiuuq3fc0ra1rctph5nc.apps.googleusercontent.com',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
  youpiPgUrl: process.env.YOUPI_PG_URL ?? '',
  youpiMerchantId: process.env.YOUPI_PG_MERCHANT_ID ?? '',
  youpiApiKey: process.env.YOUPI_PG_API_KEY ?? '',
  youpiWebhookSecret: process.env.YOUPI_PG_WEBHOOK_SECRET ?? '',
  brand: {
    ...brandJson,
    internalName: process.env.APP_NAME || brandJson.internalName,
    priceInr: Number(process.env.LICENSE_PRICE_INR ?? brandJson.priceInr),
    upiId: process.env.UPI_ID || brandJson.upiId || '9644570828@fam',
    maxDevicesPerAccount: Number(
      process.env.MAX_DEVICES_PER_ACCOUNT ?? brandJson.maxDevicesPerAccount,
    ),
  },
};
