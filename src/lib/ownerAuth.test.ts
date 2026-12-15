import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  hashPasswordScrypt,
  verifyPasswordScrypt,
  verifyPlaintextConstantTime,
  signOwnerToken,
  verifyOwnerToken,
} from './ownerAuth';

test('hashPasswordScrypt and verifyPasswordScrypt validate matching and reject wrong passwords', () => {
  const stored = hashPasswordScrypt('SampleOwnerPass!2026');
  assert.equal(verifyPasswordScrypt('SampleOwnerPass!2026', stored), true);
  assert.equal(verifyPasswordScrypt('WrongPassword', stored), false);
});

test('verifyPlaintextConstantTime validates exact credential equality safely', () => {
  assert.equal(verifyPlaintextConstantTime('admin-user', 'admin-user'), true);
  assert.equal(verifyPlaintextConstantTime('admin-user', 'other-user'), false);
});

test('signOwnerToken and verifyOwnerToken validate valid tokens and reject tampered or expired tokens', () => {
  const secret = crypto.randomBytes(32);
  const token = signOwnerToken('OwnerAccount', secret, 3600);
  const verified = verifyOwnerToken(token, secret);
  assert.ok(verified);
  assert.equal(verified.sub, 'OwnerAccount');
  assert.equal(verified.role, 'owner');

  // Tampered payload rejected
  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifyOwnerToken(tampered, secret), null);

  // Wrong secret rejected
  assert.equal(verifyOwnerToken(token, crypto.randomBytes(32)), null);

  // Expired token rejected
  const expired = signOwnerToken('OwnerAccount', secret, -10);
  assert.equal(verifyOwnerToken(expired, secret), null);
});
