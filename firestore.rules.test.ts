import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

function getRulesContent(): string {
  if (fs.existsSync(rulesPath)) return fs.readFileSync(rulesPath, 'utf8');
  return fs.readFileSync(draftPath, 'utf8');
}

test('Firestore rules include global default-deny safety net', () => {
  const rules = getRulesContent();
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Firestore rules enforce every collection defined in firebase-blueprint.json', () => {
  const rules = getRulesContent();
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  const collectionNames = Object.keys(blueprint.firestore).map((p) => p.split('/')[1]);

  for (const col of collectionNames) {
    assert.ok(
      rules.includes(`match /${col}/`),
      `Missing match block for collection /${col}/`
    );
  }
});

test('Firestore rules block Dirty Dozen attack classes', () => {
  const rules = getRulesContent();

  // 1. Role escalation guard
  assert.ok(rules.includes("incoming().role == 'client' || isAdmin()"));
  // 2. Shadow field / hasOnly guard on creates and updates
  assert.ok(rules.includes('data.keys().hasOnly('));
  assert.ok(rules.includes('affectedKeys().hasOnly('));
  // 3. Verified email requirement for admin and writes
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  // 4. ID poisoning guard
  assert.ok(rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  // 5. Terminal state locking on bookings
  assert.ok(rules.includes("!(existing().status in ['completed', 'declined'])"));
  // 6. Temporal integrity via request.time
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  // 7. Secure list queries without blanket isSignedIn()
  assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\);/);
  // 8. Invoice immutability for non-admins
  assert.match(rules, /match \/invoices\/\{invoiceId\}[\s\S]*?allow update:\s*if isAdmin\(\)/);
  // 9. Agency leads strictly isolated from client accounts
  assert.match(rules, /match \/leads\/\{leadId\}[\s\S]*?allow get:\s*if isAdmin\(\)/);
  assert.match(rules, /match \/leads\/\{leadId\}[\s\S]*?allow list:\s*if isAdmin\(\);/);
  // 10. Reviews enforce published list gating and prevent non-admin self-verification
  assert.match(rules, /match \/reviews\/\{reviewId\}[\s\S]*?allow list:\s*if resource\.data\.published == true \|\| isAdmin\(\);/);
  assert.ok(rules.includes("incoming().source == 'website' && incoming().verified == false"));
  // 11. Reward coupons restrict creation to admin and enforce one-time redemption locking
  assert.match(rules, /match \/coupons\/\{couponId\}[\s\S]*?allow create:\s*if isAdmin\(\)/);
  assert.match(rules, /match \/coupons\/\{couponId\}[\s\S]*?existing\(\)\.status == 'available'/);
  assert.match(rules, /match \/coupons\/\{couponId\}[\s\S]*?incoming\(\)\.status == 'redeemed'/);
  // 12. Client deliverables restrict creation/update/delete to admin and enforce owner-scoped reads
  assert.match(rules, /match \/deliverables\/\{deliverableId\}[\s\S]*?allow create:\s*if isAdmin\(\)/);
  assert.match(rules, /match \/deliverables\/\{deliverableId\}[\s\S]*?allow list:\s*if isSignedIn\(\) && \(resource\.data\.ownerId == request\.auth\.uid \|\| isAdmin\(\)\);/);
  assert.match(rules, /match \/deliverables\/\{deliverableId\}[\s\S]*?allow delete:\s*if isAdmin\(\)/);
});
