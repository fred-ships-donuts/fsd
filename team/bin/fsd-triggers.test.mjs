import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  reviewersOf,
  isRole,
  orphanCards,
  stickyConflicts,
  condState,
  validCond,
  CONDITIONS,
  NO_CARD_ACCEPTANCE,
} from './fsd-triggers.mjs';
const pr = (o = {}) => ({
  number: 20,
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'develop',
  body: '',
  headRefOid: 'h1',
  mergeable: 'MERGEABLE',
  author: 'mel',
  col: 'review',
  ...o,
});
const orphans = (p, o = {}) =>
  orphanCards([].concat(p), {
    onBoard: new Set([5]),
    closes: (b) => (b.match(/\d+/g) || []).map(Number),
    roleOf: (x) => (isRole(x.author) ? x.author : null),
    columnOf: (x) => x.col,
    reviewed: () => ['bob'],
    ...o,
  });
test('nobody reviews their own PR; a person or an unknown author is reviewed by Mel and Bob', () => {
  for (const a of ['stuart', 'mel', 'bob', 'kevin']) {
    const r = reviewersOf(a);
    assert.equal(r.length, 2);
    assert.ok(!r.includes(a), a);
  }
  for (const a of [null, undefined, 'fred', '']) {
    assert.deepEqual(reviewersOf(a), ['mel', 'bob']);
  }
  assert.equal(isRole('mel'), true);
  for (const x of ['toString', 'x', null, undefined, '']) {
    assert.equal(isRole(x), false);
  }
  assert.equal(NO_CARD_ACCEPTANCE.length, 1);
});
test('orphanCards: an open PR to develop without a card on the board is work of its reviewers', () => {
  assert.deepEqual(orphans(pr()), [
    {
      n: 20,
      column: 'review',
      blocked: false,
      noCard: true,
      pr: 20,
      head: 'h1',
      author: 'mel',
      reviewers: ['bob', 'kevin'],
      reviewedBy: ['bob'],
    },
  ]);
  for (const o of [
    { state: 'MERGED' },
    { isDraft: true },
    { baseRefName: 'main' },
    { body: 'Closes 5' },
    { col: undefined },
    { col: 'done' },
  ]) {
    assert.deepEqual(orphans(pr(o)), [], JSON.stringify(o));
  }
  assert.equal(orphans(pr({ body: 'Closes 9' })).length, 1); // o issue não está no quadro
  const h = orphans(pr({ author: 'fred' }))[0];
  assert.equal(h.author, null);
  assert.deepEqual(h.reviewers, ['mel', 'bob']);
  assert.equal(h.blocked, false);
  assert.equal(orphans(pr({ author: 'fred', col: 'changes' }))[0].blocked, true);
  assert.equal(orphans(pr({ col: 'changes', mergeable: 'CONFLICTING' }))[0].conflict, true);
  assert.deepEqual(orphanCards(null, {}), []);
  assert.deepEqual(orphans(pr(), { reviewed: undefined })[0].reviewedBy, []);
});
test('stickyConflicts: UNKNOWN keeps the last known conflict of the same head only', () => {
  const p = (mergeable, headRefOid = 'h') => ({ number: 1, mergeable, headRefOid });
  const go = (x, mem) => {
    const next = stickyConflicts([x], mem);
    return [x.mergeable, next];
  };
  assert.deepEqual(go(p('CONFLICTING'), {}), ['CONFLICTING', { 1: 'h' }]);
  assert.deepEqual(go(p('UNKNOWN'), { 1: 'h' }), ['CONFLICTING', { 1: 'h' }]);
  assert.deepEqual(go(p('UNKNOWN', 'novo'), { 1: 'h' }), ['UNKNOWN', {}]);
  assert.deepEqual(go(p('MERGEABLE'), { 1: 'h' }), ['MERGEABLE', {}]);
  for (const bad of [null, 'x', undefined]) {
    assert.deepEqual(go(p('UNKNOWN'), bad), ['UNKNOWN', {}]);
  }
  assert.deepEqual(stickyConflicts(null, {}), {});
});
test('condState: each condition met, not yet, and no longer possible', () => {
  const c = (on, p, rv, head) =>
    condState(
      { cond: { pr: 9, on, ...(on === 'new-head' ? { head: head ?? 'a' } : {}) } },
      { state: 'OPEN', headRefOid: 'a', ...p },
      rv,
    );
  for (const on of CONDITIONS) {
    assert.equal(c(on, {}), null, on);
  }
  assert.deepEqual(c('merged', { state: 'MERGED' }), { done: true, text: '#9 mesclado' });
  assert.equal(c('merged', { state: 'CLOSED' }).done, false);
  assert.equal(c('closed', { state: 'CLOSED' }).text, '#9 fechado');
  assert.equal(c('closed', { state: 'MERGED' }).text, '#9 mesclado');
  assert.equal(c('approved', {}, { approvers: ['a', 'b'] }).done, true);
  assert.equal(c('approved', {}, { approvers: ['a', 'b'], changes: ['c'] }), null);
  assert.equal(c('approved', {}, { approvers: ['a'] }), null);
  assert.match(c('changes', {}, { changes: ['fsd-mel'] }).text, /fsd-mel: fsd-review read 9/);
  assert.equal(c('new-head', { headRefOid: 'bbbbbbbbb' }).text, '#9 commit novo bbbbbbb');
  for (const on of ['approved', 'changes', 'new-head']) {
    assert.match(
      c(on, { state: 'MERGED', headRefOid: 'z' }, { approvers: ['a', 'b'], changes: ['c'] }).text,
      /já está mesclado/,
    );
    assert.match(c(on, { state: 'CLOSED' }).text, /já está fechado/);
  }
  assert.equal(condState({ cond: { pr: 9, on: 'merged' } }, null), null);
  assert.equal(condState({}, { state: 'OPEN' }), null);
});
test('validCond refuses what is not a condition', () => {
  for (const bad of [
    null,
    'x',
    {},
    { pr: 1 },
    { pr: 0, on: 'merged' },
    { pr: 1.5, on: 'merged' },
    { pr: 1, on: 'x' },
    { pr: 1, on: 'new-head' },
  ]) {
    assert.equal(validCond(bad), false);
  }
  assert.equal(validCond({ pr: 1, on: 'new-head', head: 'a' }), true);
});
