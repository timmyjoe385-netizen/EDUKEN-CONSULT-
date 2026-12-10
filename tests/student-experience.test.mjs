import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const guide = readFileSync(new URL('../src/components/StudentExperience.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/components/StudentExperience.css', import.meta.url), 'utf8');

test('student experience is mounted in the shared public navigation', () => {
  assert.match(app, /import StudentExperience from '\.\/components\/StudentExperience'/);
  assert.match(app, /<BrowserPushInvitation \/>\s*<StudentExperience \/>/);
  assert.match(app, /Student Help/);
  assert.match(guide, /eduken:open-student-help/);
});

test('first-visit tour is optional, persistent and available again from Student Help', () => {
  assert.match(guide, /eduken-student-experience-tour-v1/);
  assert.match(guide, /Take the quick tour/);
  assert.match(guide, /Explore help topics/);
  assert.match(guide, /Take the website tour again/);
  assert.match(guide, /Not now/);
  assert.match(guide, /Open EDUKEN Student Assistant/);
  assert.doesNotMatch(guide, /window\.setTimeout/);
});

test('JAMB e-PIN guidance checks availability and protects sensitive information', () => {
  assert.match(guide, /marked Available/);
  assert.match(guide, /candidate’s full name exactly as registered with JAMB/);
  assert.match(guide, /WhatsApp number \(email is optional\)/);
  assert.match(guide, /enter a receipt email if requested/);
  assert.match(guide, /Continue with Google/);
  assert.match(guide, /Never send your Google password or one-time verification code/);
  assert.match(guide, /Never share your NIN, password, OTP or bank-card details/);
  assert.match(guide, /If EDUKEN’s secure checkout opens, verify the service and amount/);
  assert.match(guide, /do not submit a request or make a payment/);
});

test('request tracking sends students to their account workspace and avoids false payment claims', () => {
  assert.match(guide, /Service Requests area/);
  assert.match(guide, /A submitted request is not proof of payment or completed service/);
  assert.match(guide, /href: '\/my-eduken'/);
});

test('student guidance covers the existing public destinations', () => {
  for (const path of ['/services', '/my-eduken', '/cbt', '/admissions', '/opportunities', '/newsroom']) {
    assert.ok(guide.includes(path), `Expected guide to link to ${path}`);
  }
  assert.match(guide, /Still need help\? Contact EDUKEN support/);
});

test('student help UI is responsive, keyboard-dismissible and respects reduced motion', () => {
  assert.match(guide, /event.key === 'Escape'/);
  assert.match(guide, /aria-modal="true"/);
  assert.match(css, /@media \(max-width: 520px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /#123f32/);
});
