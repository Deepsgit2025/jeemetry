export interface BrandConfig {
  appName: string;
  shortName: string;
  tagline: string;
  supportEmail: string;
  currency: string;
  priceInr: number;
  maxDevicesPerAccount: number;
}

export const BRAND: BrandConfig = {
  appName: import.meta.env.VITE_APP_NAME || 'JEE Tracker',
  shortName: import.meta.env.VITE_APP_NAME || 'JEE Tracker',
  tagline: 'Precision preparation for JEE Main & Advanced',
  supportEmail: 'support@jeetracker.example.com',
  currency: 'INR',
  priceInr: 99,
  maxDevicesPerAccount: 2,
};
