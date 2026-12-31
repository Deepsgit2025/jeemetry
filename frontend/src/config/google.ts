// Public Google OAuth 2.0 Web Client ID (safe for frontend use; never put Client Secret here).
export const GOOGLE_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ||
  '243527800314-0k31la6mcuqjsiuuq3fc0ra1rctph5nc.apps.googleusercontent.com';
