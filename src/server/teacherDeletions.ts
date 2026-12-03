import type { SupabaseClient } from '@supabase/supabase-js';

const ARCHIVE_BUCKET = 'bagishik-teacher-state';

export interface TeacherDeletedSessionEntry {
  sessionId: string;
  attendanceDate: string;
  deletedAt: string;
  deletedBy: string;
}

interface SchoolDeletedArchivePayload {
  deletedSessions: TeacherDeletedSessionEntry[];
}

function getSchoolArchivePath(schoolId: string): string {
  const safeId = schoolId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `deleted-sessions/${safeId}.json`;
}

async function ensureArchiveBucket(supabase: SupabaseClient): Promise<void> {
  const { error: getErr } = await supabase.storage.getBucket(ARCHIVE_BUCKET);
  if (!getErr) return;

  const { error: createErr } = await supabase.storage.createBucket(ARCHIVE_BUCKET, {
    public: false,
    allowedMimeTypes: ['application/json'],
  });
  if (createErr && !/already exists/i.test(createErr.message)) {
    throw new Error(`স্টোরেজ বাকেট প্রস্তুত করা যায়নি: ${createErr.message}`);
  }
}

export async function readDeletedSessionsForSchool(
  supabase: SupabaseClient,
  schoolId: string
): Promise<TeacherDeletedSessionEntry[]> {
  const path = getSchoolArchivePath(schoolId);
  const { data, error } = await supabase.storage.from(ARCHIVE_BUCKET).download(path);

  if (error || !data) {
    return [];
  }

  try {
    const rawText = await data.text();
    const parsed = JSON.parse(rawText) as Partial<SchoolDeletedArchivePayload>;
    if (!Array.isArray(parsed.deletedSessions)) {
      return [];
    }
    return parsed.deletedSessions.filter(
      (entry): entry is TeacherDeletedSessionEntry =>
        Boolean(
          entry &&
            typeof entry.sessionId === 'string' &&
            typeof entry.attendanceDate === 'string' &&
            typeof entry.deletedAt === 'string' &&
            typeof entry.deletedBy === 'string'
        )
    );
  } catch {
    return [];
  }
}

export async function getDeletedSessionIdSet(
  supabase: SupabaseClient,
  schoolId: string
): Promise<Set<string>> {
  const entries = await readDeletedSessionsForSchool(supabase, schoolId);
  return new Set(entries.map((entry) => entry.sessionId));
}

export async function markSessionsDeletedByTeacher(
  supabase: SupabaseClient,
  schoolId: string,
  teacherId: string,
  sessionsToMark: { id: string; attendance_date: string }[]
): Promise<void> {
  if (sessionsToMark.length === 0) return;

  await ensureArchiveBucket(supabase);
  const existing = await readDeletedSessionsForSchool(supabase, schoolId);

  const bySessionId = new Map<string, TeacherDeletedSessionEntry>();
  for (const entry of existing) {
    bySessionId.set(entry.sessionId, entry);
  }

  const nowIso = new Date().toISOString();
  for (const sess of sessionsToMark) {
    bySessionId.set(sess.id, {
      sessionId: sess.id,
      attendanceDate: sess.attendance_date,
      deletedAt: nowIso,
      deletedBy: teacherId,
    });
  }

  const payload: SchoolDeletedArchivePayload = {
    deletedSessions: Array.from(bySessionId.values()),
  };

  const path = getSchoolArchivePath(schoolId);
  const { error } = await supabase.storage
    .from(ARCHIVE_BUCKET)
    .upload(path, Buffer.from(JSON.stringify(payload), 'utf8'), {
      contentType: 'application/json',
      upsert: true,
    });

  if (error) {
    throw new Error(`মুছে ফেলার তথ্য সংরক্ষণ করতে ব্যর্থ হয়েছে: ${error.message}`);
  }
}
