export type AttendanceStatus = 'present' | 'absent' | 'leave';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface UnionRow {
  id: string;
  serial_no: number | null;
  name: string;
  logo_url: string | null;
  is_claimed: boolean | null;
  is_blocked: boolean;
}

export interface UnionSchoolRow {
  id: string;
  union_id: string;
  school_name: string;
  teacher_one: string | null;
  teacher_two: string | null;
  address: string | null;
}

export interface SchoolStudentRow {
  id: string;
  union_id: string;
  school_id: string;
  name: string;
  class_name: string | null;
  guardian_phone: string | null;
  photo_url: string | null;
}

export interface TeacherProfile {
  id: string;
  full_name: string;
  display_name: string | null;
  phone_number: string;
  gender: string | null;
  blood_group: string | null;
  union_id: string;
  school_id: string;
  approval_status: ApprovalStatus;
  created_at: string;
  school_name: string;
  school_address: string | null;
  union_name: string;
  union_logo_url: string | null;
}

export interface FridayDateInfo {
  dateStr: string;
  dayOfMonth: number;
  weekIndex: number;
  labelBn: string;
  shortLabelBn: string;
}

export interface AttendanceSummaryCounts {
  total: number;
  present: number;
  absent: number;
  leave: number;
  unmarked: number;
  isComplete: boolean;
}

export interface AttendanceSessionSummary {
  id: string;
  school_id: string;
  union_id: string;
  attendance_date: string;
  created_by: string;
  created_by_name: string | null;
  status: string;
  created_at: string;
  counts: {
    total: number;
    present: number;
    absent: number;
    leave: number;
  };
}

export interface AttendanceRecordItem {
  id: string;
  session_id: string;
  student_id: string;
  teacher_id: string;
  attendance_status: AttendanceStatus;
  created_at: string;
  student_name?: string;
  guardian_phone?: string | null;
  photo_url?: string | null;
  class_name?: string | null;
}

export interface DashboardOverviewData {
  totalStudents: number;
  latestFriday: string;
  latestFridaySubmitted: boolean;
  latestFridaySession: AttendanceSessionSummary | null;
  recentSessions: AttendanceSessionSummary[];
  monthlySummary: {
    monthKey: string;
    monthLabelBn: string;
    totalFridays: number;
    submittedSessions: number;
    totalPresent: number;
    totalAbsent: number;
    totalLeave: number;
    averageAttendanceRate: number;
  };
}
