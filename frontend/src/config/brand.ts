export interface BrandConfig {
  appName: string;
  shortName: string;
  tagline: string;
  supportEmail: string;
}

export const BRAND: BrandConfig = {
  appName: import.meta.env.VITE_APP_NAME || 'JEEMETRY',
  shortName: import.meta.env.VITE_APP_NAME || 'JEEMETRY',
  tagline: 'Your JEE preparation. Finally, under control.',
  supportEmail: 'support@jeemetry.in',
};
