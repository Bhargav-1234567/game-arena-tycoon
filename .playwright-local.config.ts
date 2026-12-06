import { defineConfig } from '@playwright/test';
import config from './playwright.config.ts';
export default defineConfig({
  ...config, webServer: undefined, reporter: 'list',
  use: {
    ...config.use, baseURL: 'http://127.0.0.1:3000',
    launchOptions: { ...config.use?.launchOptions, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' },
  },
});
