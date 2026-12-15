import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCleanSiteUrl,
  isOwnerPortalUrl,
  parseMarketingPageFromHash,
  parseProposalTokenFromHash,
} from './portalRoute';

test('isOwnerPortalUrl matches #owner variants and legacy ?portal=owner', () => {
  assert.equal(isOwnerPortalUrl('#owner', ''), true);
  assert.equal(isOwnerPortalUrl('#OWNER', ''), true);
  assert.equal(isOwnerPortalUrl('#/owner', ''), true);
  assert.equal(isOwnerPortalUrl('#/owner/', ''), true);
  assert.equal(isOwnerPortalUrl('', '?portal=owner'), true);
});

test('isOwnerPortalUrl ignores public site pages and empty hash', () => {
  assert.equal(isOwnerPortalUrl('', ''), false);
  assert.equal(isOwnerPortalUrl('#home', ''), false);
  assert.equal(isOwnerPortalUrl('#pricing', ''), false);
  assert.equal(isOwnerPortalUrl('#addons', ''), false);
  assert.equal(isOwnerPortalUrl('#simulator', ''), false);
  assert.equal(isOwnerPortalUrl('#features', ''), false);
  assert.equal(isOwnerPortalUrl('#case-study', ''), false);
  assert.equal(isOwnerPortalUrl('', '?autostart=1'), false);
});

test('parseProposalTokenFromHash extracts valid proposal tokens and ignores other hashes', () => {
  assert.equal(parseProposalTokenFromHash('#proposal/abc123def456'), 'abc123def456');
  assert.equal(parseProposalTokenFromHash('#/proposal/prop_998877/'), 'prop_998877');
  assert.equal(parseProposalTokenFromHash('#pricing'), null);
  assert.equal(parseProposalTokenFromHash('#owner'), null);
  assert.equal(parseProposalTokenFromHash('#proposal/ab'), null);
});

test('parseMarketingPageFromHash maps each tab hash to its dedicated page', () => {
  assert.equal(parseMarketingPageFromHash(''), 'home');
  assert.equal(parseMarketingPageFromHash('#home'), 'home');
  assert.equal(parseMarketingPageFromHash('#top'), 'home');
  assert.equal(parseMarketingPageFromHash('#pricing'), 'pricing');
  assert.equal(parseMarketingPageFromHash('#pricing?ref=MA1900'), 'pricing');
  assert.equal(parseMarketingPageFromHash('#addons'), 'pricing');
  assert.equal(parseMarketingPageFromHash('#mockup-form?ref=MA1900'), 'pricing');
  assert.equal(parseMarketingPageFromHash('#simulator'), 'simulator');
  assert.equal(parseMarketingPageFromHash('#features'), 'features');
  assert.equal(parseMarketingPageFromHash('#case-study'), 'case-study');
  assert.equal(parseMarketingPageFromHash('#/case-study/'), 'case-study');
  assert.equal(parseMarketingPageFromHash('#testimonials'), 'testimonials');
  assert.equal(parseMarketingPageFromHash('#reviews'), 'testimonials');
  assert.equal(parseMarketingPageFromHash('#contact'), 'contact');
  assert.equal(parseMarketingPageFromHash('#contact-us'), 'contact');
});

test('buildCleanSiteUrl strips portal=owner while keeping unrelated query params', () => {
  assert.equal(buildCleanSiteUrl('/', '?portal=owner'), '/');
  assert.equal(buildCleanSiteUrl('/', '?portal=owner&ref=hero'), '/?ref=hero');
  assert.equal(buildCleanSiteUrl('/app', ''), '/app');
});
