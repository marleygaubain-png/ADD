import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDisplayDomain,
  normalizeSafeHttpUrl,
  parseShowcaseHighlights,
  validatePortalLoginCredentials,
} from './businessPortal.ts';

test('normalizeSafeHttpUrl accepts valid http/https URLs and normalizes bare domains', () => {
  assert.equal(normalizeSafeHttpUrl('skiptheshop.site'), 'https://skiptheshop.site');
  assert.equal(normalizeSafeHttpUrl('https://www.mybuild.com/'), 'https://www.mybuild.com');
  assert.equal(
    normalizeSafeHttpUrl('https://mybuild.com/#owner'),
    'https://mybuild.com/#owner'
  );
  assert.equal(normalizeSafeHttpUrl('http://example.org/portal'), 'http://example.org/portal');
});

test('normalizeSafeHttpUrl blocks javascript:, data:, and malformed URLs', () => {
  assert.equal(normalizeSafeHttpUrl('javascript:alert(1)'), '');
  assert.equal(normalizeSafeHttpUrl('JAVASCRIPT:void(0)'), '');
  assert.equal(normalizeSafeHttpUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(normalizeSafeHttpUrl('ftp://files.example.com'), '');
  assert.equal(normalizeSafeHttpUrl('not a url'), '');
  assert.equal(normalizeSafeHttpUrl('localhost'), '');
});

test('extractDisplayDomain strips protocol, www, and path cleanly', () => {
  assert.equal(extractDisplayDomain('https://www.skiptheshop.site/#owner'), 'skiptheshop.site');
  assert.equal(extractDisplayDomain('myotherbuild.com/book'), 'myotherbuild.com');
});

test('parseShowcaseHighlights trims bullets, deduplicates, and caps at 6 items', () => {
  const highlights = parseShowcaseHighlights(
    '- Instant quoting\n• Online booking\nInstant quoting\nCustom 3D logo\nMobile responsive\nLive portal\nFast checkout\nExtra 7th item'
  );
  assert.deepEqual(highlights, [
    'Instant quoting',
    'Online booking',
    'Custom 3D logo',
    'Mobile responsive',
    'Live portal',
    'Fast checkout',
  ]);
});

test('validatePortalLoginCredentials enforces valid email, min 8 char password, and confirmation', () => {
  const ok = validatePortalLoginCredentials({
    email: 'Owner@MyBuild.com',
    password: 'StrongPassword123',
    confirmPassword: 'StrongPassword123',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.email, 'owner@mybuild.com');
  }

  const badEmail = validatePortalLoginCredentials({
    email: 'not-an-email',
    password: 'StrongPassword123',
  });
  assert.equal(badEmail.ok, false);

  const shortPw = validatePortalLoginCredentials({
    email: 'owner@mybuild.com',
    password: 'short',
  });
  assert.equal(shortPw.ok, false);

  const mismatch = validatePortalLoginCredentials({
    email: 'owner@mybuild.com',
    password: 'StrongPassword123',
    confirmPassword: 'DifferentPassword123',
  });
  assert.equal(mismatch.ok, false);
});
