import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getQueuedAttendanceForDate,
  getQueuedItemsForSchool,
  makeQueueItemId,
  removeQueuedAttendance,
  upsertQueuedAttendance,
  type OfflineAttendanceQueueItem,
} from './offlineAttendance.ts';

function makeItem(schoolId: string, attendanceDate: string): OfflineAttendanceQueueItem {
  return {
    id: makeQueueItemId(schoolId, attendanceDate),
    schoolId,
    teacherId: 't1',
    teacherName: 'অনিন্দ্য দাশ',
    attendanceDate,
    records: { s1: 'present', s2: 'absent' },
    counts: { total: 2, present: 1, absent: 1, leave: 0 },
    queuedAt: '2026-12-04T09:00:00.000Z',
    status: 'pending',
  };
}

test('upsertQueuedAttendance adds, deduplicates by school+date, and sorts by date', () => {
  let queue: OfflineAttendanceQueueItem[] = [];
  queue = upsertQueuedAttendance(queue, makeItem('sch-1', '2026-12-11'));
  queue = upsertQueuedAttendance(queue, makeItem('sch-1', '2026-12-04'));
  queue = upsertQueuedAttendance(queue, makeItem('sch-2', '2026-12-04'));

  assert.equal(queue.length, 3);
  assert.deepEqual(
    getQueuedItemsForSchool(queue, 'sch-1').map((i) => i.attendanceDate),
    ['2026-12-04', '2026-12-11']
  );

  // Updating existing school+date replaces instead of duplicating
  const updated = {
    ...makeItem('sch-1', '2026-12-04'),
    counts: { total: 2, present: 2, absent: 0, leave: 0 },
  };
  queue = upsertQueuedAttendance(queue, updated);
  assert.equal(queue.length, 3);
  assert.equal(getQueuedAttendanceForDate(queue, 'sch-1', '2026-12-04')?.counts.present, 2);
});

test('removeQueuedAttendance removes only matching school and date', () => {
  let queue: OfflineAttendanceQueueItem[] = [
    makeItem('sch-1', '2026-12-04'),
    makeItem('sch-1', '2026-12-11'),
    makeItem('sch-2', '2026-12-04'),
  ];

  queue = removeQueuedAttendance(queue, 'sch-1', '2026-12-04');
  assert.equal(queue.length, 2);
  assert.equal(getQueuedAttendanceForDate(queue, 'sch-1', '2026-12-04'), null);
  assert.ok(getQueuedAttendanceForDate(queue, 'sch-2', '2026-12-04'));
});
