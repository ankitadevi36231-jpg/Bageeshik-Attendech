import type {
  AttendanceSessionSummary,
  AttendanceStatus,
  DashboardOverviewData,
  SchoolStudentRow,
  TeacherProfile,
} from '../shared/types.ts';
import { ApiError, apiRequest } from './api.ts';

export interface OfflineAttendanceQueueItem {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  attendanceDate: string;
  records: Record<string, AttendanceStatus>;
  counts: {
    total: number;
    present: number;
    absent: number;
    leave: number;
  };
  queuedAt: string;
  status: 'pending' | 'syncing' | 'failed';
  lastError?: string;
}

const DB_NAME = 'bagishik_offline_db';
const STORE_NAME = 'kv_store';
const QUEUE_KEY = 'bagishik_attendance_queue_v1';
const TEACHER_PROFILE_KEY = 'bagishik_cached_teacher_v1';
const STUDENTS_KEY_PREFIX = 'bagishik_cached_students_v1_';
const DASHBOARD_KEY_PREFIX = 'bagishik_cached_dashboard_v1_';
const HISTORY_KEY_PREFIX = 'bagishik_cached_history_v1_';

export function makeQueueItemId(schoolId: string, attendanceDate: string): string {
  return `${schoolId}:${attendanceDate}`;
}

export function upsertQueuedAttendance(
  queue: readonly OfflineAttendanceQueueItem[],
  item: OfflineAttendanceQueueItem
): OfflineAttendanceQueueItem[] {
  const next = queue.filter(
    (entry) => !(entry.schoolId === item.schoolId && entry.attendanceDate === item.attendanceDate)
  );
  next.push(item);
  next.sort((a, b) => a.attendanceDate.localeCompare(b.attendanceDate));
  return next;
}

export function removeQueuedAttendance(
  queue: readonly OfflineAttendanceQueueItem[],
  schoolId: string,
  attendanceDate: string
): OfflineAttendanceQueueItem[] {
  return queue.filter(
    (entry) => !(entry.schoolId === schoolId && entry.attendanceDate === attendanceDate)
  );
}

export function getQueuedAttendanceForDate(
  queue: readonly OfflineAttendanceQueueItem[],
  schoolId: string,
  attendanceDate: string
): OfflineAttendanceQueueItem | null {
  return (
    queue.find(
      (entry) => entry.schoolId === schoolId && entry.attendanceDate === attendanceDate
    ) ?? null
  );
}

export function getQueuedItemsForSchool(
  queue: readonly OfflineAttendanceQueueItem[],
  schoolId: string
): OfflineAttendanceQueueItem[] {
  return queue.filter((entry) => entry.schoolId === schoolId);
}

export function isNetworkFailureError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (err instanceof ApiError) {
    return err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  if (err instanceof TypeError) {
    return true;
  }
  if (
    err instanceof Error &&
    /failed to fetch|load failed|networkerror|network request failed|offline/i.test(err.message)
  ) {
    return true;
  }
  return false;
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (db) {
    const val = await new Promise<T | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (val !== null) return val;
  }

  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

async function idbRemove(key: string): Promise<void> {
  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export async function loadOfflineAttendanceQueue(): Promise<OfflineAttendanceQueueItem[]> {
  const stored = await idbGet<OfflineAttendanceQueueItem[]>(QUEUE_KEY);
  return Array.isArray(stored) ? stored : [];
}

export async function saveOfflineAttendanceQueue(
  queue: readonly OfflineAttendanceQueueItem[]
): Promise<void> {
  await idbSet(QUEUE_KEY, [...queue]);
}

export async function enqueueOfflineAttendance(
  item: OfflineAttendanceQueueItem
): Promise<OfflineAttendanceQueueItem[]> {
  const current = await loadOfflineAttendanceQueue();
  const updated = upsertQueuedAttendance(current, item);
  await saveOfflineAttendanceQueue(updated);
  return updated;
}

export async function saveCachedTeacherProfile(teacher: TeacherProfile): Promise<void> {
  await idbSet(TEACHER_PROFILE_KEY, teacher);
}

export async function loadCachedTeacherProfile(): Promise<TeacherProfile | null> {
  return idbGet<TeacherProfile>(TEACHER_PROFILE_KEY);
}

export async function clearCachedTeacherProfile(): Promise<void> {
  await idbRemove(TEACHER_PROFILE_KEY);
}

export async function saveCachedStudents(
  schoolId: string,
  students: SchoolStudentRow[]
): Promise<void> {
  await idbSet(`${STUDENTS_KEY_PREFIX}${schoolId}`, students);
}

export async function loadCachedStudents(schoolId: string): Promise<SchoolStudentRow[] | null> {
  return idbGet<SchoolStudentRow[]>(`${STUDENTS_KEY_PREFIX}${schoolId}`);
}

export async function saveCachedDashboard(
  schoolId: string,
  data: DashboardOverviewData
): Promise<void> {
  await idbSet(`${DASHBOARD_KEY_PREFIX}${schoolId}`, data);
}

export async function loadCachedDashboard(schoolId: string): Promise<DashboardOverviewData | null> {
  return idbGet<DashboardOverviewData>(`${DASHBOARD_KEY_PREFIX}${schoolId}`);
}

export async function saveCachedHistory(
  schoolId: string,
  monthKey: string,
  sessions: AttendanceSessionSummary[]
): Promise<void> {
  const key = `${HISTORY_KEY_PREFIX}${schoolId}_${monthKey || 'all'}`;
  await idbSet(key, sessions);
}

export async function loadCachedHistory(
  schoolId: string,
  monthKey: string
): Promise<AttendanceSessionSummary[] | null> {
  const key = `${HISTORY_KEY_PREFIX}${schoolId}_${monthKey || 'all'}`;
  return idbGet<AttendanceSessionSummary[]>(key);
}

export interface OfflineSyncResult {
  syncedDates: string[];
  skippedDates: string[];
  authRequired: boolean;
  remainingCount: number;
  queue: OfflineAttendanceQueueItem[];
}

export async function syncOfflineAttendanceQueue(
  schoolId: string
): Promise<OfflineSyncResult> {
  let queue = await loadOfflineAttendanceQueue();
  const schoolItems = getQueuedItemsForSchool(queue, schoolId);
  const syncedDates: string[] = [];
  const skippedDates: string[] = [];
  let authRequired = false;

  if (schoolItems.length === 0) {
    return {
      syncedDates,
      skippedDates,
      authRequired,
      remainingCount: 0,
      queue,
    };
  }

  for (const item of schoolItems) {
    try {
      await apiRequest('/api/teacher/attendance/submit', {
        method: 'POST',
        body: JSON.stringify({
          attendance_date: item.attendanceDate,
          records: item.records,
        }),
      });
      queue = removeQueuedAttendance(queue, item.schoolId, item.attendanceDate);
      syncedDates.push(item.attendanceDate);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'DUPLICATE_SESSION' || err.code === 'TEACHER_DELETED_SESSION') {
          queue = removeQueuedAttendance(queue, item.schoolId, item.attendanceDate);
          skippedDates.push(item.attendanceDate);
          continue;
        }
        if (err.status === 401 || err.status === 403) {
          authRequired = true;
          queue = upsertQueuedAttendance(queue, {
            ...item,
            status: 'failed',
            lastError: 'সেশনের মেয়াদ শেষ — পুনরায় লগইন করলে স্বয়ংক্রিয়ভাবে জমা হবে।',
          });
          break;
        }
        queue = upsertQueuedAttendance(queue, {
          ...item,
          status: 'failed',
          lastError: err.message,
        });
      } else {
        // Network dropped mid-sync: stop cleanly and retry when back online
        queue = upsertQueuedAttendance(queue, {
          ...item,
          status: 'pending',
        });
        break;
      }
    }
  }

  await saveOfflineAttendanceQueue(queue);
  return {
    syncedDates,
    skippedDates,
    authRequired,
    remainingCount: getQueuedItemsForSchool(queue, schoolId).length,
    queue,
  };
}
