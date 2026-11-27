import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.browser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
  },
  {
    // Only src/services talks to the API: the UI layers use the services.
    files: ['src/components/**', 'src/pages/**', 'src/hooks/**', 'src/App.jsx', 'src/main.jsx'],
    // Tests may mock apiClient to check what the services send.
    ignores: ['**/*.test.{js,jsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{ name: 'axios', message: 'Use a service from src/services instead of axios.' }],
        patterns: [{
          group: ['**/apiClient', '**/apiClient.js'],
          message: 'Use a service from src/services instead of apiClient.',
        }],
      }],
    },
  },
  {
    // Vitest runs with `globals: true` (see vite.config.js).
    files: ['**/*.test.{js,jsx}', 'src/setupTests.js'],
    languageOptions: {
      globals: globals.vitest,
    },
  },
  {
    files: ['vite.config.js', 'eslint.config.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
]);
