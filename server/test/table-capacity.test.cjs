const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const CHAT = '-100123';
const DAY = 86400000;
const clone = (value) => JSON.parse(JSON.stringify(value));
const request = (seats) => ({
  name: 'Проверка мест', phone: '+7 900 000-00-00', seats, kids: [],
  hot: { veal: seats.length, zander: 0 }, event: 'Проверка рассадки',
});

// Every external integration is isolated: no live store, Telegram, or SMTP.
function setup(initial = { holds: {} }) {
  let state = clone(initial);
  let loads = 0;
  let saves = 0;
  const calls = [];
  const module = { exports: {} };
  vm.runInNewContext(readFileSync(require.resolve('../lead-handler.js'), 'utf8'), {
    module, exports: module.exports, Buffer, Date, Intl,
    process: { env: { TELEGRAM_CHAT_ID: CHAT } },
    console: { error() {} },
    require: (name) => {
      if (name === 'tls') return { connect() { throw new Error('SMTP must stay mocked'); } };
      if (name === './telegram') return {
        tgCall: async (method, payload) => {
          calls.push({ method, payload: clone(payload) });
          if (method === 'getChatMember') return { ok: true, result: { status: 'administrator' } };
          if (method === 'sendMessage') return { ok: true, result: { message_id: 48, chat: { id: CHAT } } };
          return { ok: true, result: true };
        },
      };
      return require(name);
    },
  });
  return {
    ...module.exports, calls,
    ctx: { store: {
      load: async () => { loads++; return clone(state); },
      save: async (value) => { saves++; state = clone(value); },
    } },
    get state() { return state; },
    get loads() { return loads; },
    get saves() { return saves; },
  };
}

function callback(id, action) {
  return { callback_query: {
    id: 'test-query', data: `${action}:${id}`,
    from: { id: 1, first_name: 'Администратор' },
    message: { message_id: 48, chat: { id: CHAT }, text: 'Тестовая заявка' },
  } };
}

test('all 136 seats retain their exact table and chair numbers during validation', () => {
  const app = setup();
  for (let table = 1; table <= 17; table++) {
    const price = table === 16 ? 17000 : 15000;
    const seats = Array.from({ length: 8 }, (_, i) => ({ table, seat: i + 1, price }));
    const result = app.validate(request(seats));
    assert.equal(result.error, undefined);
    assert.deepEqual(clone(result.lead.seats), seats);
    assert.equal(result.lead.total, price * 8);
  }
  const legacyStringNumbers = app.validate(request([{ table: '15', seat: '8', price: 15000 }]));
  assert.deepEqual(clone(legacyStringNumbers.lead.seats), [{ table: 15, seat: 8, price: 15000 }]);
});

for (const table of [16, 17]) {
  test(`table ${table}: submit, confirm and release keep table 15 and the other new table untouched`, async () => {
    const now = Date.now();
    const otherTable = table === 16 ? 17 : 16;
    const old = {
      old15: { id: 'old15', status: 'booked', seats: Array.from({ length: 8 }, (_, i) => `15-${i + 1}`), createdAt: now - DAY, updatedAt: now },
      other: { id: 'other', status: 'booked', seats: [`${otherTable}-8`], createdAt: now - DAY, updatedAt: now },
    };
    const app = setup({ holds: old });
    const price = table === 16 ? 17000 : 15000;
    const seats = Array.from({ length: 8 }, (_, i) => ({ table, seat: i + 1, price }));
    const result = await app.handleLead(request(seats), { ip: `table-${table}` }, app.ctx);
    assert.equal(result.status, 200);
    const id = Object.keys(app.state.holds).find((key) => !Object.hasOwn(old, key));
    assert.match(id, /^[0-9a-f]{10}$/);
    assert.deepEqual(app.state.holds[id].seats, seats.map((s) => `${s.table}-${s.seat}`));
    assert.equal(app.state.holds[id].status, 'hold');
    const message = app.calls.find((call) => call.method === 'sendMessage').payload;
    assert.match(message.text, new RegExp(`стол ${table}: 1, 2, 3, 4, 5, 6, 7, 8`));
    assert.equal(message.reply_markup.inline_keyboard[0][0].callback_data, `ok:${id}`);
    assert.equal((await app.handleStatus(app.ctx)).body.seats[`${table}-8`], 'held');
    assert.deepEqual(app.state.holds.old15, old.old15);
    assert.deepEqual(app.state.holds.other, old.other);

    assert.equal((await app.handleCallback(callback(id, 'ok'), app.ctx)).status, 200);
    assert.equal(app.state.holds[id].status, 'booked');
    assert.equal((await app.handleStatus(app.ctx)).body.seats[`${table}-8`], 'booked');
    const confirmed = app.calls.filter((call) => call.method === 'editMessageText').at(-1).payload;
    assert.equal(confirmed.reply_markup.inline_keyboard[0][0].callback_data, `un:${id}`);
    assert.deepEqual(app.state.holds.old15, old.old15);
    assert.deepEqual(app.state.holds.other, old.other);

    assert.equal((await app.handleCallback(callback(id, 'un'), app.ctx)).status, 200);
    assert.equal(app.state.holds[id].status, 'released');
    const remaining = (await app.handleStatus(app.ctx)).body.seats;
    assert.equal(Object.keys(remaining).filter((key) => key.startsWith(`${table}-`)).length, 0);
    assert.equal(Object.keys(remaining).length, 9);
    assert.deepEqual(app.state.holds.old15, old.old15);
    assert.deepEqual(app.state.holds.other, old.other);
    assert.deepEqual(app.calls.filter((call) => call.method === 'editMessageText').at(-1).payload.reply_markup.inline_keyboard, []);
  });
}

test('invalid place numbers return 400 before storage and Telegram, rather than clamping onto valid bookings', async () => {
  const invalid = [
    { table: 18, seat: 1 }, { table: 999, seat: 1 }, { table: 0, seat: 1 },
    { table: -1, seat: 1 }, { table: 16.4, seat: 1 }, { table: 'not-a-table', seat: 1 },
    { table: true, seat: 1 }, { table: {}, seat: 1 }, { table: 16, seat: 0 },
    { table: 16, seat: 9 }, { table: 17, seat: 8.6 }, { table: 17, seat: null },
    null,
  ];
  const app = setup();
  for (const [i, place] of invalid.entries()) {
    const result = await app.handleLead(request([place]), { ip: `invalid-${i}` }, app.ctx);
    assert.equal(result.status, 400, JSON.stringify(place));
    assert.equal(result.body.ok, false);
    assert.match(result.body.error, /номер стола или места/);
  }
  assert.equal(app.loads, 0);
  assert.equal(app.saves, 0);
  assert.deepEqual(app.calls, []);
});

test('conflicts on the new tables reject the whole request and preserve existing bookings', async () => {
  const initial = { holds: {
    taken: { status: 'booked', seats: ['17-8'] },
    old: { status: 'booked', seats: ['15-1'] },
  } };
  const app = setup(initial);
  const result = await app.handleLead(request([{ table: 16, seat: 1, price: 17000 }, { table: 17, seat: 8, price: 15000 }]), { ip: 'conflict' }, app.ctx);
  assert.equal(result.status, 409);
  assert.equal(result.body.seats['17-8'], 'booked');
  assert.deepEqual(app.state, initial);
  assert.equal(app.saves, 0);
  assert.deepEqual(app.calls, []);
});
