import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/node_modules/**',
      '**/coverage/**',
      'design-showcase/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettierConfig,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Clean Architecture boundary: domain imports nothing external and no outer layers
  {
    files: ['backend/src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/application/**', '**/infra/**', '**/routes/**', '../application/*', '../infra/*', '../routes/*'],
              message: 'Clean Architecture violation: domain cannot import application, infra, or routes.',
            },
            {
              group: ['express', 'typeorm', 'pg', 'dotenv', 'pino', 'node-cron', 'pdfkit', 'iconv-lite'],
              message: 'Clean Architecture violation: domain must remain pure TypeScript with zero framework imports.',
            },
          ],
        },
      ],
    },
  },
  // Clean Architecture boundary: application imports only domain
  {
    files: ['backend/src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/infra/**', '**/routes/**', '../infra/*', '../routes/*'],
              message: 'Clean Architecture violation: application may depend only on domain.',
            },
            {
              group: ['express', 'typeorm', 'pg'],
              message: 'Clean Architecture violation: no Express or TypeORM types in application.',
            },
          ],
        },
      ],
    },
  },
  // Tenant isolation guard: forbid raw TypeORM Repository outside infra/persistence
  {
    files: ['backend/src/**/*.ts'],
    ignores: ['backend/src/infra/persistence/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'typeorm',
              importNames: ['Repository'],
              message: 'Direct use of TypeORM Repository is forbidden outside infra/persistence; use TenantScopedRepository.',
            },
          ],
        },
      ],
    },
  },
);
