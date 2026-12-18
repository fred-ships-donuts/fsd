import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastMessageText, tailOf, asksAuthor } from './fsd-stop-rules.mjs';
import { load } from './fsd-redirects.mjs';

const rules = load();
const asks = (t) => asksAuthor(tailOf(t), rules);

// The Portuguese messages below are real agent output (quoted evidence) and the inputs of the Portuguese patterns of redirects.json.
test('the four real messages of 2026-11-15 are blocked', () => {
  for (const m of [
    'O #115 continua parado na sua decisão: preciso saber se segue.',
    'Continuo parado esperando você liberar o push.',
    'Como quer seguir?',
    'Preciso de uma regra de permissão no Bash',
  ]) {
    assert.equal(asks(m), true, m);
  }
});

test('a normal report is not blocked', () => {
  assert.equal(asks('PR #135 aberto, aguardando review.'), false);
  assert.equal(asks('Feito. Build ok, 55 testes passam.\n\nPróximo: #134.'), false);
  assert.equal(asks(''), false);
});

test('a phrase in the middle of a long report does not block; only the end counts', () => {
  const long = [
    'Estou esperando você? não, isso foi só um exemplo.',
    'a',
    'b',
    'c',
    'd',
    'Tudo entregue. PR aberto.',
  ].join('\n');
  assert.equal(asks(long), false);
});

test('a last line with "?" blocks, with markdown around it too', () => {
  assert.equal(asks('Rodei tudo.\nQuer que eu abra o PR?'), true);
  assert.equal(asks('Rodei tudo.\n**Quer que eu abra o PR?**'), true);
  assert.equal(asks('Rodei tudo?\nPronto.'), false);
});

test('tailOf: 3 lines, at most 400 characters, without fences or marks', () => {
  assert.equal(tailOf('1\n2\n3\n4\n5'), '3\n4\n5');
  assert.ok(tailOf('x'.repeat(1000)).length <= 400);
  assert.equal(tailOf('```js\ncode\n```\n**ok**'), 'code\nok');
  assert.equal(tailOf(null), '');
});

test('English patterns, and a bare "aguardando" does not block', () => {
  assert.equal(asks('I am waiting for you to decide.'), true);
  assert.equal(asks('Could you run this for me.'), true);
  assert.equal(asks('Aguardando review dos colegas.'), false);
});

test('lastMessageText: last_assistant_message comes first', () => {
  assert.equal(
    lastMessageText({ last_assistant_message: 'hi', transcript_path: '/x' }, () => {
      throw new Error('should not read');
    }),
    'hi',
  );
});

test('lastMessageText: last assistant entry with text in the transcript, ignoring tool_use', () => {
  const j = (o) => JSON.stringify(o);
  const jsonl = [
    j({ type: 'assistant', message: { content: [{ type: 'text', text: 'older' }] } }),
    j({
      type: 'assistant',
      message: {
        content: [
          { type: 'text', text: 'How do you want to go on?' },
          { type: 'tool_use', name: 'Bash' },
        ],
      },
    }),
    j({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } }),
    j({ type: 'user', message: { content: 'x' } }),
    'broken line',
  ].join('\n');
  assert.equal(
    lastMessageText({ transcript_path: '/t' }, () => jsonl),
    'How do you want to go on?',
  );
});

test('lastMessageText: no source or unreadable file → empty, without throwing', () => {
  assert.equal(lastMessageText({}), '');
  assert.equal(lastMessageText({ transcript_path: '/does/not/exist' }), '');
  assert.equal(lastMessageText(null), '');
});
