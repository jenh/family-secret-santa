import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSmsHref, generateRandomToken, generateSecretSantaDraw, normalizeEmail } from './draw.js';

test('normalizeEmail trims and lowercases', () => {
  assert.equal(normalizeEmail('  Alice@Example.COM '), 'alice@example.com');
});

test('generateRandomToken creates hex token of expected length', () => {
  const token = generateRandomToken(16);
  assert.equal(token.length, 32);
  assert.match(token, /^[0-9a-f]+$/);
});

test('buildSmsHref formats phone number and encoded message', () => {
  const href = buildSmsHref('+1 (555) 123-4567', 'Hi Alice!');
  assert.equal(href, 'sms:+15551234567?&body=Hi%20Alice!');
});

test('generateSecretSantaDraw produces valid derangement with exclusions', () => {
  const participants = [
    { id: 'p1', name: 'Alice', excludedIds: ['p2'] },
    { id: 'p2', name: 'Bob', excludedIds: ['p1'] },
    { id: 'p3', name: 'Carol', excludedIds: ['p4'] },
    { id: 'p4', name: 'Dave', excludedIds: ['p3'] },
    { id: 'p5', name: 'Eve', excludedIds: [], isParticipating: false },
  ];

  for (let run = 0; run < 20; run += 1) {
    const result = generateSecretSantaDraw(participants);
    assert.equal(result.ok, true);
    assert.equal(result.assignments.length, 4);

    const givers = new Set();
    const recipients = new Set();
    for (const pair of result.assignments) {
      assert.notEqual(pair.giverId, pair.recipientId);
      assert.notEqual(pair.giverId, 'p5');
      assert.notEqual(pair.recipientId, 'p5');
      const giverObj = participants.find((p) => p.id === pair.giverId);
      assert.equal(giverObj.excludedIds.includes(pair.recipientId), false);
      givers.add(pair.giverId);
      recipients.add(pair.recipientId);
    }
    assert.equal(givers.size, 4);
    assert.equal(recipients.size, 4);
  }
});

test('generateSecretSantaDraw fails gracefully when impossible', () => {
  const result = generateSecretSantaDraw([
    { id: 'p1', name: 'Alice', excludedIds: ['p2'] },
    { id: 'p2', name: 'Bob', excludedIds: ['p1'] },
  ]);
  assert.equal(result.ok, false);
});
