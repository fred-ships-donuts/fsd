import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, deliver } from './fsd-alert.mjs';

const ch = (name, result, calls) => ({
  name,
  send: () => {
    calls.push(name);
    if (result === 'throw') {
      throw new Error('x');
    }
    return result;
  },
});
const setup = (toast, notify, file = true, github = true) => {
  const calls = [];
  const channels = {
    desktop: [ch('toast', toast, calls), ch('notify-send', notify, calls)],
    file: () => {
      calls.push('file');
      return file;
    },
    github: () => {
      calls.push('github');
      return github;
    },
  };
  return { calls, run: () => deliver({ agent: 'bob', state: 'permission', text: 't', channels }) };
};

test('toast delivers: notify-send does not run, the file is written, no GitHub', () => {
  const s = setup(true, true);
  assert.deepEqual(s.run(), ['toast', 'file']);
  assert.deepEqual(s.calls, ['toast', 'file']);
});
test('toast fails and notify-send delivers: notify-send wins; file yes, GitHub no', () => {
  const s = setup(false, true);
  assert.deepEqual(s.run(), ['notify-send', 'file']);
  assert.deepEqual(s.calls, ['toast', 'notify-send', 'file']);
});
test('no desktop delivers: file and GitHub', () => {
  const s = setup(false, false);
  assert.deepEqual(s.run(), ['file', 'github']);
});
test('a channel that throws does not stop the others', () => {
  const s = setup('throw', 'throw');
  assert.deepEqual(s.run(), ['file', 'github']);
  const t = setup(true, true, 'throw', true);
  assert.deepEqual(t.run(), ['toast']);
});
test('no channels: empty list, no throw', () => {
  assert.deepEqual(deliver({ agent: 'a', state: 's', text: 't', channels: {} }), []);
  assert.deepEqual(deliver({ agent: 'a', state: 's', text: 't' }), []);
});

test('sanitize: strips control characters and line breaks, joins spaces, cuts at the limit', () => {
  assert.equal(sanitize('a\nb\u0007\tc   d'), 'a b c d');
  assert.equal(sanitize('x'.repeat(50), 10), 'x'.repeat(10));
  assert.equal(sanitize(undefined), '');
});

test('deliver puts only sanitized text in the channels', () => {
  let got;
  deliver({
    agent: 'b\nob',
    state: 's',
    text: 'a\r\nb',
    channels: {
      file: (m) => {
        got = m;
        return true;
      },
    },
  });
  assert.deepEqual(got, { agent: 'b ob', state: 's', text: 'a b' });
});
