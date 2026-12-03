import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  parseCookies,
  isAllowedMutationOrigin,
} from './auth.ts';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase.ts';
import {
  getDeletedSessionIdSet,
  markSessionsDeletedByTeacher,
} from './teacherDeletions.ts';
import {
  formatBengaliMonthYear,
  getCurrentDhakaDate,
  getDefaultFridayForMonth,
  getFridaysInMonth,
  isValidAttendanceStatus,
  isValidFridayDate,
  normalizePhoneNumber,
  parseYearMonth,
  toBengaliNumber,
  validateRegistrationInput,
} from '../shared/attendance.ts';
import type {
  AttendanceSessionSummary,
  AttendanceStatus,
  TeacherProfile,
} from '../shared/types.ts';

interface AuthenticatedTeacher {
  id: string;
  full_name: string;
  display_name: string | null;
  phone_number: string;
  gender: string | null;
  blood_group: string | null;
  union_id: string;
  school_id: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

interface AuthenticatedRequest extends Request {
  teacher?: AuthenticatedTeacher;
}

const SESSION_SECRET = (() => {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) {
    return crypto
      .createHmac('sha256', 'bagishik-attendance-session-v1')
      .update(serviceKey)
      .digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
})();

function setSessionCookie(res: Response, token: string): void {
  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function clearSessionCookie(res: Response): void {
  const cookieParts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function getPrimaryHost(req: Request): string | undefined {
  const forwarded = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(forwarded)
    ? forwarded[0]
    : forwarded || req.headers.host;
  if (!rawHost) return undefined;
  return rawHost.split(',')[0]?.trim();
}

function verifyMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const originHeader = req.headers.origin;
  const hostHeader = getPrimaryHost(req);
  const xRequestedWith = req.headers['x-requested-with'];
  const xReqVal = Array.isArray(xRequestedWith) ? xRequestedWith[0] : xRequestedWith;

  if (!isAllowedMutationOrigin(originHeader, hostHeader, xReqVal)) {
    res.status(403).json({ error: 'অনুমোদিত নয় এমন উৎস থেকে অনুরোধ করা হয়েছে।' });
    return;
  }
  next();
}

function requireSupabase(res: Response) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({
      error:
        'সার্ভারে Supabase ডাটাবেজ সংযোগ কনফিগার করা হয়নি। অনুগ্রহ করে SUPABASE_URL এবং SUPABASE_SERVICE_ROLE_KEY এনভায়রনমেন্ট ভ্যারিয়েবল সেট করুন।',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return null;
  }
  return supabase;
}

async function buildTeacherProfile(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  teacher: AuthenticatedTeacher
): Promise<TeacherProfile> {
  const [{ data: school }, { data: union }] = await Promise.all([
    supabase
      .from('union_schools')
      .select('id, school_name, address')
      .eq('id', teacher.school_id)
      .maybeSingle(),
    supabase
      .from('unions')
      .select('id, name, logo_url')
      .eq('id', teacher.union_id)
      .maybeSingle(),
  ]);

  return {
    id: teacher.id,
    full_name: teacher.full_name,
    display_name: teacher.display_name,
    phone_number: teacher.phone_number,
    gender: teacher.gender,
    blood_group: teacher.blood_group,
    union_id: teacher.union_id,
    school_id: teacher.school_id,
    approval_status: teacher.approval_status,
    created_at: teacher.created_at,
    school_name: school?.school_name ?? 'অনির্ধারিত স্কুল',
    school_address: school?.address ?? null,
    union_name: union?.name ?? 'অনির্ধারিত ইউনিয়ন',
    union_logo_url: union?.logo_url ?? null,
  };
}

async function requireApprovedTeacher(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const supabase = requireSupabase(res);
  if (!supabase) return;

  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: 'অনুগ্রহ করে প্রথমে লগইন করুন।' });
    return;
  }

  const payload = verifySessionToken(token, SESSION_SECRET);
  if (!payload) {
    clearSessionCookie(res);
    res.status(401).json({ error: 'আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।' });
    return;
  }

  const { data: teacher, error } = await supabase
    .from('attendance_teachers')
    .select(
      'id, full_name, display_name, phone_number, gender, blood_group, union_id, school_id, approval_status, created_at'
    )
    .eq('id', payload.teacherId)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: 'শিক্ষকের তথ্য যাচাই করতে সমস্যা হয়েছে।' });
    return;
  }

  if (!teacher) {
    clearSessionCookie(res);
    res.status(401).json({ error: 'শিক্ষক একাউন্ট খুঁজে পাওয়া যায়নি।' });
    return;
  }

  if (teacher.approval_status !== 'approved') {
    clearSessionCookie(res);
    res.status(403).json({
      error: 'আপনার একাউন্ট বর্তমানে অনুমোদিত অবস্থায় নেই। অনুগ্রহ করে সংশ্লিষ্ট কর্তৃপক্ষের সাথে যোগাযোগ করুন।',
    });
    return;
  }

  req.teacher = teacher as AuthenticatedTeacher;
  next();
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health & config status
  app.get('/api/health', async (_req, res) => {
    const configured = isSupabaseConfigured();
    if (!configured) {
      res.json({
        ok: true,
        supabaseConfigured: false,
        databaseConnected: false,
      });
      return;
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      res.json({ ok: true, supabaseConfigured: false, databaseConnected: false });
      return;
    }

    const { error } = await supabase
      .from('unions')
      .select('id', { count: 'exact', head: true });

    res.json({
      ok: true,
      supabaseConfigured: true,
      databaseConnected: !error,
    });
  });

  // Apply origin check to all state-changing API routes
  app.use('/api', verifyMutationOrigin);

  // Public Master Data: Unions (non-blocked, ordered by serial_no)
  app.get('/api/public/unions', async (_req, res) => {
    const supabase = requireSupabase(res);
    if (!supabase) return;

    const { data, error } = await supabase
      .from('unions')
      .select('id, serial_no, name, logo_url, is_claimed, is_blocked')
      .or('is_blocked.eq.false,is_blocked.is.null')
      .order('serial_no', { ascending: true, nullsFirst: false })
      .order('name', { ascending: true });

    if (error) {
      res.status(500).json({ error: 'ইউনিয়ন তালিকা লোড করতে ব্যর্থ হয়েছে।' });
      return;
    }

    res.json({ unions: data ?? [] });
  });

  // Public Master Data: Schools filtered by union_id
  app.get('/api/public/schools', async (req, res) => {
    const supabase = requireSupabase(res);
    if (!supabase) return;

    const unionId = typeof req.query.union_id === 'string' ? req.query.union_id.trim() : '';
    if (!unionId) {
      res.status(400).json({ error: 'সঠিক union_id প্রদান করুন।' });
      return;
    }

    const { data, error } = await supabase
      .from('union_schools')
      .select('id, union_id, school_name, teacher_one, teacher_two, address')
      .eq('union_id', unionId)
      .order('school_name', { ascending: true });

    if (error) {
      res.status(500).json({ error: 'স্কুল তালিকা লোড করতে ব্যর্থ হয়েছে।' });
      return;
    }

    res.json({ schools: data ?? [] });
  });

  // Teacher Registration (approval_status = 'pending')
  app.post('/api/auth/register', async (req, res) => {
    const supabase = requireSupabase(res);
    if (!supabase) return;

    const body = req.body ?? {};
    const input = {
      full_name: typeof body.full_name === 'string' ? body.full_name : '',
      display_name: typeof body.display_name === 'string' ? body.display_name : '',
      phone_number: typeof body.phone_number === 'string' ? body.phone_number : '',
      gender: typeof body.gender === 'string' ? body.gender : '',
      blood_group: typeof body.blood_group === 'string' ? body.blood_group : '',
      union_id: typeof body.union_id === 'string' ? body.union_id : '',
      school_id: typeof body.school_id === 'string' ? body.school_id : '',
      password: typeof body.password === 'string' ? body.password : '',
      confirm_password: typeof body.confirm_password === 'string' ? body.confirm_password : '',
    };

    const validationErrors = validateRegistrationInput(input);
    if (Object.keys(validationErrors).length > 0) {
      res.status(400).json({
        error: Object.values(validationErrors)[0],
        fieldErrors: validationErrors,
      });
      return;
    }

    const normalizedPhone = normalizePhoneNumber(input.phone_number);

    // Verify union exists and is not blocked
    const { data: unionRow, error: unionErr } = await supabase
      .from('unions')
      .select('id, is_blocked')
      .eq('id', input.union_id)
      .maybeSingle();

    if (unionErr || !unionRow || unionRow.is_blocked === true) {
      res.status(400).json({ error: 'নির্বাচিত ইউনিয়নটি বৈধ নয় বা বর্তমানে ব্লক করা আছে।' });
      return;
    }

    // Verify school exists and belongs to selected union_id
    const { data: schoolRow, error: schoolErr } = await supabase
      .from('union_schools')
      .select('id, union_id')
      .eq('id', input.school_id)
      .eq('union_id', input.union_id)
      .maybeSingle();

    if (schoolErr || !schoolRow) {
      res.status(400).json({ error: 'নির্বাচিত স্কুলটি এই ইউনিয়নের অধীনে পাওয়া যায়নি।' });
      return;
    }

    // Check duplicate phone_number
    const { data: existingTeacher, error: checkErr } = await supabase
      .from('attendance_teachers')
      .select('id')
      .eq('phone_number', normalizedPhone)
      .maybeSingle();

    if (checkErr) {
      res.status(500).json({ error: 'নিবন্ধন তথ্য যাচাই করতে সমস্যা হয়েছে।' });
      return;
    }

    if (existingTeacher) {
      res.status(409).json({
        error: 'এই মোবাইল নাম্বার দিয়ে ইতিমধ্যে নিবন্ধন করা হয়েছে। অনুগ্রহ করে লগইন করুন।',
      });
      return;
    }

    const passwordHash = await hashPassword(input.password);

    const { error: insertErr } = await supabase.from('attendance_teachers').insert({
      full_name: input.full_name.trim(),
      display_name: input.display_name.trim() || null,
      phone_number: normalizedPhone,
      gender: input.gender,
      blood_group: input.blood_group,
      union_id: input.union_id,
      school_id: input.school_id,
      approval_status: 'pending',
      password_hash: passwordHash,
    });

    if (insertErr) {
      if (insertErr.code === '23505') {
        res.status(409).json({
          error: 'এই মোবাইল নাম্বার দিয়ে ইতিমধ্যে নিবন্ধন করা হয়েছে।',
        });
        return;
      }
      res.status(500).json({ error: 'নিবন্ধন সংরক্ষণ করতে ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' });
      return;
    }

    res.status(201).json({
      ok: true,
      message:
        'আপনার আবেদনটি যাচাই ও অনুমোদনের জন্য জমা নেওয়া হয়েছে। অনুমোদন সম্পন্ন হলেই লগইন করতে পারবেন।',
    });
  });

  // Teacher Login (approval_status === 'approved' required)
  app.post('/api/auth/login', async (req, res) => {
    const supabase = requireSupabase(res);
    if (!supabase) return;

    const body = req.body ?? {};
    const rawPhone = typeof body.phone_number === 'string' ? body.phone_number : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!rawPhone.trim() || !password) {
      res.status(400).json({ error: 'মোবাইল নাম্বার এবং পাসওয়ার্ড দিন।' });
      return;
    }

    const normalizedPhone = normalizePhoneNumber(rawPhone);

    const { data: teacher, error } = await supabase
      .from('attendance_teachers')
      .select(
        'id, full_name, display_name, phone_number, gender, blood_group, union_id, school_id, approval_status, password_hash, created_at'
      )
      .eq('phone_number', normalizedPhone)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'লগইন যাচাই করতে সার্ভারে সমস্যা হয়েছে।' });
      return;
    }

    if (!teacher || !(await verifyPassword(password, teacher.password_hash))) {
      res.status(401).json({ error: 'মোবাইল নাম্বার অথবা পাসওয়ার্ড সঠিক নয়।' });
      return;
    }

    if (teacher.approval_status === 'pending') {
      res.status(403).json({
        error:
          'আপনার আবেদনটি এখনো যাচাই ও অনুমোদনের অপেক্ষায় রয়েছে। অনুমোদন সম্পন্ন হলেই লগইন করতে পারবেন।',
        code: 'APPROVAL_PENDING',
      });
      return;
    }

    if (teacher.approval_status === 'rejected') {
      const { data: approvalRow } = await supabase
        .from('teacher_approvals')
        .select('note, reviewed_at')
        .eq('teacher_id', teacher.id)
        .order('reviewed_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      res.status(403).json({
        error:
          'আপনার নিবন্ধন আবেদনটি অনুমোদিত হয়নি। বিস্তারিত জানতে সংশ্লিষ্ট কর্তৃপক্ষের সাথে যোগাযোগ করুন।',
        note: approvalRow?.note ?? null,
        code: 'APPROVAL_REJECTED',
      });
      return;
    }

    if (teacher.approval_status !== 'approved') {
      res.status(403).json({ error: 'আপনার একাউন্টের অনুমোদন পাওয়া যায়নি।' });
      return;
    }

    const token = signSessionToken(
      {
        teacherId: teacher.id,
        schoolId: teacher.school_id,
        unionId: teacher.union_id,
      },
      SESSION_SECRET
    );

    setSessionCookie(res, token);

    const profile = await buildTeacherProfile(supabase, teacher as AuthenticatedTeacher);
    res.json({ teacher: profile });
  });

  // Teacher Logout
  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Non-throwing session bootstrap check for initial SPA load
  app.get('/api/auth/session', async (req, res) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      res.json({ authenticated: false, teacher: null });
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token) {
      res.json({ authenticated: false, teacher: null });
      return;
    }

    const payload = verifySessionToken(token, SESSION_SECRET);
    if (!payload) {
      clearSessionCookie(res);
      res.json({ authenticated: false, teacher: null });
      return;
    }

    const { data: teacher, error } = await supabase
      .from('attendance_teachers')
      .select(
        'id, full_name, display_name, phone_number, gender, blood_group, union_id, school_id, approval_status, created_at'
      )
      .eq('id', payload.teacherId)
      .maybeSingle();

    if (error || !teacher || teacher.approval_status !== 'approved') {
      clearSessionCookie(res);
      res.json({ authenticated: false, teacher: null });
      return;
    }

    const profile = await buildTeacherProfile(supabase, teacher as AuthenticatedTeacher);
    res.json({ authenticated: true, teacher: profile });
  });

  // Current Authenticated Teacher Session (strict 401 when unauthenticated)
  app.get('/api/auth/me', requireApprovedTeacher, async (req: AuthenticatedRequest, res) => {
    const supabase = getSupabaseAdmin();
    if (!supabase || !req.teacher) {
      res.status(401).json({ error: 'সেশন পাওয়া যায়নি।' });
      return;
    }
    const profile = await buildTeacherProfile(supabase, req.teacher);
    res.json({ teacher: profile });
  });

  // Protected: Teacher Dashboard Overview
  app.get('/api/teacher/dashboard', requireApprovedTeacher, async (req: AuthenticatedRequest, res) => {
    const supabase = requireSupabase(res);
    const teacher = req.teacher;
    if (!supabase || !teacher) return;

    const dhakaNow = getCurrentDhakaDate();
    const monthKey = `${dhakaNow.year}-${String(dhakaNow.month).padStart(2, '0')}`;
    const fridaysInMonth = getFridaysInMonth(dhakaNow.year, dhakaNow.month);
    const latestFriday = getDefaultFridayForMonth(dhakaNow.year, dhakaNow.month, dhakaNow.dateStr);

    const [
      { count: studentCount, error: countErr },
      { data: sessions, error: sessErr },
      deletedSessionIds,
    ] = await Promise.all([
      supabase
        .from('school_students')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', teacher.school_id),
      supabase
        .from('attendance_sessions')
        .select('id, school_id, union_id, attendance_date, created_by, status, created_at')
        .eq('school_id', teacher.school_id)
        .order('attendance_date', { ascending: false })
        .limit(120),
      getDeletedSessionIdSet(supabase, teacher.school_id),
    ]);

    if (countErr || sessErr) {
      res.status(500).json({ error: 'ড্যাশবোর্ডের তথ্য লোড করতে সমস্যা হয়েছে।' });
      return;
    }

    const sessionList = (sessions ?? []).filter((s) => !deletedSessionIds.has(s.id)).slice(0, 36);
    const sessionIds = sessionList.map((s) => s.id);
    const creatorIds = Array.from(new Set(sessionList.map((s) => s.created_by).filter(Boolean)));

    const [recordsRes, teachersRes] = await Promise.all([
      sessionIds.length > 0
        ? supabase
            .from('attendance_records')
            .select('session_id, attendance_status')
            .in('session_id', sessionIds)
        : Promise.resolve({ data: [], error: null }),
      creatorIds.length > 0
        ? supabase
            .from('attendance_teachers')
            .select('id, full_name, display_name')
            .in('id', creatorIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (recordsRes.error) {
      res.status(500).json({ error: 'হাজিরার পরিসংখ্যান লোড করতে ব্যর্থ হয়েছে।' });
      return;
    }

    const countsMap = new Map<
      string,
      { total: number; present: number; absent: number; leave: number }
    >();
    for (const rec of recordsRes.data ?? []) {
      const entry = countsMap.get(rec.session_id) ?? {
        total: 0,
        present: 0,
        absent: 0,
        leave: 0,
      };
      entry.total++;
      if (rec.attendance_status === 'present') entry.present++;
      else if (rec.attendance_status === 'absent') entry.absent++;
      else if (rec.attendance_status === 'leave') entry.leave++;
      countsMap.set(rec.session_id, entry);
    }

    const teacherNameMap = new Map<string, string>();
    for (const t of teachersRes.data ?? []) {
      teacherNameMap.set(t.id, t.display_name || t.full_name);
    }

    const summarizedSessions: AttendanceSessionSummary[] = sessionList.map((s) => ({
      id: s.id,
      school_id: s.school_id,
      union_id: s.union_id,
      attendance_date: s.attendance_date,
      created_by: s.created_by,
      created_by_name: teacherNameMap.get(s.created_by) ?? null,
      status: s.status,
      created_at: s.created_at,
      counts: countsMap.get(s.id) ?? { total: 0, present: 0, absent: 0, leave: 0 },
    }));

    const latestFridaySession =
      summarizedSessions.find((s) => s.attendance_date === latestFriday) ?? null;

    const currentMonthSessions = summarizedSessions.filter((s) =>
      s.attendance_date.startsWith(`${monthKey}-`)
    );

    let totalPresent = 0;
    let totalAbsent = 0;
    let totalLeave = 0;
    let totalMarked = 0;
    for (const s of currentMonthSessions) {
      totalPresent += s.counts.present;
      totalAbsent += s.counts.absent;
      totalLeave += s.counts.leave;
      totalMarked += s.counts.total;
    }

    const averageAttendanceRate =
      totalMarked > 0 ? Math.round((totalPresent / totalMarked) * 100) : 0;

    res.json({
      totalStudents: studentCount ?? 0,
      latestFriday,
      latestFridaySubmitted: Boolean(latestFridaySession),
      latestFridaySession,
      recentSessions: summarizedSessions.slice(0, 8),
      monthlySummary: {
        monthKey,
        monthLabelBn: formatBengaliMonthYear(dhakaNow.year, dhakaNow.month),
        totalFridays: fridaysInMonth.length,
        submittedSessions: currentMonthSessions.length,
        totalPresent,
        totalAbsent,
        totalLeave,
        averageAttendanceRate,
      },
    });
  });

  // Protected: List all students for teacher's authorized school_id (single unified group)
  app.get('/api/teacher/students', requireApprovedTeacher, async (req: AuthenticatedRequest, res) => {
    const supabase = requireSupabase(res);
    const teacher = req.teacher;
    if (!supabase || !teacher) return;

    const { data, error } = await supabase
      .from('school_students')
      .select('id, union_id, school_id, name, class_name, guardian_phone, photo_url')
      .eq('school_id', teacher.school_id)
      .order('name', { ascending: true });

    if (error) {
      res.status(500).json({ error: 'শিক্ষার্থীদের তালিকা লোড করতে ব্যর্থ হয়েছে।' });
      return;
    }

    const students = (data ?? []).map((student) => ({
      ...student,
      id: String(student.id),
    }));

    res.json({ students });
  });

  // Protected: Check if attendance session exists for a specific Friday date
  app.get(
    '/api/teacher/attendance/session',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const supabase = requireSupabase(res);
      const teacher = req.teacher;
      if (!supabase || !teacher) return;

      const dateStr = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      if (!isValidFridayDate(dateStr)) {
        res.status(400).json({ error: 'অনুগ্রহ করে একটি বৈধ শুক্রবারের তারিখ (YYYY-MM-DD) দিন।' });
        return;
      }

      const [{ data: session, error }, deletedSessionIds] = await Promise.all([
        supabase
          .from('attendance_sessions')
          .select('id, school_id, union_id, attendance_date, created_by, status, created_at')
          .eq('school_id', teacher.school_id)
          .eq('attendance_date', dateStr)
          .maybeSingle(),
        getDeletedSessionIdSet(supabase, teacher.school_id),
      ]);

      if (error) {
        res.status(500).json({ error: 'হাজিরা সেশন যাচাই করতে সমস্যা হয়েছে।' });
        return;
      }

      if (!session) {
        res.json({ exists: false, teacherDeleted: false });
        return;
      }

      if (deletedSessionIds.has(session.id)) {
        res.json({ exists: false, teacherDeleted: true });
        return;
      }

      const [{ data: records, error: recErr }, { data: students }, { data: creator }] =
        await Promise.all([
          supabase
            .from('attendance_records')
            .select('id, session_id, student_id, teacher_id, attendance_status, created_at')
            .eq('session_id', session.id),
          supabase
            .from('school_students')
            .select('id, name, class_name, guardian_phone, photo_url')
            .eq('school_id', teacher.school_id),
          supabase
            .from('attendance_teachers')
            .select('full_name, display_name')
            .eq('id', session.created_by)
            .maybeSingle(),
        ]);

      if (recErr) {
        res.status(500).json({ error: 'হাজিরার বিস্তারিত তথ্য লোড করতে সমস্যা হয়েছে।' });
        return;
      }

      const studentMap = new Map((students ?? []).map((s) => [String(s.id), s]));

      let present = 0;
      let absent = 0;
      let leave = 0;
      const enrichedRecords = (records ?? []).map((r) => {
        if (r.attendance_status === 'present') present++;
        else if (r.attendance_status === 'absent') absent++;
        else if (r.attendance_status === 'leave') leave++;
        const st = studentMap.get(String(r.student_id));
        return {
          ...r,
          student_id: String(r.student_id),
          student_name: st?.name ?? `শিক্ষার্থী #${r.student_id}`,
          guardian_phone: st?.guardian_phone ?? null,
          photo_url: st?.photo_url ?? null,
          class_name: st?.class_name ?? null,
        };
      });

      res.json({
        exists: true,
        session: {
          ...session,
          created_by_name: creator?.display_name || creator?.full_name || null,
          counts: {
            total: enrichedRecords.length,
            present,
            absent,
            leave,
          },
        },
        records: enrichedRecords,
      });
    }
  );

  // Protected: Submit Friday attendance (creates attendance_sessions + attendance_records)
  app.post(
    '/api/teacher/attendance/submit',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const supabase = requireSupabase(res);
      const teacher = req.teacher;
      if (!supabase || !teacher) return;

      const body = req.body ?? {};
      const attendanceDate =
        typeof body.attendance_date === 'string' ? body.attendance_date.trim() : '';
      const rawRecords = body.records;

      if (!isValidFridayDate(attendanceDate)) {
        res.status(400).json({
          error: 'শুধুমাত্র নির্ধারিত শুক্রবারের তারিখে (YYYY-MM-DD) হাজিরা জমা দেওয়া যাবে।',
        });
        return;
      }

      if (!rawRecords || typeof rawRecords !== 'object' || Array.isArray(rawRecords)) {
        res.status(400).json({ error: 'হাজিরার তথ্য সঠিক ফরম্যাটে পাঠানো হয়নি।' });
        return;
      }

      // Check duplicate session for same school_id and attendance_date
      const [{ data: existingSession, error: dupErr }, deletedSessionIds] = await Promise.all([
        supabase
          .from('attendance_sessions')
          .select('id')
          .eq('school_id', teacher.school_id)
          .eq('attendance_date', attendanceDate)
          .maybeSingle(),
        getDeletedSessionIdSet(supabase, teacher.school_id),
      ]);

      if (dupErr) {
        res.status(500).json({ error: 'পূর্বের হাজিরা যাচাই করতে সমস্যা হয়েছে।' });
        return;
      }

      if (existingSession) {
        if (deletedSessionIds.has(existingSession.id)) {
          res.status(409).json({
            error:
              'এই তারিখের হাজিরা ইতিমধ্যে পোর্টাল থেকে মুছে ফেলা হয়েছে। পুনরায় জমা দেওয়া যাবে না।',
            code: 'TEACHER_DELETED_SESSION',
          });
          return;
        }
        res.status(409).json({
          error: 'এই শুক্রবারের তারিখে ইতিমধ্যে হাজিরা জমা দেওয়া হয়েছে। ডুপ্লিকেট সেশন তৈরি করা যাবে না।',
          code: 'DUPLICATE_SESSION',
        });
        return;
      }

      // Fetch authoritative student list strictly for teacher.school_id
      const { data: students, error: studentErr } = await supabase
        .from('school_students')
        .select('id')
        .eq('school_id', teacher.school_id);

      if (studentErr) {
        res.status(500).json({ error: 'শিক্ষার্থীদের তথ্য যাচাই করতে ব্যর্থ হয়েছে।' });
        return;
      }

      if (!students || students.length === 0) {
        res.status(400).json({ error: 'এই স্কুলে কোনো নিবন্ধিত শিক্ষার্থী পাওয়া যায়নি।' });
        return;
      }

      const recordMap = rawRecords as Record<string, unknown>;
      const validatedEntries: { student_id: string; attendance_status: AttendanceStatus }[] = [];

      for (const s of students) {
        const sid = String(s.id);
        const status = recordMap[sid];
        if (!isValidAttendanceStatus(status)) {
          res.status(400).json({
            error: 'সকল শিক্ষার্থীর হাজিরা (Present, Absent বা Leave) নির্বাচন করা বাধ্যতামূলক।',
          });
          return;
        }
        validatedEntries.push({
          student_id: sid,
          attendance_status: status,
        });
      }

      // Step 1: Create attendance_sessions row
      const { data: createdSession, error: createSessionErr } = await supabase
        .from('attendance_sessions')
        .insert({
          school_id: teacher.school_id,
          union_id: teacher.union_id,
          attendance_date: attendanceDate,
          created_by: teacher.id,
          status: 'submitted',
        })
        .select('id, school_id, union_id, attendance_date, created_by, status, created_at')
        .single();

      if (createSessionErr || !createdSession) {
        if (createSessionErr?.code === '23505') {
          res.status(409).json({
            error: 'এই শুক্রবারের তারিখে ইতিমধ্যে হাজিরা জমা দেওয়া হয়েছে।',
            code: 'DUPLICATE_SESSION',
          });
          return;
        }
        res.status(500).json({ error: 'হাজিরা সেশন তৈরি করতে ব্যর্থ হয়েছে।' });
        return;
      }

      // Step 2: Insert attendance_records rows
      const recordsToInsert = validatedEntries.map((entry) => ({
        session_id: createdSession.id,
        student_id: entry.student_id,
        teacher_id: teacher.id,
        attendance_status: entry.attendance_status,
      }));

      const { error: insertRecErr } = await supabase
        .from('attendance_records')
        .insert(recordsToInsert);

      if (insertRecErr) {
        await supabase.from('attendance_sessions').delete().eq('id', createdSession.id);
        res.status(500).json({ error: 'শিক্ষার্থীদের হাজিরা সংরক্ষণ করতে ব্যর্থ হয়েছে।' });
        return;
      }

      let present = 0;
      let absent = 0;
      let leave = 0;
      for (const e of validatedEntries) {
        if (e.attendance_status === 'present') present++;
        else if (e.attendance_status === 'absent') absent++;
        else leave++;
      }

      res.status(201).json({
        ok: true,
        message: 'হাজিরা সফলভাবে সংরক্ষণ করা হয়েছে।',
        session: {
          ...createdSession,
          created_by_name: teacher.display_name || teacher.full_name,
          counts: {
            total: validatedEntries.length,
            present,
            absent,
            leave,
          },
        },
      });
    }
  );

  // Protected: Attendance History (with optional YYYY-MM month filter)
  app.get(
    '/api/teacher/attendance/history',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const supabase = requireSupabase(res);
      const teacher = req.teacher;
      if (!supabase || !teacher) return;

      const monthParam = typeof req.query.month === 'string' ? req.query.month.trim() : '';
      let query = supabase
        .from('attendance_sessions')
        .select('id, school_id, union_id, attendance_date, created_by, status, created_at')
        .eq('school_id', teacher.school_id)
        .order('attendance_date', { ascending: false });

      if (/^\d{4}-\d{2}$/.test(monthParam)) {
        const [yStr, mStr] = monthParam.split('-');
        const year = Number(yStr);
        const month = Number(mStr);
        if (month >= 1 && month <= 12) {
          const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
          const startDate = `${yStr}-${mStr}-01`;
          const endDate = `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
          query = query.gte('attendance_date', startDate).lte('attendance_date', endDate);
        }
      }

      const [{ data: sessions, error }, deletedSessionIds] = await Promise.all([
        query.limit(200),
        getDeletedSessionIdSet(supabase, teacher.school_id),
      ]);
      if (error) {
        res.status(500).json({ error: 'হাজিরার ইতিহাস লোড করতে ব্যর্থ হয়েছে।' });
        return;
      }

      const sessionList = (sessions ?? []).filter((s) => !deletedSessionIds.has(s.id));
      const sessionIds = sessionList.map((s) => s.id);
      const creatorIds = Array.from(new Set(sessionList.map((s) => s.created_by).filter(Boolean)));

      const [recordsRes, teachersRes] = await Promise.all([
        sessionIds.length > 0
          ? supabase
              .from('attendance_records')
              .select('session_id, attendance_status')
              .in('session_id', sessionIds)
          : Promise.resolve({ data: [], error: null }),
        creatorIds.length > 0
          ? supabase
              .from('attendance_teachers')
              .select('id, full_name, display_name')
              .in('id', creatorIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (recordsRes.error) {
        res.status(500).json({ error: 'হাজিরার রেকর্ড লোড করতে ব্যর্থ হয়েছে।' });
        return;
      }

      const countsMap = new Map<
        string,
        { total: number; present: number; absent: number; leave: number }
      >();
      for (const rec of recordsRes.data ?? []) {
        const entry = countsMap.get(rec.session_id) ?? {
          total: 0,
          present: 0,
          absent: 0,
          leave: 0,
        };
        entry.total++;
        if (rec.attendance_status === 'present') entry.present++;
        else if (rec.attendance_status === 'absent') entry.absent++;
        else if (rec.attendance_status === 'leave') entry.leave++;
        countsMap.set(rec.session_id, entry);
      }

      const teacherNameMap = new Map<string, string>();
      for (const t of teachersRes.data ?? []) {
        teacherNameMap.set(t.id, t.display_name || t.full_name);
      }

      const result: AttendanceSessionSummary[] = sessionList.map((s) => ({
        id: s.id,
        school_id: s.school_id,
        union_id: s.union_id,
        attendance_date: s.attendance_date,
        created_by: s.created_by,
        created_by_name: teacherNameMap.get(s.created_by) ?? null,
        status: s.status,
        created_at: s.created_at,
        counts: countsMap.get(s.id) ?? { total: 0, present: 0, absent: 0, leave: 0 },
      }));

      res.json({ sessions: result });
    }
  );

  // Protected: Single session detail (strictly scoped to req.teacher.school_id)
  app.get(
    '/api/teacher/attendance/history/:sessionId',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const supabase = requireSupabase(res);
      const teacher = req.teacher;
      if (!supabase || !teacher) return;

      const sessionId = req.params.sessionId?.trim();
      if (!sessionId) {
        res.status(400).json({ error: 'সেশন আইডি পাওয়া যায়নি।' });
        return;
      }

      const [{ data: session, error }, deletedSessionIds] = await Promise.all([
        supabase
          .from('attendance_sessions')
          .select('id, school_id, union_id, attendance_date, created_by, status, created_at')
          .eq('id', sessionId)
          .eq('school_id', teacher.school_id)
          .maybeSingle(),
        getDeletedSessionIdSet(supabase, teacher.school_id),
      ]);

      if (error) {
        res.status(500).json({ error: 'সেশনের তথ্য লোড করতে সমস্যা হয়েছে।' });
        return;
      }

      if (!session || deletedSessionIds.has(session.id)) {
        res.status(404).json({ error: 'হাজিরা সেশন খুঁজে পাওয়া যায়নি বা দেখার অনুমতি নেই।' });
        return;
      }

      const [{ data: records, error: recErr }, { data: students }, { data: creator }] =
        await Promise.all([
          supabase
            .from('attendance_records')
            .select('id, session_id, student_id, teacher_id, attendance_status, created_at')
            .eq('session_id', session.id),
          supabase
            .from('school_students')
            .select('id, name, class_name, guardian_phone, photo_url')
            .eq('school_id', teacher.school_id),
          supabase
            .from('attendance_teachers')
            .select('full_name, display_name')
            .eq('id', session.created_by)
            .maybeSingle(),
        ]);

      if (recErr) {
        res.status(500).json({ error: 'হাজিরার বিস্তারিত তালিকা লোড করতে ব্যর্থ হয়েছে।' });
        return;
      }

      const studentMap = new Map((students ?? []).map((s) => [String(s.id), s]));

      let present = 0;
      let absent = 0;
      let leave = 0;

      const enriched = (records ?? []).map((r) => {
        if (r.attendance_status === 'present') present++;
        else if (r.attendance_status === 'absent') absent++;
        else if (r.attendance_status === 'leave') leave++;
        const st = studentMap.get(String(r.student_id));
        return {
          ...r,
          student_id: String(r.student_id),
          student_name: st?.name ?? `শিক্ষার্থী #${r.student_id}`,
          guardian_phone: st?.guardian_phone ?? null,
          photo_url: st?.photo_url ?? null,
          class_name: st?.class_name ?? null,
        };
      });

      enriched.sort((a, b) => a.student_name.localeCompare(b.student_name, 'bn'));

      res.json({
        session: {
          ...session,
          created_by_name: creator?.display_name || creator?.full_name || null,
          counts: {
            total: enriched.length,
            present,
            absent,
            leave,
          },
        },
        records: enriched,
      });
    }
  );

  // Protected: Soft-delete a full month's attendance from teacher portal view
  // Preserves attendance_sessions and attendance_records intact in Supabase for the Main Admin Panel
  app.delete(
    '/api/teacher/attendance/month',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const supabase = requireSupabase(res);
      const teacher = req.teacher;
      if (!supabase || !teacher) return;

      const rawMonth =
        typeof req.query.month === 'string'
          ? req.query.month
          : typeof req.body?.month === 'string'
          ? req.body.month
          : '';

      const parsed = parseYearMonth(rawMonth);
      if (!parsed) {
        res.status(400).json({ error: 'অনুগ্রহ করে সঠিক মাস (YYYY-MM) নির্বাচন করুন।' });
        return;
      }

      const [{ data: sessions, error }, deletedSessionIds] = await Promise.all([
        supabase
          .from('attendance_sessions')
          .select('id, attendance_date')
          .eq('school_id', teacher.school_id)
          .gte('attendance_date', parsed.startDate)
          .lte('attendance_date', parsed.endDate),
        getDeletedSessionIdSet(supabase, teacher.school_id),
      ]);

      if (error) {
        res.status(500).json({ error: 'মাসের হাজিরা তথ্য যাচাই করতে সমস্যা হয়েছে।' });
        return;
      }

      const activeSessions = (sessions ?? []).filter((s) => !deletedSessionIds.has(s.id));
      if (activeSessions.length === 0) {
        res.status(404).json({
          error: `${parsed.labelBn} মাসে মুছে ফেলার মতো কোনো হাজিরা সেশন পাওয়া যায়নি।`,
        });
        return;
      }

      try {
        await markSessionsDeletedByTeacher(supabase, teacher.school_id, teacher.id, activeSessions);
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error ? err.message : 'মাসের হাজিরা মুছে ফেলতে সমস্যা হয়েছে।',
        });
        return;
      }

      res.json({
        ok: true,
        month: parsed.monthKey,
        deletedCount: activeSessions.length,
        message: `${parsed.labelBn} মাসের ${toBengaliNumber(
          activeSessions.length
        )}টি হাজিরা আপনার পোর্টাল থেকে মুছে ফেলা হয়েছে।`,
      });
    }
  );

  return app;
}
