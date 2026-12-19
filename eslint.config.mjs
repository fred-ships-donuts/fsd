// ESLint só para a documentação do código (CONTRIBUTING.md, "Documentação do código"): todo símbolo exportado tem um
// JSDoc com descrição, @param de cada parâmetro, @returns e @throws quando lança. Em TS os tipos vêm do código; em JS
// vão no JSDoc e o tsc os confere. A regra é cobrada só no que uma tarefa mexe: team/setup/check-docs roda este config
// nos arquivos tocados e guarda só as faltas dos exportados com linha tocada (CI, npm run check:docs e o hook do Stuart).
// Rodar o ESLint direto num arquivo mostra todas as faltas dele, tocadas ou não.
// O TS é lido pelo @babel/eslint-parser: o typescript-eslint ainda não aceita o TypeScript 7, que não tem API em JS.
import babelParser from '@babel/eslint-parser';
import jsdoc from 'eslint-plugin-jsdoc';

// O que tem de ter documentação; um comentário de cast (/** @type {X} */ (y)) não é documentação e fica de fora.
const TARGETS = [
  'FunctionDeclaration',
  'ArrowFunctionExpression',
  'FunctionExpression',
  'ClassDeclaration',
  'MethodDefinition',
  'TSInterfaceDeclaration',
  'TSTypeAliasDeclaration',
  'TSEnumDeclaration',
  'ExportNamedDeclaration > VariableDeclaration',
];

const exported = {
  publicOnly: true,
  require: {
    FunctionDeclaration: true,
    ArrowFunctionExpression: true,
    FunctionExpression: true,
    ClassDeclaration: true,
    MethodDefinition: true,
  },
  contexts: [
    'TSInterfaceDeclaration',
    'TSTypeAliasDeclaration',
    'TSEnumDeclaration',
    'ExportNamedDeclaration > VariableDeclaration',
  ],
  checkConstructors: false,
};

const common = {
  'jsdoc/require-jsdoc': ['error', exported],
  'jsdoc/require-description': ['error', { contexts: TARGETS }],
  'jsdoc/require-param': ['error', { checkDestructured: false }],
  'jsdoc/require-param-name': 'error',
  'jsdoc/require-param-description': 'error',
  'jsdoc/check-param-names': ['error', { checkDestructured: false }],
  'jsdoc/require-returns': ['error', { checkGetters: false }],
  'jsdoc/require-returns-description': 'error',
  'jsdoc/require-throws': 'error',
  'jsdoc/check-tag-names': 'error',
  'jsdoc/check-alignment': 'error',
  'jsdoc/no-multi-asterisks': 'error',
  'jsdoc/empty-tags': 'error',
};

export default [
  { ignores: ['dist/**', 'node_modules/**', '**/*.d.ts'] },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'],
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          babelrc: false,
          configFile: false,
          presets: ['@babel/preset-typescript'],
          parserOpts: { plugins: ['typescript'] },
        },
      },
    },
    plugins: { jsdoc },
    settings: { jsdoc: { mode: 'typescript' } },
    rules: {
      ...common,
      'jsdoc/no-types': 'error',
      'jsdoc/require-returns-check': 'error',
    },
  },
  {
    // O .tsx precisa também da sintaxe JSX.
    files: ['**/*.tsx'],
    languageOptions: {
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          babelrc: false,
          configFile: false,
          presets: ['@babel/preset-typescript'],
          parserOpts: { plugins: ['typescript', 'jsx'] },
        },
      },
    },
  },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    plugins: { jsdoc },
    settings: { jsdoc: { mode: 'typescript' } },
    rules: {
      ...common,
      'jsdoc/require-param-type': 'error',
      'jsdoc/require-returns-type': 'error',
      'jsdoc/valid-types': 'error',
      'jsdoc/no-undefined-types': 'off',
    },
  },
];
