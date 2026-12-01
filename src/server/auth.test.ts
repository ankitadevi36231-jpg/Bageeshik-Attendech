import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  parseCookies,
  isAllowedMutationOrigin,
} from './auth.ts';

test('scrypt hashPassword and verifyPassword work and reject wrong passwords', async () => {
  const hash1 = await hashPassword('GitaSchool@2026');
  const hash2 = await hashPassword('GitaSchool@2026');

  assert.notEqual(hash1, hash2); // unique random salt per hash
  assert.equal(await verifyPassword('GitaSchool@2026', hash1), true);
  assert.equal(await verifyPassword('WrongPassword', hash1), false);
  assert.equal(await verifyPassword('GitaSchool@2026', 'invalid-format'), false);
});

test('signSessionToken and verifySessionToken validate signatures and expiration', () => {
  const secret = 'test-session-secret-key-at-least-32-chars';
  const now = 1_700_000_000;
  const token = signSessionToken(
    { teacherId: 't-1', schoolId: 'sc-1', unionId: 'u-1' },
    secret,
    now
  );

  const verified = verifySessionToken(token, secret, now + 60);
  assert.ok(verified);
  assert.equal(verified.teacherId, 't-1');
  assert.equal(verified.schoolId, 'sc-1');
  assert.equal(verified.unionId, 'u-1');

  // Wrong secret
  assert.equal(verifySessionToken(token, 'wrong-secret', now + 60), null);

  // Tampered payload
  const [payloadPart, sigPart] = token.split('.');
  const tampered = `${payloadPart.slice(0, -1)}X.${sigPart}`;
  assert.equal(verifySessionToken(tampered, secret, now + 60), null);

  // Expired token
  assert.equal(verifySessionToken(token, secret, now + 8 * 24 * 60 * 60), null);
});

test('parseCookies decodes cookie pairs cleanly', () => {
  const parsed = parseCookies('foo=bar; bagishik_teacher_session=abc.123; empty=');
  assert.equal(parsed.foo, 'bar');
  assert.equal(parsed.bagishik_teacher_session, 'abc.123');
  assert.equal(parsed.empty, '');
});

test('isAllowedMutationOrigin enforces matching Origin/Host or X-Requested-With', () => {
  assert.equal(
    isAllowedMutationOrigin('https://app.example.com', 'app.example.com', 'XMLHttpRequest'),
    true
  );
  assert.equal(
    isAllowedMutationOrigin('https://evil.example.com', 'app.example.com', 'XMLHttpRequest'),
    false
  );
  assert.equal(
    isAllowedMutationOrigin(undefined, 'app.example.com', 'XMLHttpRequest'),
    true
  );
  assert.equal(
    isAllowedMutationOrigin(undefined, 'app.example.com', undefined),
    false
  );
});
