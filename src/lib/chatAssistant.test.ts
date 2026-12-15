import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeChatHistory,
  sanitizeSuggestedPages,
  validateContactInput,
  validateReviewInput,
} from './chatAssistant';

test('sanitizeSuggestedPages filters invalid routes, deduplicates, and caps at 3', () => {
  assert.deepEqual(
    sanitizeSuggestedPages(['pricing', 'PRICING', 'invalid-route', 'testimonials', 'contact', 'home']),
    ['pricing', 'testimonials', 'contact']
  );
  assert.deepEqual(sanitizeSuggestedPages(null), []);
  assert.deepEqual(sanitizeSuggestedPages(['simulator', 'case-study']), ['simulator', 'case-study']);
});

test('normalizeChatHistory strips leading model turns and merges consecutive same-role turns', () => {
  const turns = normalizeChatHistory(
    [
      { role: 'model', text: 'Welcome!' },
      { role: 'user', text: 'Where can I see reviews?' },
    ],
    'pricing'
  );
  assert.deepEqual(turns, [{ role: 'user', text: 'Where can I see reviews?\npricing' }]);

  const alternating = normalizeChatHistory(
    [
      { role: 'user', text: 'Hi' },
      { role: 'model', text: 'Hello!' },
    ],
    'Tell me about maintenance'
  );
  assert.deepEqual(alternating, [
    { role: 'user', text: 'Hi' },
    { role: 'model', text: 'Hello!' },
    { role: 'user', text: 'Tell me about maintenance' },
  ]);
});

test('validateReviewInput accepts valid website reviews and rejects bad ratings or short text', () => {
  assert.equal(
    validateReviewInput({
      authorName: 'Jordan Ellis',
      businessName: 'Apex Detailing Co.',
      rating: 5,
      title: 'Doubled our online bookings',
      comment: 'ADD built our quoting engine in less than two weeks and customers love it.',
    }).valid,
    true
  );

  assert.equal(
    validateReviewInput({
      authorName: 'J',
      businessName: 'Apex Detailing Co.',
      rating: 5,
      title: 'Great',
      comment: 'Awesome site for our business.',
    }).valid,
    false
  );

  assert.equal(
    validateReviewInput({
      authorName: 'Jordan',
      businessName: 'Apex Detailing Co.',
      rating: 6,
      title: 'Great site',
      comment: 'Awesome site for our business.',
    }).valid,
    false
  );
});

test('validateContactInput validates required fields and lengths', () => {
  assert.equal(
    validateContactInput({
      name: 'Taylor Brooks',
      businessName: 'Brooks Roofing',
      emailOrPhone: 'taylor@brooksroofing.com',
      topic: 'Founding 10 Pricing',
      message: 'We would like a custom booking website with 3D logo and QR cards.',
    }).valid,
    true
  );

  assert.equal(
    validateContactInput({
      name: 'Taylor',
      emailOrPhone: '123',
      topic: 'General',
      message: 'Hi',
    }).valid,
    false
  );
});
