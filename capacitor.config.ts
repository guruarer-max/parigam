import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.parigam.app',
  appName: 'Parigam',
  webDir: 'dist',
  server: {
    url: 'https://parigam-app-501549692036.asia-south2.run.app',
    cleartext: false
  },
  ios: {
    preferredScheme: 'https'
  },
  android: {
    preferredScheme: 'https'
  }
};

export default config;
