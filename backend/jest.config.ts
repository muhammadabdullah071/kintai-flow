import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.[tj]sx?$': ['ts-jest', { tsconfig: { allowJs: true } }],
  },
  transformIgnorePatterns: [
    'node_modules/(?!(fontkit|pdfkit|linebreak|unicode-properties|unicode-trie|dfa|restructure|pako|brotli)/)',
  ],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/main.ts',
    '!src/infra/persistence/typeorm/migrations/**',
    '!src/infra/persistence/typeorm/data-source.ts',
    '!src/infra/persistence/typeorm/run-migrations.ts',
  ],
  coverageDirectory: 'coverage',
  clearMocks: true,
};

export default config;
