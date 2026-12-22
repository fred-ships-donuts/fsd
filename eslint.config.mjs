// ESLint só para a documentação do código (CONTRIBUTING.md, "Code documentation"). Em JS todo símbolo exportado tem um
// JSDoc com descrição, @param de cada parâmetro com tipo, @returns e @throws quando lança, e o tsc confere os tipos. Em TS
// os tipos já estão na assinatura: só a função, a classe e o método exportados precisam de JSDoc, com descrição e @throws
// quando lança; @param e @returns são opcionais, e quando existem têm de estar certos. A regra é cobrada só no que uma tarefa mexe: team/setup/check-docs roda este config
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

// Em TS, tipos, interfaces e constantes que não são função ficam sem JSDoc obrigatório: a declaração já os descreve.
const exportedTs = { ...exported, contexts: [] };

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
      'jsdoc/require-jsdoc': ['error', exportedTs],
      'jsdoc/require-param': 'off',
      'jsdoc/require-returns': 'off',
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
