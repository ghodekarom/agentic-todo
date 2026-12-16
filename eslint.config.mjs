import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  // Layer boundary rules (docs/ARCHITECTURE.md section 3)
  {
    files: ['src/app/api/**/*.ts', 'src/app/api/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/repositories/*', '@/repositories', '@/db/*', '@/db'],
              message: 'API route handlers must call services, never repositories or db directly.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/components/**/*.ts', 'src/components/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/services/*',
                '@/services',
                '@/repositories/*',
                '@/repositories',
                '@/db/*',
                '@/db',
                '@/agent/*',
                '@/agent',
              ],
              message: 'UI components must call /api/* routes, never server layers.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/agent/**/*.ts', 'src/agent/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/repositories/*',
                '@/repositories',
                '@/db/*',
                '@/db',
                '@/app/*',
                '@/components/*',
              ],
              message: 'Agent layer may only import services, validation, and lib.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/services/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/agent/*', '@/agent', '@/app/*', '@/components/*', '@/db/*', '@/db'],
              message: 'Services may only import repositories, validation, and lib.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/repositories/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/services/*',
                '@/services',
                '@/agent/*',
                '@/agent',
                '@/app/*',
                '@/components/*',
              ],
              message: 'Repositories may only import db and lib.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/db/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/services/*',
                '@/repositories/*',
                '@/agent/*',
                '@/app/*',
                '@/components/*',
                '@/validation/*',
              ],
              message: 'db layer may only import lib/env.',
            },
          ],
        },
      ],
    },
  },
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'drizzle/**']),
]);

export default eslintConfig;
