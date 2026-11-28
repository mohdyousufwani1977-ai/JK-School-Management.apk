import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const TEACHERS_MANUAL_STORE_PATH = path.resolve(process.cwd(), '.teachers-manual-store.json');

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

export type JkHolidayCategory = 'Gazetted' | 'Local' | 'School' | 'Event';
export type JkHolidayRegion = 'J&K UT' | 'Kashmir Province' | 'Jammu Province' | 'School';

export interface JkHolidayItem {
  id: string;
  year: number;
  date: string;
  name: string;
  category: JkHolidayCategory;
  region: JkHolidayRegion;
  description: string;
  createdBy: string;
  updatedAt: string;
}

export interface TeachersManualEntry {
  id: string;
  section: TeachersManualSectionId;
  date: string;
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

interface TeachersManualStore {
  holidays: JkHolidayItem[];
  manualRecords: TeachersManualEntry[];
  schools: MultiSchoolProfile[];
  updatedAt: string;
}

const ALLOWED_SECTIONS = new Set<TeachersManualSectionId>([
  'daily_diary',
  'daily_attendance',
  'lesson_plans',
  'subject_records',
  'student_progress',
  'homework_assignments',
  'school_activities',
  'monthly_reports',
  'inspection_records',
  'leave_records',
]);

const ALLOWED_HOLIDAY_CATEGORIES = new Set<JkHolidayCategory>([
  'Gazetted',
  'Local',
  'School',
  'Event',
]);

const ALLOWED_REGIONS = new Set<JkHolidayRegion>([
  'J&K UT',
  'Kashmir Province',
  'Jammu Province',
  'School',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanText(value: unknown, maxLen: number, fallback = ''): string {
  const s = String(value ?? '').replace(/\u0000/g, '').trim();
  return s ? s.slice(0, maxLen) : fallback;
}

function buildDefaultJkHolidays(): JkHolidayItem[] {
  const now = new Date().toISOString();
  const seed: Array<Omit<JkHolidayItem, 'id' | 'createdBy' | 'updatedAt'>> = [
    // 2026 Jammu & Kashmir Gazetted Holidays
    { year: 2026, date: '2026-01-03', name: 'Birthday of Guru Gobind Singh Ji', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-01-26', name: 'Republic Day', category: 'Gazetted', region: 'J&K UT', description: 'National Gazetted Holiday — Flag hoisting & assembly' },
    { year: 2026, date: '2026-02-15', name: 'Mahashivratri (Herath)', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-03-04', name: 'Holi', category: 'Local', region: 'Jammu Province', description: 'Provincial Holiday (Jammu Province)' },
    { year: 2026, date: '2026-03-20', name: 'Jumat-ul-Vida', category: 'Gazetted', region: 'J&K UT', description: 'Subject to appearance of moon' },
    { year: 2026, date: '2026-03-21', name: 'Nauroz / Eid-ul-Fitr', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday (Subject to appearance of moon)' },
    { year: 2026, date: '2026-03-27', name: 'Ram Navami', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-04-03', name: 'Good Friday', category: 'Local', region: 'J&K UT', description: 'Restricted / Provincial observance' },
    { year: 2026, date: '2026-04-14', name: 'Baisakhi & Dr. B.R. Ambedkar Jayanti', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-05-01', name: 'Buddha Purnima', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-05-27', name: 'Eid-ul-Adha (Eid-uz-Zuha)', category: 'Gazetted', region: 'J&K UT', description: 'Subject to appearance of moon' },
    { year: 2026, date: '2026-05-28', name: 'Eid-ul-Adha (Day 2)', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-06-22', name: 'Mela Kheer Bhawani', category: 'Local', region: 'Kashmir Province', description: 'Local Holiday — Kashmir Province' },
    { year: 2026, date: '2026-06-26', name: 'Ashoora (Muharram)', category: 'Gazetted', region: 'J&K UT', description: 'Subject to appearance of moon' },
    { year: 2026, date: '2026-07-05', name: 'Guru Hargobind Ji Birthday', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-08-15', name: 'Independence Day', category: 'Gazetted', region: 'J&K UT', description: 'National Gazetted Holiday — School parade & celebration' },
    { year: 2026, date: '2026-08-26', name: 'Eid-i-Milad-un-Nabi (SAW)', category: 'Gazetted', region: 'J&K UT', description: 'Subject to appearance of moon' },
    { year: 2026, date: '2026-09-02', name: 'Friday Following Eid-i-Milad-un-Nabi', category: 'Local', region: 'Kashmir Province', description: 'Provincial Holiday — Kashmir Province' },
    { year: 2026, date: '2026-09-04', name: 'Janmashtami', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-09-23', name: 'Birthday of Maharaja Hari Singh Ji', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-10-02', name: 'Mahatma Gandhi Jayanti', category: 'Gazetted', region: 'J&K UT', description: 'National Gazetted Holiday & Swachhta Drive' },
    { year: 2026, date: '2026-10-07', name: 'Urs Shah-i-Hamdan (RA)', category: 'Local', region: 'Kashmir Province', description: 'Local Holiday — Kashmir Province' },
    { year: 2026, date: '2026-10-20', name: 'Mahanavami / Dussehra', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-10-26', name: 'Accession Day', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-11-02', name: 'Urs Sheikh Noor-ud-Din Wali (RA)', category: 'Local', region: 'Kashmir Province', description: 'Charar-i-Sharief Local Holiday — Kashmir Province' },
    { year: 2026, date: '2026-11-08', name: 'Diwali', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-11-24', name: 'Guru Nanak Dev Ji Birthday', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2026, date: '2026-12-25', name: 'Christmas Day', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    // School Holidays & Special School Events 2026
    { year: 2026, date: '2026-07-01', name: 'Summer Break Begins (School Holiday)', category: 'School', region: 'School', description: 'Directorate of School Education notified summer vacation' },
    { year: 2026, date: '2026-04-22', name: 'Earth Day & Plantation Drive', category: 'Event', region: 'School', description: 'Special School Event — Eco-Club tree plantation' },
    { year: 2026, date: '2026-09-05', name: 'Teachers Day Celebration', category: 'Event', region: 'School', description: 'Special School Event — Student tribute & assembly' },
    { year: 2026, date: '2026-10-15', name: 'Parent-Teacher Meeting (PTM) & SMC Review', category: 'Event', region: 'School', description: 'Special School Event — Mid-term student progress briefing' },
    { year: 2026, date: '2026-11-14', name: 'Children’s Day & Annual Science Exhibition', category: 'Event', region: 'School', description: 'Special School Event — Student innovation showcase' },
    // 2027 Jammu & Kashmir Gazetted & Local Holidays
    { year: 2027, date: '2027-01-26', name: 'Republic Day', category: 'Gazetted', region: 'J&K UT', description: 'National Gazetted Holiday' },
    { year: 2027, date: '2027-03-06', name: 'Mahashivratri (Herath)', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2027, date: '2027-03-10', name: 'Eid-ul-Fitr', category: 'Gazetted', region: 'J&K UT', description: 'Subject to appearance of moon' },
    { year: 2027, date: '2027-03-21', name: 'Nauroz', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2027, date: '2027-04-14', name: 'Baisakhi & Dr. B.R. Ambedkar Jayanti', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2027, date: '2027-05-17', name: 'Eid-ul-Adha (Eid-uz-Zuha)', category: 'Gazetted', region: 'J&K UT', description: 'Subject to appearance of moon' },
    { year: 2027, date: '2027-08-15', name: 'Independence Day', category: 'Gazetted', region: 'J&K UT', description: 'National Gazetted Holiday' },
    { year: 2027, date: '2027-09-05', name: 'Teachers Day Celebration', category: 'Event', region: 'School', description: 'Special School Event' },
    { year: 2027, date: '2027-10-02', name: 'Mahatma Gandhi Jayanti', category: 'Gazetted', region: 'J&K UT', description: 'National Gazetted Holiday' },
    { year: 2027, date: '2027-10-26', name: 'Accession Day', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2027, date: '2027-10-29', name: 'Diwali', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
    { year: 2027, date: '2027-12-25', name: 'Christmas Day', category: 'Gazetted', region: 'J&K UT', description: 'J&K UT Gazetted Holiday' },
  ];

  return seed.map((item, idx) => ({
    ...item,
    id: `jk-hol-${item.year}-${String(idx + 1).padStart(2, '0')}`,
    createdBy: 'J&K Education Calendar',
    updatedAt: now,
  }));
}

function buildDefaultManualRecords(): TeachersManualEntry[] {
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  return [
    {
      id: 'tm-rec-01',
      section: 'daily_diary',
      date: today,
      teacherId: 'T-001',
      teacherName: 'Mohd Yousuf Wani',
      className: 'Class 8',
      subject: 'Science',
      title: 'Crop Production & Soil Preparation',
      details: 'Demonstrated agricultural tools chart and discussed Kharif vs Rabi crops in Jammu & Kashmir.',
      remarks: 'Active participation from 32/34 students; remedial worksheet distributed.',
      status: 'Completed',
      schoolId: 'school-primary-1',
      schoolName: 'Govt. High School',
      academicSession: '2026-2027',
      updatedAt: now,
    },
    {
      id: 'tm-rec-02',
      section: 'subject_records',
      date: today,
      teacherId: 'T-001',
      teacherName: 'Mohd Yousuf Wani',
      className: 'Class 7',
      subject: 'Mathematics',
      title: 'Unit 3 — Fractions and Decimals (75% Syllabus Covered)',
      details: 'Completed Exercises 3.1 through 3.4 with board problem solving and peer checking.',
      remarks: 'Unit test scheduled next Thursday.',
      status: 'On Track',
      schoolId: 'school-primary-1',
      schoolName: 'Govt. High School',
      academicSession: '2026-2027',
      updatedAt: now,
    },
    {
      id: 'tm-rec-03',
      section: 'student_progress',
      date: today,
      teacherId: 'T-001',
      teacherName: 'Mohd Yousuf Wani',
      className: 'Class 6',
      subject: 'English & Urdu',
      title: 'Monthly Reading Fluency Assessment',
      details: '28 students met grade-level comprehension benchmarks; 5 students enrolled in morning reading club.',
      remarks: 'Shared progress summary with parents during SMC review.',
      status: 'Reviewed',
      schoolId: 'school-primary-1',
      schoolName: 'Govt. High School',
      academicSession: '2026-2027',
      updatedAt: now,
    },
    {
      id: 'tm-rec-04',
      section: 'homework_assignments',
      date: today,
      teacherId: 'T-001',
      teacherName: 'Mohd Yousuf Wani',
      className: 'Class 8',
      subject: 'Science',
      title: 'Labelled Diagram of Nitrogen Cycle + 5 Short Questions',
      details: 'Students asked to draw diagrams in practical notebooks and answer textbook review questions.',
      remarks: 'Submission due within 2 working days.',
      status: 'Assigned',
      schoolId: 'school-primary-1',
      schoolName: 'Govt. High School',
      academicSession: '2026-2027',
      updatedAt: now,
    },
    {
      id: 'tm-rec-05',
      section: 'inspection_records',
      date: today,
      teacherId: 'HOI-01',
      teacherName: 'Headmaster / Principal',
      className: 'All Classes',
      subject: 'Administration',
      title: 'Zonal Education Officer (ZEO) Academic & Attendance Inspection',
      details: 'Verified digital attendance logs, MDM register, teacher diaries, and TLM corners across classes 1–8.',
      remarks: 'Appreciated digital record keeping; advised updating monthly report folders before 30th.',
      status: 'Complied',
      schoolId: 'school-primary-1',
      schoolName: 'Govt. High School',
      academicSession: '2026-2027',
      updatedAt: now,
    },
  ];
}

function buildDefaultSchools(): MultiSchoolProfile[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'school-primary-1',
      name: 'Govt. High School',
      udiseCode: '01020304501',
      zone: 'Zone Baramulla',
      district: 'Baramulla, J&K',
      academicSession: '2026-2027',
      principalName: 'Headmaster / Principal',
      updatedAt: now,
    },
  ];
}

function readStore(): TeachersManualStore {
  try {
    if (fs.existsSync(TEACHERS_MANUAL_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TEACHERS_MANUAL_STORE_PATH, 'utf-8'));
      const holidays =
        Array.isArray(parsed.holidays) && parsed.holidays.length > 0
          ? parsed.holidays
          : buildDefaultJkHolidays();
      const manualRecords = Array.isArray(parsed.manualRecords)
        ? parsed.manualRecords
        : buildDefaultManualRecords();
      const schools =
        Array.isArray(parsed.schools) && parsed.schools.length > 0
          ? parsed.schools
          : buildDefaultSchools();
      return {
        holidays,
        manualRecords,
        schools,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
  } catch (err) {
    console.warn('Teachers Manual store read warning:', err);
  }

  const initial: TeachersManualStore = {
    holidays: buildDefaultJkHolidays(),
    manualRecords: buildDefaultManualRecords(),
    schools: buildDefaultSchools(),
    updatedAt: new Date().toISOString(),
  };
  writeStore(initial);
  return initial;
}

function writeStore(store: TeachersManualStore): void {
  try {
    store.updatedAt = new Date().toISOString();
    fs.writeFileSync(TEACHERS_MANUAL_STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Teachers Manual store write warning:', err);
  }
}

function sanitizeHolidayInput(body: Record<string, unknown>, existingId?: string): JkHolidayItem | { error: string } {
  const date = cleanText(body.date, 16);
  if (!ISO_DATE_RE.test(date)) {
    return { error: 'Valid holiday date (YYYY-MM-DD) is required.' };
  }
  const name = cleanText(body.name, 140);
  if (!name) {
    return { error: 'Holiday or event title is required.' };
  }
  const rawCategory = cleanText(body.category, 24, 'Gazetted') as JkHolidayCategory;
  const category: JkHolidayCategory = ALLOWED_HOLIDAY_CATEGORIES.has(rawCategory) ? rawCategory : 'Gazetted';

  const rawRegion = cleanText(body.region, 40, 'J&K UT') as JkHolidayRegion;
  const region: JkHolidayRegion = ALLOWED_REGIONS.has(rawRegion) ? rawRegion : 'J&K UT';

  const derivedYear = Number(date.slice(0, 4));
  const year = Number.isFinite(derivedYear) && derivedYear >= 2020 && derivedYear <= 2040
    ? derivedYear
    : new Date().getFullYear();

  return {
    id: existingId || cleanText(body.id, 64) || `jk-hol-${crypto.randomUUID().slice(0, 8)}`,
    year,
    date,
    name,
    category,
    region,
    description: cleanText(body.description, 400),
    createdBy: cleanText(body.createdBy, 80, 'School Admin'),
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeManualRecordInput(body: Record<string, unknown>, existingId?: string): TeachersManualEntry | { error: string } {
  const rawSection = cleanText(body.section, 40) as TeachersManualSectionId;
  if (!ALLOWED_SECTIONS.has(rawSection)) {
    return { error: 'Invalid Digital Teachers Manual section.' };
  }
  const date = cleanText(body.date, 16);
  if (!ISO_DATE_RE.test(date)) {
    return { error: 'Valid record date (YYYY-MM-DD) is required.' };
  }
  const title = cleanText(body.title, 180);
  if (!title) {
    return { error: 'Entry title is required.' };
  }

  return {
    id: existingId || cleanText(body.id, 64) || `tm-${crypto.randomUUID().slice(0, 10)}`,
    section: rawSection,
    date,
    teacherId: cleanText(body.teacherId, 64, 'STAFF'),
    teacherName: cleanText(body.teacherName, 100, 'Teacher'),
    className: cleanText(body.className, 40, 'All Classes'),
    subject: cleanText(body.subject, 80, 'General'),
    title,
    details: cleanText(body.details, 4000),
    remarks: cleanText(body.remarks, 1000),
    status: cleanText(body.status, 40, 'Saved'),
    schoolId: cleanText(body.schoolId, 64, 'school-primary-1'),
    schoolName: cleanText(body.schoolName, 140, 'School'),
    academicSession: cleanText(body.academicSession, 32, '2026-2027'),
    updatedAt: new Date().toISOString(),
  };
}

const ALLOWED_ADMIN_ROLES = new Set([
  'admin',
  'head_teacher',
  'primary_admin',
  'senior_admin',
  'junior_admin',
]);

function hasAdminRoleHeader(req: Request): boolean {
  const roleHeader = cleanText(req.headers['x-schoolmaster-role'], 40).toLowerCase();
  return ALLOWED_ADMIN_ROLES.has(roleHeader);
}

export function registerTeachersManualRoutes(app: Express): void {
  // Fetch complete Teachers Manual, J&K Holidays, and Multi-School state
  app.get('/api/teachers-manual/state', (_req: Request, res: Response) => {
    const store = readStore();
    return res.json({
      ok: true,
      holidays: store.holidays,
      manualRecords: store.manualRecords,
      schools: store.schools,
      updatedAt: store.updatedAt,
    });
  });

  // Holidays CRUD (Admin / Headmaster)
  app.post('/api/teachers-manual/holidays', (req: Request, res: Response) => {
    if (!hasAdminRoleHeader(req)) {
      return res.status(403).json({ ok: false, error: 'Only Admin or Headmaster can add J&K calendar holidays.' });
    }
    const parsed = sanitizeHolidayInput((req.body || {}) as Record<string, unknown>);
    if ('error' in parsed) {
      return res.status(400).json({ ok: false, error: parsed.error });
    }
    const store = readStore();
    const idx = store.holidays.findIndex((h) => h.id === parsed.id);
    if (idx >= 0) {
      store.holidays[idx] = parsed;
    } else {
      store.holidays.push(parsed);
    }
    store.holidays.sort((a, b) => a.date.localeCompare(b.date));
    writeStore(store);
    return res.status(201).json({ ok: true, holiday: parsed, holidays: store.holidays });
  });

  app.put('/api/teachers-manual/holidays/:id', (req: Request, res: Response) => {
    if (!hasAdminRoleHeader(req)) {
      return res.status(403).json({ ok: false, error: 'Only Admin or Headmaster can edit J&K calendar holidays.' });
    }
    const id = cleanText(req.params.id, 64);
    const store = readStore();
    const idx = store.holidays.findIndex((h) => h.id === id);
    if (idx < 0) {
      return res.status(404).json({ ok: false, error: 'Holiday entry not found.' });
    }
    const parsed = sanitizeHolidayInput((req.body || {}) as Record<string, unknown>, id);
    if ('error' in parsed) {
      return res.status(400).json({ ok: false, error: parsed.error });
    }
    store.holidays[idx] = parsed;
    store.holidays.sort((a, b) => a.date.localeCompare(b.date));
    writeStore(store);
    return res.json({ ok: true, holiday: parsed, holidays: store.holidays });
  });

  app.delete('/api/teachers-manual/holidays/:id', (req: Request, res: Response) => {
    if (!hasAdminRoleHeader(req)) {
      return res.status(403).json({ ok: false, error: 'Only Admin or Headmaster can delete J&K calendar holidays.' });
    }
    const id = cleanText(req.params.id, 64);
    const store = readStore();
    const before = store.holidays.length;
    store.holidays = store.holidays.filter((h) => h.id !== id);
    if (store.holidays.length === before) {
      return res.status(404).json({ ok: false, error: 'Holiday entry not found.' });
    }
    writeStore(store);
    return res.json({ ok: true, deletedId: id, holidays: store.holidays });
  });

  // Digital Teachers Manual Records CRUD (All 10 sections)
  app.post('/api/teachers-manual/records', (req: Request, res: Response) => {
    const parsed = sanitizeManualRecordInput((req.body || {}) as Record<string, unknown>);
    if ('error' in parsed) {
      return res.status(400).json({ ok: false, error: parsed.error });
    }
    const store = readStore();
    const idx = store.manualRecords.findIndex((r) => r.id === parsed.id);
    if (idx >= 0) {
      store.manualRecords[idx] = parsed;
    } else {
      store.manualRecords.unshift(parsed);
    }
    writeStore(store);
    return res.status(201).json({ ok: true, record: parsed, manualRecords: store.manualRecords });
  });

  app.put('/api/teachers-manual/records/:id', (req: Request, res: Response) => {
    const id = cleanText(req.params.id, 64);
    const store = readStore();
    const idx = store.manualRecords.findIndex((r) => r.id === id);
    if (idx < 0) {
      return res.status(404).json({ ok: false, error: 'Manual record not found.' });
    }
    const parsed = sanitizeManualRecordInput((req.body || {}) as Record<string, unknown>, id);
    if ('error' in parsed) {
      return res.status(400).json({ ok: false, error: parsed.error });
    }
    store.manualRecords[idx] = parsed;
    writeStore(store);
    return res.json({ ok: true, record: parsed, manualRecords: store.manualRecords });
  });

  app.delete('/api/teachers-manual/records/:id', (req: Request, res: Response) => {
    const id = cleanText(req.params.id, 64);
    const store = readStore();
    const before = store.manualRecords.length;
    store.manualRecords = store.manualRecords.filter((r) => r.id !== id);
    if (store.manualRecords.length === before) {
      return res.status(404).json({ ok: false, error: 'Manual record not found.' });
    }
    writeStore(store);
    return res.json({ ok: true, deletedId: id, manualRecords: store.manualRecords });
  });

  // Multi-school management (Admin / Headmaster)
  app.post('/api/teachers-manual/schools', (req: Request, res: Response) => {
    if (!hasAdminRoleHeader(req)) {
      return res.status(403).json({ ok: false, error: 'Only Admin or Headmaster can manage school profiles.' });
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const name = cleanText(body.name, 160);
    if (!name) {
      return res.status(400).json({ ok: false, error: 'School name is required.' });
    }
    const school: MultiSchoolProfile = {
      id: cleanText(body.id, 64) || `school-${crypto.randomUUID().slice(0, 8)}`,
      name,
      udiseCode: cleanText(body.udiseCode, 32),
      zone: cleanText(body.zone, 80),
      district: cleanText(body.district, 80, 'Jammu & Kashmir'),
      academicSession: cleanText(body.academicSession, 32, '2026-2027'),
      principalName: cleanText(body.principalName, 100),
      updatedAt: new Date().toISOString(),
    };
    const store = readStore();
    const idx = store.schools.findIndex((s) => s.id === school.id);
    if (idx >= 0) {
      store.schools[idx] = school;
    } else {
      store.schools.push(school);
    }
    writeStore(store);
    return res.status(201).json({ ok: true, school, schools: store.schools });
  });

  // Offline queue batch sync endpoint
  app.post('/api/teachers-manual/sync-batch', (req: Request, res: Response) => {
    const body = (req.body || {}) as { mutations?: Array<{ kind?: string; payload?: Record<string, unknown> }> };
    if (!Array.isArray(body.mutations)) {
      return res.status(400).json({ ok: false, error: 'mutations array is required.' });
    }

    const store = readStore();
    let applied = 0;

    for (const item of body.mutations.slice(0, 100)) {
      if (!item || typeof item !== 'object' || !item.payload || typeof item.payload !== 'object') continue;
      if (item.kind === 'upsert_record') {
        const parsed = sanitizeManualRecordInput(item.payload);
        if (!('error' in parsed)) {
          const idx = store.manualRecords.findIndex((r) => r.id === parsed.id);
          if (idx >= 0) store.manualRecords[idx] = parsed;
          else store.manualRecords.unshift(parsed);
          applied += 1;
        }
      } else if (item.kind === 'delete_record') {
        const delId = cleanText(item.payload.id, 64);
        if (delId) {
          store.manualRecords = store.manualRecords.filter((r) => r.id !== delId);
          applied += 1;
        }
      } else if (item.kind === 'upsert_holiday' && hasAdminRoleHeader(req)) {
        const parsed = sanitizeHolidayInput(item.payload);
        if (!('error' in parsed)) {
          const idx = store.holidays.findIndex((h) => h.id === parsed.id);
          if (idx >= 0) store.holidays[idx] = parsed;
          else store.holidays.push(parsed);
          applied += 1;
        }
      } else if (item.kind === 'delete_holiday' && hasAdminRoleHeader(req)) {
        const delId = cleanText(item.payload.id, 64);
        if (delId) {
          store.holidays = store.holidays.filter((h) => h.id !== delId);
          applied += 1;
        }
      }
    }

    store.holidays.sort((a, b) => a.date.localeCompare(b.date));
    writeStore(store);
    return res.json({
      ok: true,
      applied,
      holidays: store.holidays,
      manualRecords: store.manualRecords,
      schools: store.schools,
      updatedAt: store.updatedAt,
    });
  });

  // Restore verified JSON backup (Admin only)
  app.post('/api/teachers-manual/backup/restore', (req: Request, res: Response) => {
    if (!hasAdminRoleHeader(req)) {
      return res.status(403).json({ ok: false, error: 'Only Admin or Headmaster can restore Teachers Manual backups.' });
    }
    const body = (req.body || {}) as {
      holidays?: unknown[];
      manualRecords?: unknown[];
      schools?: unknown[];
    };

    const store = readStore();
    if (Array.isArray(body.holidays)) {
      const validHolidays: JkHolidayItem[] = [];
      for (const h of body.holidays.slice(0, 500)) {
        if (h && typeof h === 'object') {
          const parsed = sanitizeHolidayInput(h as Record<string, unknown>);
          if (!('error' in parsed)) validHolidays.push(parsed);
        }
      }
      if (validHolidays.length > 0) {
        validHolidays.sort((a, b) => a.date.localeCompare(b.date));
        store.holidays = validHolidays;
      }
    }

    if (Array.isArray(body.manualRecords)) {
      const validRecords: TeachersManualEntry[] = [];
      for (const r of body.manualRecords.slice(0, 1500)) {
        if (r && typeof r === 'object') {
          const parsed = sanitizeManualRecordInput(r as Record<string, unknown>);
          if (!('error' in parsed)) validRecords.push(parsed);
        }
      }
      store.manualRecords = validRecords;
    }

    if (Array.isArray(body.schools) && body.schools.length > 0) {
      const validSchools: MultiSchoolProfile[] = [];
      for (const s of body.schools.slice(0, 50)) {
        if (s && typeof s === 'object') {
          const obj = s as Record<string, unknown>;
          const name = cleanText(obj.name, 160);
          if (name) {
            validSchools.push({
              id: cleanText(obj.id, 64) || `school-${crypto.randomUUID().slice(0, 8)}`,
              name,
              udiseCode: cleanText(obj.udiseCode, 32),
              zone: cleanText(obj.zone, 80),
              district: cleanText(obj.district, 80, 'Jammu & Kashmir'),
              academicSession: cleanText(obj.academicSession, 32, '2026-2027'),
              principalName: cleanText(obj.principalName, 100),
              updatedAt: new Date().toISOString(),
            });
          }
        }
      }
      if (validSchools.length > 0) {
        store.schools = validSchools;
      }
    }

    writeStore(store);
    return res.json({
      ok: true,
      holidays: store.holidays,
      manualRecords: store.manualRecords,
      schools: store.schools,
      updatedAt: store.updatedAt,
    });
  });
}
