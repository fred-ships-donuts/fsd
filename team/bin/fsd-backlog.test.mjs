import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBoardList, kevinQueue, isStanding, RESERVED } from './fsd-backlog.mjs';

test('parseBoardList: items with title, PR marked, empty column or no output', () => {
  const out = 'Backlog (Kevin) (3): #124 Slice the alerts ; #147 Alerts (standing issue, never closes) ; PR#9 a PR';
  assert.deepEqual(parseBoardList(out), [
    { number: 124, title: 'Slice the alerts', pr: false },
    { number: 147, title: 'Alerts (standing issue, never closes)', pr: false },
    { number: 9, title: 'a PR', pr: true },
  ]);
  assert.deepEqual(parseBoardList('Backlog (Kevin) (0): '), []);
  assert.deepEqual(parseBoardList(''), []);
  assert.deepEqual(parseBoardList(undefined), []);
});

test('isStanding: only by the title "standing issue"', () => {
  assert.equal(isStanding('Alerts for the author (standing issue, never closes)'), true);
  assert.equal(isStanding('Slice the alerts'), false);
});

test('the order: decision, Backlog, unblocked, ready PRs', () => {
  const backlog = [
    { number: 124, title: 'a', pr: false },
    { number: 38, title: 'b', pr: false },
    { number: 147, title: 'x (standing issue)', pr: false },
  ];
  const q = kevinQueue({
    decisions: [121, 41],
    backlog,
    blocked: [38],
    unblocked: ['unblocked: #5 (#4 closed)'],
    ready: [150],
  });
  assert.deepEqual(q, [
    'decision: #121 #41 (fsd-issue decide)',
    'Backlog: #124 (blocked, not work: #38) (standing: #147)',
    'unblocked: #5 (#4 closed)',
    'ready and idle: #150',
  ]);
});

test('standing and blocked are not offered as work; a PR in the column does not count', () => {
  const q = kevinQueue({
    backlog: [
      { number: 147, title: 'x (standing issue)', pr: false },
      { number: 38, title: 'b', pr: false },
      { number: 7, title: 'pr', pr: true },
    ],
    blocked: [38],
  });
  assert.deepEqual(q, ['Backlog: nothing to work on (blocked, not work: #38) (standing: #147)']);
});

test('only standing in Backlog: no line; more than 3 decisions become "+n"', () => {
  assert.deepEqual(kevinQueue({ backlog: [{ number: 147, title: '(standing issue)', pr: false }] }), []);
  assert.deepEqual(kevinQueue({ decisions: [1, 2, 3, 4, 5] }), ['decision: #1 #2 #3 +2 (fsd-issue decide)']);
});

test('#39 and #40 (reserved by the author) show neither as decision nor as Backlog work; only as reserved', () => {
  assert.deepEqual(RESERVED, [39, 40]);
  const backlog = [
    { number: 39, title: 'a', pr: false },
    { number: 40, title: 'b', pr: false },
    { number: 124, title: 'c', pr: false },
  ];
  assert.deepEqual(kevinQueue({ decisions: [39, 121, 40], backlog }), [
    'decision: #121 (fsd-issue decide)',
    'Backlog: #124',
    '(reserved: #39 #40)',
  ]);
  assert.deepEqual(kevinQueue({ decisions: [40], backlog: [{ number: 39, title: 'a', pr: false }] }), [
    '(reserved: #39 #40)',
  ]);
});
