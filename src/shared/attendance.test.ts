import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getFridaysInMonth,
  isValidFridayDate,
  getDefaultFridayForMonth,
  getCurrentDhakaDate,
  normalizePhoneNumber,
  isValidPhoneNumber,
  summarizeAttendance,
  validateRegistrationInput,
  parseYearMonth,
  extractAvailableMonths,
} from './attendance.ts';

test('getFridaysInMonth returns all 4 Fridays for December 2026', () => {
  const fridays = getFridaysInMonth(2026, 12);
  assert.deepEqual(
    fridays.map((f) => f.dateStr),
    ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']
  );
  assert.equal(fridays[0].weekIndex, 1);
  assert.equal(fridays[3].dayOfMonth, 25);
});

test('getFridaysInMonth returns 5 Fridays for months with 5 Fridays (May 2026)', () => {
  const fridays = getFridaysInMonth(2026, 5);
  assert.deepEqual(
    fridays.map((f) => f.dateStr),
    ['2026-05-01', '2026-05-08', '2026-05-15', '2026-05-22', '2026-05-29']
  );
});

test('isValidFridayDate accepts valid Fridays and rejects non-Fridays or invalid dates', () => {
  assert.equal(isValidFridayDate('2026-12-04'), true);
  assert.equal(isValidFridayDate('2026-12-25'), true);
  assert.equal(isValidFridayDate('2026-12-05'), false); // Saturday
  assert.equal(isValidFridayDate('2026-02-30'), false); // Invalid calendar date
  assert.equal(isValidFridayDate('not-a-date'), false);
});

test('getDefaultFridayForMonth picks latest Friday <= today or first Friday if future month', () => {
  assert.equal(getDefaultFridayForMonth(2026, 12, '2026-12-15'), '2026-12-11');
  assert.equal(getDefaultFridayForMonth(2026, 12, '2026-12-18'), '2026-12-18');
  assert.equal(getDefaultFridayForMonth(2026, 12, '2026-12-01'), '2026-12-04');
});

test('getCurrentDhakaDate computes UTC+6 date accurately', () => {
  // 2026-12-03T19:30:00Z is 2026-12-04 01:30:00 in Asia/Dhaka
  const d = getCurrentDhakaDate(new Date('2026-12-03T19:30:00Z'));
  assert.equal(d.dateStr, '2026-12-04');
  assert.equal(d.year, 2026);
  assert.equal(d.month, 12);
  assert.equal(d.day, 4);
});

test('phone normalization and validation handles +880, 880, spaces, and 01X formats', () => {
  assert.equal(normalizePhoneNumber('+880 1712-345678'), '01712345678');
  assert.equal(normalizePhoneNumber('8801812345678'), '01812345678');
  assert.equal(isValidPhoneNumber('+8801712345678'), true);
  assert.equal(isValidPhoneNumber('01911223344'), true);
  assert.equal(isValidPhoneNumber('01211223344'), false);
  assert.equal(isValidPhoneNumber('12345'), false);
});

test('summarizeAttendance counts statuses and enforces completeness', () => {
  const ids = ['s1', 's2', 's3', 's4'];
  const partial = summarizeAttendance(ids, { s1: 'present', s2: 'absent' });
  assert.deepEqual(partial, {
    total: 4,
    present: 1,
    absent: 1,
    leave: 0,
    unmarked: 2,
    isComplete: false,
  });

  const complete = summarizeAttendance(ids, {
    s1: 'present',
    s2: 'absent',
    s3: 'leave',
    s4: 'present',
  });
  assert.deepEqual(complete, {
    total: 4,
    present: 2,
    absent: 1,
    leave: 1,
    unmarked: 0,
    isComplete: true,
  });

  const empty = summarizeAttendance([], {});
  assert.equal(empty.isComplete, false);
});

test('validateRegistrationInput catches missing fields and password mismatch', () => {
  const errs = validateRegistrationInput({
    full_name: 'ক',
    phone_number: '123',
    gender: '',
    blood_group: 'X+',
    union_id: '',
    school_id: '',
    password: '123',
    confirm_password: '456',
  });
  assert.ok(errs.full_name);
  assert.ok(errs.phone_number);
  assert.ok(errs.gender);
  assert.ok(errs.blood_group);
  assert.ok(errs.union_id);
  assert.ok(errs.school_id);
  assert.ok(errs.password);
  assert.ok(errs.confirm_password);

  const validErrs = validateRegistrationInput({
    full_name: 'অনিন্দ্য দাশ',
    display_name: 'অনিন্দ্য',
    phone_number: '01712345678',
    gender: 'Male',
    blood_group: 'O+',
    union_id: 'u1',
    school_id: 'sc1',
    password: 'password123',
    confirm_password: 'password123',
  });
  assert.deepEqual(validErrs, {});
});

test('parseYearMonth parses valid YYYY-MM strings and rejects invalid inputs', () => {
  const dec = parseYearMonth('2026-12');
  assert.ok(dec);
  assert.equal(dec.year, 2026);
  assert.equal(dec.month, 12);
  assert.equal(dec.startDate, '2026-12-01');
  assert.equal(dec.endDate, '2026-12-31');

  const febLeap = parseYearMonth('2024-02');
  assert.ok(febLeap);
  assert.equal(febLeap.endDate, '2024-02-29');

  assert.equal(parseYearMonth('2026-13'), null);
  assert.equal(parseYearMonth('2026-00'), null);
  assert.equal(parseYearMonth('invalid'), null);
  assert.equal(parseYearMonth('2026-12-04'), null);
});

test('extractAvailableMonths groups dates by descending month with counts', () => {
  const result = extractAvailableMonths([
    '2026-11-06',
    '2026-12-04',
    '2026-11-13',
    '2026-12-11',
    '2026-12-18',
    'bad-date',
  ]);
  assert.deepEqual(
    result.map((r) => ({ monthKey: r.monthKey, count: r.count })),
    [
      { monthKey: '2026-12', count: 3 },
      { monthKey: '2026-11', count: 2 },
    ]
  );
});
