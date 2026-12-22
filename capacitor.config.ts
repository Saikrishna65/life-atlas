import type { CapacitorConfig } from '@capacitor/cli';

const financeOnly = process.env.ATLAS_FINANCE_ONLY === "1";
const config: CapacitorConfig = {
  appId: financeOnly ? 'com.lifeatlas.finance' : 'com.lifeatlas.app',
  appName: financeOnly ? 'Atlas Finance' : 'Atlas',
  webDir: financeOnly ? 'finance-dist' : 'mobile-dist',
  loggingBehavior: 'none',
  appendUserAgent: 'AtlasApp/1.0',
  android: {
    webContentsDebuggingEnabled: false,
    allowMixedContent: false,
  },
  plugins: {
    CapacitorHttp: { enabled: true },
  },
  server: {
    androidScheme: 'https',
    errorPath: 'offline.html',
  },
};

export default config;
