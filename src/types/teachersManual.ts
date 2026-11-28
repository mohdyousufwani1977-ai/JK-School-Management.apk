export type TeachersManualSectionId =
  | 'daily_diary'
  | 'daily_attendance'
  | 'lesson_plans'
  | 'subject_records'
  | 'student_progress'
  | 'homework_assignments'
  | 'school_activities'
  | 'monthly_reports'
  | 'inspection_records'
  | 'leave_records';

export interface TeachersManualSectionMeta {
  id: TeachersManualSectionId;
  title: string;
  shortTitle: string;
  description: string;
  defaultStatus: string;
  linkedTab?: 'ai-smart-edu' | 'digital-staff-attendance' | 'lesson-plan-generator' | 'teacher-leave';
  linkedTabLabel?: string;
}

export const TEACHERS_MANUAL_SECTIONS: TeachersManualSectionMeta[] = [
  {
    id: 'daily_diary',
    title: 'Daily Teaching Diary',
    shortTitle: 'Teaching Diary',
    description: 'Daily classroom periods taught, topics covered, teaching aids used, and teacher observations.',
    defaultStatus: 'Completed',
    linkedTab: 'ai-smart-edu',
    linkedTabLabel: 'Open AI Daily Diary',
  },
  {
    id: 'daily_attendance',
    title: 'Teacher Daily Attendance Record',
    shortTitle: 'Daily Attendance',
    description: 'Daily check-in, check-out, arrival/departure timings, and face-verified presence logs.',
    defaultStatus: 'Verified',
    linkedTab: 'digital-staff-attendance',
    linkedTabLabel: 'Open Face Attendance',
  },
  {
    id: 'lesson_plans',
    title: 'Lesson Plans',
    shortTitle: 'Lesson Plans',
    description: 'Unit objectives, teaching methodology, TLM, classroom activities, and learning outcomes.',
    defaultStatus: 'Approved',
    linkedTab: 'lesson-plan-generator',
    linkedTabLabel: 'Open Lesson Plan Studio',
  },
  {
    id: 'subject_records',
    title: 'Subject-Wise Teaching Records',
    shortTitle: 'Subject Records',
    description: 'Syllabus progress by subject, chapter completion dates, and remedial coverage.',
    defaultStatus: 'On Track',
  },
  {
    id: 'student_progress',
    title: 'Class-Wise Student Progress',
    shortTitle: 'Student Progress',
    description: 'Formative assessments, class averages, learning gaps, and individual follow-up notes.',
    defaultStatus: 'Reviewed',
  },
  {
    id: 'homework_assignments',
    title: 'Homework & Assignments',
    shortTitle: 'Homework',
    description: 'Daily/weekly homework assigned, submission tracking, and checking remarks.',
    defaultStatus: 'Assigned',
  },
  {
    id: 'school_activities',
    title: 'School Activities & Events',
    shortTitle: 'School Activities',
    description: 'Morning assembly, SMC meetings, PTM, cultural programmes, sports, and eco-club drives.',
    defaultStatus: 'Conducted',
  },
  {
    id: 'monthly_reports',
    title: 'Monthly Teaching Reports',
    shortTitle: 'Monthly Reports',
    description: 'Month-end consolidation of working days, syllabus milestones, and Headmaster verification.',
    defaultStatus: 'Submitted',
  },
  {
    id: 'inspection_records',
    title: 'Inspection Records',
    shortTitle: 'Inspections',
    description: 'ZEO / CEO / DIET inspection visit notes, compliance actions, and officer remarks.',
    defaultStatus: 'Logged',
  },
  {
    id: 'leave_records',
    title: 'Leave Records',
    shortTitle: 'Leave Records',
    description: 'Casual, Medical, Earned, and Official Duty leave entries with sanction references.',
    defaultStatus: 'Recorded',
    linkedTab: 'teacher-leave',
    linkedTabLabel: 'Open Leave Portal',
  },
];

export interface TeachersManualEntry {
  id: string;
  section: TeachersManualSectionId;
  date: string; // YYYY-MM-DD
  teacherId: string;
  teacherName: string;
  className: string;
  subject: string;
  title: string;
  details: string;
  remarks: string;
  status: string;
  schoolId: string;
  schoolName: string;
  academicSession: string;
  updatedAt: string;
  pendingOfflineSync?: boolean;
}

export type JkHolidayCategory = 'Gazetted' | 'Local' | 'School' | 'Event';
export type JkHolidayRegion = 'J&K UT' | 'Kashmir Province' | 'Jammu Province' | 'School';

export interface JkHolidayItem {
  id: string;
  year: number;
  date: string; // YYYY-MM-DD
  name: string;
  category: JkHolidayCategory;
  region: JkHolidayRegion;
  description: string;
  createdBy: string;
  updatedAt: string;
}

export interface MultiSchoolProfile {
  id: string;
  name: string;
  udiseCode: string;
  zone: string;
  district: string;
  academicSession: string;
  principalName: string;
  updatedAt: string;
}

export interface TeachersManualStatePayload {
  holidays: JkHolidayItem[];
  manualRecords: TeachersManualEntry[];
  schools: MultiSchoolProfile[];
  updatedAt: string;
}

export interface TeachersManualOfflineMutation {
  id: string;
  kind: 'upsert_record' | 'delete_record' | 'upsert_holiday' | 'delete_holiday';
  payload: Record<string, unknown>;
  queuedAt: string;
}
