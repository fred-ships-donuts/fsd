// F3.1 (T3.1.1): decide(state) → actions. Table of cases: each combination of the state of sessions, board, inboxes, waits,
// priorities, PAUSE, budget and maxConcurrent gives the expected action.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, taskKey } from './fsd-dispatch.mjs';

const off = { state: 'off' },
  idle = (id) => ({ state: 'idle', id }),
  working = (task) => ({ state: 'working', id: 'w', ...(task ? { task } : {}) });
const team = (o = {}) => ({ kevin: off, mel: off, stuart: off, bob: off, ...o });
const msg = (id, to, urgent = false, from = 'kevin') => ({ id, from, to, text: `m${id}`, urgent });
const turns = (a) =>
  a
    .filter((x) => x.type === 'turn')
    .map(
      (x) =>
        `${x.to}:${x.how}${x.task ? `:${x.task.kind}#${x.task.n}` : ''}${x.ids.length ? `+${x.ids.join(',')}` : ''}`,
    );
const types = (a) => a.map((x) => x.type);

const CASES = [
  // [name, state, expected (function that checks the actions)]
  ['nothing on the board, nobody with a message → nothing', { sessions: team() }, (a) => assert.deepEqual(a, [])],
  [
    'card in Ready for Development, Stuart off → wakes Stuart with the task',
    { sessions: team(), cards: [{ n: 5, column: 'devReady' }] },
    (a) => assert.deepEqual(turns(a), ['stuart:wake:code-delivery#5']),
  ],
  [
    'Stuart idle with an id → resumes the same conversation',
    { sessions: team({ stuart: idle('s1') }), cards: [{ n: 5, column: 'devReady' }] },
    (a) => {
      assert.deepEqual(turns(a), ['stuart:resume:code-delivery#5']);
      assert.equal(a[0].id, 's1');
    },
  ],
  [
    'Stuart working → no new task for him',
    { sessions: team({ stuart: working() }), cards: [{ n: 5, column: 'devReady' }] },
    (a) => assert.deepEqual(a, []),
  ],
  [
    'task already in progress (same key) → no resend',
    {
      sessions: team({ stuart: { state: 'idle', id: 's', task: { key: taskKey({ n: 5 }, 'code-delivery') } } }),
      cards: [{ n: 5, column: 'devReady' }],
    },
    (a) => assert.deepEqual(a, []),
  ],
  [
    'fix first: Changes Requested before Ready for Development',
    {
      sessions: team(),
      cards: [
        { n: 3, column: 'devReady' },
        { n: 9, column: 'changes' },
      ],
    },
    (a) => assert.deepEqual(turns(a), ['stuart:wake:fix#9']),
  ],
  [
    'one card at a time: Stuart with a card in Developing does not take Ready for Development (goes on with the Developing one, validation R4)',
    {
      sessions: team({ stuart: idle('s') }),
      cards: [
        { n: 4, column: 'dev' },
        { n: 5, column: 'devReady' },
      ],
    },
    (a) => assert.deepEqual(turns(a), ['stuart:resume:code-delivery#4']),
  ],
  [
    'a blocked card gives no task',
    { sessions: team(), cards: [{ n: 5, column: 'devReady', blocked: true }] },
    (a) => assert.deepEqual(a, []),
  ],
  [
    'In Review → Mel and Bob; with maxConcurrent 1 only one turn (Mel, by the table order)',
    { sessions: team(), cards: [{ n: 7, column: 'review', head: 'h1' }] },
    (a) => assert.deepEqual(turns(a), ['mel:wake:review#7']),
  ],
  [
    'In Review with maxConcurrent 2 → Mel and Bob',
    { sessions: team(), maxConcurrent: 2, cards: [{ n: 7, column: 'review', head: 'h1' }] },
    (a) => assert.deepEqual(turns(a), ['mel:wake:review#7', 'bob:wake:qa#7']),
  ],
  [
    'Mel already reviewed this head → only Bob',
    { sessions: team(), cards: [{ n: 7, column: 'review', head: 'h1', reviewedBy: ['mel'] }] },
    (a) => assert.deepEqual(turns(a), ['bob:wake:qa#7']),
  ],
  [
    'maxConcurrent 1 with someone working → no new turn',
    { sessions: team({ bob: working() }), cards: [{ n: 5, column: 'devReady' }] },
    (a) => assert.deepEqual(turns(a), []),
  ],
  [
    'maxConcurrent 2 with one working → one new turn',
    {
      sessions: team({ bob: working() }),
      maxConcurrent: 2,
      cards: [
        { n: 5, column: 'devReady' },
        { n: 6, column: 'archReady' },
      ],
    },
    (a) => assert.deepEqual(turns(a), ['stuart:wake:code-delivery#5']),
  ],
  [
    'Ready for Architecture → Mel',
    { sessions: team(), cards: [{ n: 6, column: 'archReady' }] },
    (a) => assert.deepEqual(turns(a), ['mel:wake:architecture#6']),
  ],
  [
    'PAUSE → no turn, no merge; a message to whoever is working still goes to the inbox',
    {
      paused: true,
      sessions: team({ mel: working() }),
      cards: [
        { n: 5, column: 'devReady' },
        { n: 8, column: 'mergeReady', pr: 80 },
      ],
      messages: [msg(1, 'mel'), msg(2, 'stuart', true)],
    },
    (a) => {
      assert.deepEqual(types(a), ['inbox', 'hold']);
      assert.deepEqual(a[0].ids, [1]);
      assert.match(a[1].why, /PAUSE/);
    },
  ],
  [
    'budget blown → no turn, but the merge (0 tokens) goes out',
    {
      budgetOk: false,
      sessions: team(),
      cards: [
        { n: 5, column: 'devReady' },
        { n: 8, column: 'mergeReady', pr: 80 },
      ],
    },
    (a) => assert.deepEqual(a, [{ type: 'merge', n: 80 }]),
  ],
  [
    'Ready to Merge → merge by the supervisor, outside maxConcurrent',
    { sessions: team({ bob: working() }), cards: [{ n: 8, column: 'mergeReady', pr: 80 }] },
    (a) => assert.deepEqual(a, [{ type: 'merge', n: 80 }]),
  ],
  [
    'message to whoever is working → inbox (PostToolUse hook)',
    { sessions: team({ stuart: working() }), messages: [msg(1, 'stuart'), msg(2, 'stuart')] },
    (a) => assert.deepEqual(a, [{ type: 'inbox', to: 'stuart', ids: [1, 2] }]),
  ],
  [
    'message to an idle running role → new turn in the same conversation',
    { sessions: team({ mel: idle('m1') }), messages: [msg(1, 'mel')] },
    (a) => {
      assert.deepEqual(turns(a), ['mel:resume+1']);
      assert.equal(a[0].id, 'm1');
    },
  ],
  [
    'D11 byUrgency: a normal one to a role that is off waits; an urgent one relaunches',
    { sessions: team(), messages: [msg(1, 'mel'), msg(2, 'bob', true)] },
    (a) => {
      assert.deepEqual(turns(a), ['bob:wake+2']);
      assert.deepEqual(
        a.find((x) => x.type === 'hold'),
        { type: 'hold', to: 'mel', ids: [1], why: 'off: delivered on the next turn (SessionStart)' },
      );
    },
  ],
  [
    'D11 wait: not even an urgent one relaunches',
    { offline: 'wait', sessions: team(), messages: [msg(2, 'bob', true)] },
    (a) => assert.deepEqual(types(a), ['hold']),
  ],
  [
    'D11 wake: a normal one relaunches too',
    { offline: 'wake', sessions: team(), messages: [msg(1, 'mel')] },
    (a) => assert.deepEqual(turns(a), ['mel:wake+1']),
  ],
  [
    'task and message for the same role → a single turn, with both',
    { sessions: team({ stuart: idle('s') }), cards: [{ n: 5, column: 'devReady' }], messages: [msg(1, 'stuart')] },
    (a) => assert.deepEqual(turns(a), ['stuart:resume:code-delivery#5+1']),
  ],
  [
    'message to an idle role with maxConcurrent full → waits',
    { sessions: team({ bob: working(), mel: idle('m') }), messages: [msg(1, 'mel')] },
    (a) => assert.deepEqual(a, [{ type: 'hold', to: 'mel', ids: [1], why: 'maxConcurrent 1' }]),
  ],
  [
    'a task has priority over a loose message for the only slot',
    { sessions: team({ mel: idle('m') }), cards: [{ n: 5, column: 'devReady' }], messages: [msg(1, 'mel', true)] },
    (a) => {
      assert.deepEqual(turns(a), ['stuart:wake:code-delivery#5']);
      assert.equal(a.find((x) => x.type === 'hold').to, 'mel');
    },
  ],
  [
    'deadlock → judge once per ref',
    {
      sessions: team(),
      deadlocks: [
        { ref: '#7', key: 'DEADLOCK #7' },
        { ref: '#9', key: 'DEADLOCK #9' },
      ],
      judged: ['#9'],
    },
    (a) => assert.deepEqual(a, [{ type: 'judge', ref: '#7' }]),
  ],
  [
    'Backlog and Done give no task',
    { sessions: team(), cards: ['backlog', 'done'].map((column, i) => ({ n: i + 1, column })) },
    (a) => assert.deepEqual(a, []),
  ],
];

for (const [name, state, check] of CASES) {
  test(name, () => check(decide(state)));
}

test('decide is pure: same state, same actions; the state is not changed', () => {
  const st = {
    sessions: team({ mel: idle('m') }),
    cards: [{ n: 7, column: 'review', head: 'h' }],
    messages: [msg(1, 'mel')],
  };
  const copy = JSON.parse(JSON.stringify(st));
  assert.deepEqual(decide(st), decide(st));
  assert.deepEqual(st, copy);
});

test('validation R4: a card already in Developing or Architecting continues once its task is over, never twice for the same task', () => {
  const idle = { state: 'idle', id: 'a1b2c3d4' };
  const dev = { n: 12, column: 'dev' },
    arch = { n: 20, column: 'arch' };
  assert.deepEqual(turns(decide({ sessions: team({ stuart: idle }), cards: [dev] })), [
    'stuart:resume:code-delivery#12',
  ]);
  assert.deepEqual(
    turns(
      decide({ sessions: team({ stuart: { ...idle, task: { key: taskKey(dev, 'code-delivery') } } }), cards: [dev] }),
    ),
    [],
  );
  assert.deepEqual(turns(decide({ sessions: team({ mel: idle }), cards: [arch], maxConcurrent: 2 })), [
    'mel:resume:architecture#20',
  ]);
  // finishing comes before starting: the card in Developing goes before a new one in Ready for Development (which waits anyway)
  assert.deepEqual(turns(decide({ sessions: team({ stuart: idle }), cards: [{ n: 9, column: 'devReady' }, dev] })), [
    'stuart:resume:code-delivery#12',
  ]);
});

test('validation R4 (author decision): an unsized Backlog card gets one Kevin triage turn; a sized one stays put', () => {
  const idle = { state: 'idle', id: 'k1' };
  assert.deepEqual(
    turns(decide({ sessions: team({ kevin: idle }), cards: [{ n: 30, column: 'backlog', unsized: true }] })),
    ['kevin:resume:triage#30'],
  );
  assert.deepEqual(turns(decide({ sessions: team(), cards: [{ n: 30, column: 'backlog', unsized: true }] })), [
    'kevin:wake:triage#30',
  ]);
  assert.deepEqual(turns(decide({ sessions: team({ kevin: idle }), cards: [{ n: 31, column: 'backlog' }] })), []);
  assert.deepEqual(
    turns(
      decide({
        sessions: team({ kevin: { ...idle, task: { key: taskKey({ n: 30 }, 'triage') } } }),
        cards: [{ n: 30, column: 'backlog', unsized: true }],
      }),
    ),
    [],
  );
  // triage comes after the code work: with one slot, the Stuart's correction goes first
  assert.deepEqual(
    turns(
      decide({
        sessions: team({ kevin: idle, stuart: { state: 'idle', id: 's1' } }),
        cards: [
          { n: 30, column: 'backlog', unsized: true },
          { n: 5, column: 'changes' },
        ],
      }),
    ),
    ['stuart:resume:fix#5'],
  );
});

test('board order: in every column the card on top goes first, whatever its number; the order between columns stays', () => {
  const first = (column, extra = {}) =>
    decide({
      sessions: team(),
      cards: [
        { n: 311, column, ...extra },
        { n: 2, column, ...extra },
        { n: 100, column, ...extra },
      ],
    }).find((a) => a.task)?.task.n;
  for (const c of ['changes', 'review', 'dev', 'devReady', 'arch', 'archReady']) {
    assert.equal(first(c), 311, c);
  }
  assert.equal(first('backlog', { unsized: true }), 311);
  assert.deepEqual(
    decide({
      sessions: team(),
      cards: [
        { n: 311, column: 'mergeReady', pr: 9 },
        { n: 2, column: 'mergeReady', pr: 3 },
      ],
    }).map((a) => a.n),
    [9, 3],
  );
  assert.equal(
    decide({
      sessions: team(),
      cards: [
        { n: 311, column: 'devReady' },
        { n: 2, column: 'changes' },
      ],
    })[0].task.n,
    2,
  ); // fix first, even further down
});

test('pull: the Backlog feeds each Ready queue from the top of the board; S → devReady, M and L → archReady', () => {
  const b = (n, size, o = {}) => ({ n, column: 'backlog', size, ...o });
  const pulls = (s) =>
    decide({ sessions: team(), readyMin: 2, ...s })
      .filter((a) => a.type === 'pull')
      .map((a) => `${a.n}:${a.column}`);
  const cards = [b(311, 'M'), b(9, 'S'), b(50, 'S'), b(3, 'S'), b(2, 'L'), b(1, 'M')];
  assert.deepEqual(pulls({ cards }), ['311:archReady', '9:devReady', '50:devReady', '2:archReady']); // 2 per queue, top to bottom
  assert.deepEqual(pulls({ cards: [{ n: 7, column: 'devReady' }, ...cards] }), [
    '311:archReady',
    '9:devReady',
    '2:archReady',
  ]);
  assert.deepEqual(pulls({ cards: [{ n: 7, column: 'devReady', blocked: true }, b(9, 'S'), b(50, 'S')] }), [
    '9:devReady',
    '50:devReady',
  ]); // a blocked one does not count in the queue
  for (const o of [{ blocked: true }, { held: true }]) {
    assert.deepEqual(pulls({ cards: [b(9, 'S', o), b(50, 'S')] }), ['50:devReady']);
  }
  assert.deepEqual(pulls({ cards: [b(9)] }), []); // no size: goes to triage
  for (const o of [{ paused: true }, { budgetOk: false }, { readyMin: 0 }, { readyMin: undefined }]) {
    assert.deepEqual(pulls({ cards, ...o }), []);
  }
});

test('pull: with readyMax cards in Ready for Development the Backlog stops, whatever the size', () => {
  const b = (n, size) => ({ n, column: 'backlog', size });
  const dev = (n, o = {}) => ({ n, column: 'devReady', ...o });
  const pulls = (cards, o = {}) =>
    decide({ sessions: team(), readyMin: 9, readyMax: 4, cards, ...o })
      .filter((a) => a.type === 'pull')
      .map((a) => `${a.n}:${a.column}`);
  assert.deepEqual(pulls([dev(1), dev(2), dev(3), b(9, 'S'), b(50, 'S')]), ['9:devReady']); // 3 + 1 = 4, o seguinte espera
  assert.deepEqual(pulls([dev(1), dev(2), dev(3), dev(4), b(9, 'S'), b(311, 'M'), b(2, 'L')]), []); // cheia: nem M nem L avançam
  assert.deepEqual(pulls([dev(1), dev(2), dev(3), dev(4, { blocked: true }), b(9, 'S')]), []); // bloqueado ocupa a coluna
  assert.deepEqual(pulls([dev(1), b(311, 'M'), b(9, 'S')]), ['311:archReady', '9:devReady']); // com vaga, nada muda
  assert.deepEqual(pulls([dev(1), dev(2), dev(3), dev(4), b(9, 'S')], { readyMax: 0 }), ['9:devReady']); // 0 = sem teto
});

// #359 A1: before opening a Job the Expo checks whether it fits in what is left of the window (usage + estimate < stopPct).
test('a Job that does not fit is not opened', () => {
  const base = { sessions: team(), cards: [{ n: 5, column: 'devReady' }], stopPct: 95 };
  const at = (pct) => ({ five_hour: { utilization: pct }, seven_day: { utilization: 10 } });
  // 90% + 6 points = 96% ≥ 95%: does not open; stays in the queue, no turn and no failure.
  const no = decide({ ...base, usage: at(90), estimates: { 'code-delivery': 6 } });
  assert.deepEqual(turns(no), []);
  assert.deepEqual(
    no.filter((x) => x.type === 'skip'),
    [
      {
        type: 'skip',
        to: 'stuart',
        key: 'code-delivery:#5',
        kind: 'code-delivery',
        n: 5,
        why: 'does not fit',
        est: 6,
        pct: 90,
        window: 'five_hour',
      },
    ],
  );
  // 85% + 6 = 91%: fits.
  assert.deepEqual(turns(decide({ ...base, usage: at(85), estimates: { 'code-delivery': 6 } })), [
    'stuart:wake:code-delivery#5',
  ]);
  // The weekly one counts too.
  const week = { five_hour: { utilization: 10 }, seven_day: { utilization: 92 } };
  assert.deepEqual(turns(decide({ ...base, usage: week, estimates: { 'code-delivery': 6 } })), []);
  // Without the kind's estimate, the one for all Jobs ('*') applies.
  assert.deepEqual(turns(decide({ ...base, usage: at(90), estimates: { '*': 6 } })), []);
  // No usage reading or no estimate: opens as before.
  assert.deepEqual(turns(decide({ ...base, usage: null, estimates: { 'code-delivery': 6 } })), [
    'stuart:wake:code-delivery#5',
  ]);
  assert.deepEqual(turns(decide({ ...base, usage: at(90), estimates: {} })), ['stuart:wake:code-delivery#5']);
});
// #359: usage pause. Each open, idle conversation gets a wrap-up turn; off, stopped by the author or blown, no.
test('usage pause: one closing turn for each open conversation, then retire; no other turn', () => {
  const s = {
    paused: true,
    usagePause: true,
    budgetOk: false,
    sessions: team({ mel: idle('m1'), stuart: idle('s1'), kevin: { state: 'idle', id: 'k1', blown: true } }),
    stopped: ['stuart'],
    cards: [{ n: 5, column: 'devReady' }],
  };
  const a = decide(s);
  assert.deepEqual(
    a.filter((x) => x.type === 'endofday'),
    [{ type: 'endofday', to: 'mel', id: 'm1', why: 'usage' }],
  );
  assert.deepEqual(turns(a), []);
  // After the wrap-up was asked (eod), the idle conversation is retired, even without endOfDayAt.
  const b = decide({ ...s, sessions: team({ mel: { ...idle('m1'), eod: true } }) });
  assert.deepEqual(
    b.filter((x) => x.type === 'retire'),
    [{ type: 'retire', to: 'mel', id: 'm1' }],
  );
  // The author's PAUSE does not ask for a wrap-up.
  assert.deepEqual(
    decide({ ...s, usagePause: false }).filter((x) => x.type === 'endofday'),
    [],
  );
});
