import type { AttendanceStatus, AttendanceSummaryCounts, FridayDateInfo } from './types.ts';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
] as const;

export const GENDER_OPTIONS = [
  { value: 'Male', label: 'পুরুষ' },
  { value: 'Female', label: 'নারী' },
  { value: 'Other', label: 'অন্যান্য' },
] as const;

export const BLOOD_GROUP_OPTIONS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export function toBengaliNumber(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function padTwo(num: number): string {
  return String(num).padStart(2, '0');
}

/**
 * Computes current calendar date in Asia/Dhaka (UTC+6, no DST).
 */
export function getCurrentDhakaDate(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  dateStr: string;
} {
  const dhakaMs = now.getTime() + 6 * 60 * 60 * 1000;
  const d = new Date(dhakaMs);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return {
    year,
    month,
    day,
    dateStr: `${year}-${padTwo(month)}-${padTwo(day)}`,
  };
}

/**
 * Formats YYYY-MM-DD into a clear Bengali date label.
 */
export function formatBengaliDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const monthName = BENGALI_MONTHS[month - 1] ?? '';
  return `${toBengaliNumber(day)} ${monthName}, ${toBengaliNumber(year)}`;
}

export function formatBengaliMonthYear(year: number, month: number): string {
  const monthName = BENGALI_MONTHS[month - 1] ?? '';
  return `${monthName} ${toBengaliNumber(year)}`;
}

/**
 * Validates that a string is a real YYYY-MM-DD calendar date and falls on Friday.
 */
export function isValidFridayDate(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return false;
  }

  // 5 === Friday in Date.prototype.getUTCDay()
  return utcDate.getUTCDay() === 5;
}

/**
 * Returns all 4 or 5 Fridays in the given year & 1-indexed month (1..12).
 */
export function getFridaysInMonth(year: number, month: number): FridayDateInfo[] {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return [];
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const fridays: FridayDateInfo[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (utcDate.getUTCDay() === 5) {
      const dateStr = `${year}-${padTwo(month)}-${padTwo(day)}`;
      const weekIndex = fridays.length + 1;
      const monthName = BENGALI_MONTHS[month - 1] ?? '';
      fridays.push({
        dateStr,
        dayOfMonth: day,
        weekIndex,
        labelBn: `শুক্রবার, ${toBengaliNumber(day)} ${monthName} ${toBengaliNumber(year)}`,
        shortLabelBn: `${toBengaliNumber(weekIndex)}ম শুক্রবার (${toBengaliNumber(day)} ${monthName})`,
      });
    }
  }

  return fridays;
}

/**
 * Picks the most relevant Friday for the month: the latest Friday <= todayStr,
 * or the first Friday if all Fridays in the month are in the future.
 */
export function getDefaultFridayForMonth(year: number, month: number, todayStr: string): string {
  const fridays = getFridaysInMonth(year, month);
  if (fridays.length === 0) return '';
  const pastOrToday = fridays.filter((f) => f.dateStr <= todayStr);
  if (pastOrToday.length > 0) {
    return pastOrToday[pastOrToday.length - 1].dateStr;
  }
  return fridays[0].dateStr;
}

/**
 * Normalizes Bangladeshi mobile numbers into standard 11-digit 01XXXXXXXXX format when possible.
 */
export function normalizePhoneNumber(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '').trim();
  if (cleaned.startsWith('+880')) {
    return '0' + cleaned.slice(4);
  }
  if (cleaned.startsWith('880') && cleaned.length === 13) {
    return '0' + cleaned.slice(3);
  }
  return cleaned;
}

export function isValidPhoneNumber(raw: string): boolean {
  const normalized = normalizePhoneNumber(raw);
  // Accepts standard 11-digit Bangladeshi mobile numbers (013..019) or general 10-15 digit phones
  return /^01[3-9]\d{8}$/.test(normalized);
}

export function isValidAttendanceStatus(value: unknown): value is AttendanceStatus {
  return value === 'present' || value === 'absent' || value === 'leave';
}

export function summarizeAttendance(
  studentIds: readonly string[],
  selections: Record<string, AttendanceStatus | undefined>
): AttendanceSummaryCounts {
  let present = 0;
  let absent = 0;
  let leave = 0;
  let unmarked = 0;

  for (const id of studentIds) {
    const status = selections[id];
    if (status === 'present') present++;
    else if (status === 'absent') absent++;
    else if (status === 'leave') leave++;
    else unmarked++;
  }

  const total = studentIds.length;
  return {
    total,
    present,
    absent,
    leave,
    unmarked,
    isComplete: total > 0 && unmarked === 0,
  };
}

export interface RegistrationValidationInput {
  full_name: string;
  display_name?: string;
  phone_number: string;
  gender: string;
  blood_group: string;
  union_id: string;
  school_id: string;
  password: string;
  confirm_password: string;
}

export function validateRegistrationInput(
  input: RegistrationValidationInput
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.full_name || input.full_name.trim().length < 2) {
    errors.full_name = 'পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।';
  }
  if (!input.phone_number || !isValidPhoneNumber(input.phone_number)) {
    errors.phone_number = 'সঠিক ১১ সংখ্যার মোবাইল নাম্বার দিন (যেমন: 017XXXXXXXX)।';
  }
  if (!input.gender || !['Male', 'Female', 'Other'].includes(input.gender)) {
    errors.gender = 'জেন্ডার নির্বাচন করুন।';
  }
  if (!input.blood_group || !BLOOD_GROUP_OPTIONS.includes(input.blood_group as (typeof BLOOD_GROUP_OPTIONS)[number])) {
    errors.blood_group = 'রক্তের গ্রুপ নির্বাচন করুন।';
  }
  if (!input.union_id || input.union_id.trim() === '') {
    errors.union_id = 'ইউনিয়ন নির্বাচন করুন।';
  }
  if (!input.school_id || input.school_id.trim() === '') {
    errors.school_id = 'স্কুল নির্বাচন করুন।';
  }
  if (!input.password || input.password.length < 6) {
    errors.password = 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
  }
  if (input.password !== input.confirm_password) {
    errors.confirm_password = 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মেলেনি।';
  }

  return errors;
}

export function sanitizeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return null;
}

export interface ParsedYearMonth {
  year: number;
  month: number;
  monthKey: string;
  startDate: string;
  endDate: string;
  labelBn: string;
}

export function parseYearMonth(monthStr: string): ParsedYearMonth | null {
  const trimmed = monthStr.trim();
  const match = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;

  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthKey = `${year}-${padTwo(month)}`;

  return {
    year,
    month,
    monthKey,
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-${padTwo(lastDay)}`,
    labelBn: formatBengaliMonthYear(year, month),
  };
}

export interface AvailableMonthOption {
  monthKey: string;
  labelBn: string;
  count: number;
}

export function extractAvailableMonths(dates: readonly string[]): AvailableMonthOption[] {
  const counts = new Map<string, number>();
  for (const d of dates) {
    const match = /^(\d{4}-\d{2})-\d{2}$/.exec(d.trim());
    if (!match) continue;
    const key = match[1];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([monthKey, count]) => {
      const parsed = parseYearMonth(monthKey);
      return {
        monthKey,
        labelBn: parsed ? parsed.labelBn : monthKey,
        count,
      };
    });
}
