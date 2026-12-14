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
  appName: import.meta.env.VITE_APP_NAME || 'JEEmetry',
  shortName: import.meta.env.VITE_APP_NAME || 'JEEmetry',
  tagline: 'Precision preparation for JEE Main & Advanced',
  supportEmail: 'support@jeemetry.example.com',
  currency: 'INR',
  priceInr: 499,
  maxDevicesPerAccount: 1,
};
