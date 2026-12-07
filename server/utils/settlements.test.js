const { test } = require('node:test');
const assert = require('node:assert');
const { calculateSettlements } = require('./settlements');

test('PDF Example: Aman 900, Riya 300, Karan 0', () => {
  const members = ['Aman', 'Riya', 'Karan'];
  const expenses = [
    { paidBy: 'Aman', amount: 900 },
    { paidBy: 'Riya', amount: 300 }
  ];
  const r = calculateSettlements(members, expenses);
  assert.strictEqual(r.total, 1200);
  assert.strictEqual(r.share, 400);
  assert.strictEqual(r.payments.length, 2);
  assert.strictEqual(r.payments[0].fromName, 'Karan');
  assert.strictEqual(r.payments[0].toName, 'Aman');
  assert.strictEqual(r.payments[0].amount, 400);
  assert.strictEqual(r.payments[1].fromName, 'Riya');
  assert.strictEqual(r.payments[1].toName, 'Aman');
  assert.strictEqual(r.payments[1].amount, 100);
});

test('Four people: A 1000, B 600, C 0, D 0', () => {
  const members = ['A', 'B', 'C', 'D'];
  const expenses = [{ paidBy: 'A', amount: 1000 }, { paidBy: 'B', amount: 600 }];
  const r = calculateSettlements(members, expenses);
  assert.strictEqual(r.total, 1600);
  assert.strictEqual(r.share, 400);
  assert.strictEqual(r.payments.length, 3);
});

test('Already even: A 500, B 500', () => {
  const r = calculateSettlements(['A', 'B'], [{ paidBy: 'A', amount: 500 }, { paidBy: 'B', amount: 500 }]);
  assert.strictEqual(r.payments.length, 0);
});

test('No expenses', () => {
  const r = calculateSettlements(['A', 'B'], []);
  assert.strictEqual(r.total, 0);
  assert.strictEqual(r.payments.length, 0);
});