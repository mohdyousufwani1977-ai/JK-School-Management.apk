import React, { useMemo, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Plus,
  X,
} from 'lucide-react';
import type {
  SchoolProfile,
  TeacherAttendanceRecord,
  TeacherAttendanceStatus,
  TeacherLeaveApplication,
  TeacherProfile,
} from '../types';
import type { JkHolidayItem, TeachersManualEntry } from '../types/teachersManual';
import {
  exportAttendanceAndManualExcel,
  exportAttendanceCalendarReportPdf,
  type AttendanceSummaryPeriod,
} from '../utils/teachersManualExports';

interface TeacherAttendanceCalendarProps {
  school: SchoolProfile;
  teachers: TeacherProfile[];
  attendanceRecords: TeacherAttendanceRecord[];
  leaveApplications: TeacherLeaveApplication[];
  holidays: JkHolidayItem[];
  manualRecords: TeachersManualEntry[];
  isAdmin: boolean;
  currentUserName: string;
  onSaveTeacherAttendance: (record: TeacherAttendanceRecord) => void;
  onOpenFaceAttendance: () => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type AttendanceBucket = 'Present' | 'Absent' | 'Late' | 'Leave' | 'Holiday' | 'Unmarked';

function classifyStatus(status?: string): AttendanceBucket {
  if (!status) return 'Unmarked';
  const s = status.toLowerCase();
  if (s === 'present' || s.includes('duty')) return 'Present';
  if (s === 'absent') return 'Absent';
  if (s.includes('late') || s.includes('half')) return 'Late';
  if (s.includes('leave')) return 'Leave';
  if (s.includes('holiday') || s.includes('weekly')) return 'Holiday';
  return 'Present';
}

export const TeacherAttendanceCalendar: React.FC<TeacherAttendanceCalendarProps> = ({
  school,
  teachers,
  attendanceRecords,
  leaveApplications,
  holidays,
  manualRecords,
  isAdmin,
  currentUserName,
  onSaveTeacherAttendance,
  onOpenFaceAttendance,
}) => {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-11
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    teachers[0]?.id || 'ALL'
  );
  const [reportPeriod, setReportPeriod] = useState<AttendanceSummaryPeriod>('monthly');
  const [selectedDateIso, setSelectedDateIso] = useState(
    today.toISOString().slice(0, 10)
  );

  // Quick Mark Modal
  const [markModalDate, setMarkModalDate] = useState<string | null>(null);
  const [markTeacherId, setMarkTeacherId] = useState<string>(teachers[0]?.id || '');
  const [markStatus, setMarkStatus] = useState<TeacherAttendanceStatus>('Present');
  const [markCheckIn, setMarkCheckIn] = useState('09:50 AM');
  const [markCheckOut, setMarkCheckOut] = useState('04:00 PM');
  const [markRemarks, setMarkRemarks] = useState('');

  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;

  const activeTeacher = useMemo(
    () => teachers.find((t) => t.id === selectedTeacherId) || null,
    [teachers, selectedTeacherId]
  );

  const holidayMap = useMemo(() => {
    const map = new Map<string, JkHolidayItem>();
    holidays.forEach((h) => {
      if (h.date.startsWith(monthKey)) {
        map.set(h.date, h);
      }
    });
    return map;
  }, [holidays, monthKey]);

  const monthAttendanceRecords = useMemo(
    () => attendanceRecords.filter((r) => r.date.startsWith(monthKey)),
    [attendanceRecords, monthKey]
  );

  const approvedLeaveDatesForTeacher = useMemo(() => {
    const set = new Set<string>();
    if (!activeTeacher) return set;
    leaveApplications
      .filter(
        (l) =>
          l.deletedStatus !== 'Deleted' &&
          l.status === 'Approved' &&
          (l.teacherId === activeTeacher.id || l.employeeId === activeTeacher.employeeId)
      )
      .forEach((l) => {
        const start = new Date(`${l.startDate}T00:00:00`);
        const end = new Date(`${l.endDate}T00:00:00`);
        for (let dt = new Date(start); dt <= end; dt.setDate(dt.getDate() + 1)) {
          const iso = dt.toISOString().slice(0, 10);
          if (iso.startsWith(monthKey)) set.add(iso);
        }
      });
    return set;
  }, [leaveApplications, activeTeacher, monthKey]);

  const calendarCells = useMemo(() => {
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{
      dateIso: string | null;
      dayNum: number | null;
      isSunday: boolean;
      bucket: AttendanceBucket;
      record?: TeacherAttendanceRecord;
      dayTotals?: { present: number; absent: number; late: number; leave: number };
      holiday?: JkHolidayItem;
    }> = [];

    for (let i = 0; i < firstDow; i++) {
      cells.push({ dateIso: null, dayNum: null, isSunday: i === 0, bucket: 'Unmarked' });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateIso = `${monthKey}-${String(d).padStart(2, '0')}`;
      const isSunday = new Date(year, month, d).getDay() === 0;
      const holiday = holidayMap.get(dateIso);

      if (selectedTeacherId === 'ALL' || !activeTeacher) {
        const dayRecs = monthAttendanceRecords.filter((r) => r.date === dateIso);
        const present = dayRecs.filter((r) => classifyStatus(r.status) === 'Present').length;
        const late = dayRecs.filter((r) => classifyStatus(r.status) === 'Late').length;
        const leave = dayRecs.filter((r) => classifyStatus(r.status) === 'Leave').length;
        const absent = dayRecs.filter((r) => classifyStatus(r.status) === 'Absent').length;
        let bucket: AttendanceBucket = 'Unmarked';
        if (dayRecs.length > 0) {
          if (absent > 0 && present === 0) bucket = 'Absent';
          else if (late > 0 && present === 0) bucket = 'Late';
          else if (leave > 0 && present === 0) bucket = 'Leave';
          else bucket = 'Present';
        } else if (isSunday || (holiday && holiday.category !== 'Event')) {
          bucket = 'Holiday';
        }
        cells.push({
          dateIso,
          dayNum: d,
          isSunday,
          bucket,
          dayTotals: { present, absent, late, leave },
          holiday,
        });
      } else {
        const rec = monthAttendanceRecords.find(
          (r) =>
            r.date === dateIso &&
            (r.teacherId === activeTeacher.id || r.employeeId === activeTeacher.employeeId)
        );
        let bucket: AttendanceBucket = rec ? classifyStatus(rec.status) : 'Unmarked';
        if (bucket === 'Unmarked' && approvedLeaveDatesForTeacher.has(dateIso)) {
          bucket = 'Leave';
        } else if (bucket === 'Unmarked' && (isSunday || (holiday && holiday.category !== 'Event'))) {
          bucket = 'Holiday';
        }
        cells.push({
          dateIso,
          dayNum: d,
          isSunday,
          bucket,
          record: rec,
          holiday,
        });
      }
    }
    return cells;
  }, [
    year,
    month,
    monthKey,
    selectedTeacherId,
    activeTeacher,
    monthAttendanceRecords,
    holidayMap,
    approvedLeaveDatesForTeacher,
  ]);

  const monthlyTotals = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let leave = 0;

    if (selectedTeacherId === 'ALL' || !activeTeacher) {
      monthAttendanceRecords.forEach((r) => {
        const b = classifyStatus(r.status);
        if (b === 'Present') present += 1;
        else if (b === 'Absent') absent += 1;
        else if (b === 'Late') late += 1;
        else if (b === 'Leave') leave += 1;
      });
    } else {
      calendarCells.forEach((c) => {
        if (c.bucket === 'Present') present += 1;
        else if (c.bucket === 'Absent') absent += 1;
        else if (c.bucket === 'Late') late += 1;
        else if (c.bucket === 'Leave') leave += 1;
      });
    }
    const recorded = present + absent + late + leave;
    const percentage = recorded > 0 ? Math.round(((present + late) / recorded) * 100) : 0;
    return { present, absent, late, leave, recorded, percentage };
  }, [selectedTeacherId, activeTeacher, monthAttendanceRecords, calendarCells]);

  const weeklySummary = useMemo(() => {
    const weeks: Array<{
      label: string;
      range: string;
      present: number;
      absent: number;
      late: number;
      leave: number;
    }> = [
      { label: 'Week 1', range: 'Days 1–7', present: 0, absent: 0, late: 0, leave: 0 },
      { label: 'Week 2', range: 'Days 8–14', present: 0, absent: 0, late: 0, leave: 0 },
      { label: 'Week 3', range: 'Days 15–21', present: 0, absent: 0, late: 0, leave: 0 },
      { label: 'Week 4', range: 'Days 22–28', present: 0, absent: 0, late: 0, leave: 0 },
      { label: 'Week 5', range: 'Days 29–31', present: 0, absent: 0, late: 0, leave: 0 },
    ];

    calendarCells.forEach((c) => {
      if (!c.dayNum) return;
      const wIdx = Math.min(4, Math.floor((c.dayNum - 1) / 7));
      if (selectedTeacherId === 'ALL' || !activeTeacher) {
        if (c.dayTotals) {
          weeks[wIdx].present += c.dayTotals.present;
          weeks[wIdx].absent += c.dayTotals.absent;
          weeks[wIdx].late += c.dayTotals.late;
          weeks[wIdx].leave += c.dayTotals.leave;
        }
      } else {
        if (c.bucket === 'Present') weeks[wIdx].present += 1;
        else if (c.bucket === 'Absent') weeks[wIdx].absent += 1;
        else if (c.bucket === 'Late') weeks[wIdx].late += 1;
        else if (c.bucket === 'Leave') weeks[wIdx].leave += 1;
      }
    });
    return weeks;
  }, [calendarCells, selectedTeacherId, activeTeacher]);

  const stepMonth = (delta: number) => {
    let nextMonth = month + delta;
    let nextYear = year;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setMonth(nextMonth);
    setYear(nextYear);
  };

  const openMarkModal = (dateIso: string) => {
    const targetTeacher =
      activeTeacher || teachers[0];
    setMarkModalDate(dateIso);
    setSelectedDateIso(dateIso);
    setMarkTeacherId(targetTeacher?.id || '');
    const existing = targetTeacher
      ? attendanceRecords.find(
          (r) =>
            r.date === dateIso &&
            (r.teacherId === targetTeacher.id || r.employeeId === targetTeacher.employeeId)
        )
      : undefined;
    setMarkStatus(existing?.status || 'Present');
    setMarkCheckIn(existing?.checkInTime || '09:50 AM');
    setMarkCheckOut(existing?.checkOutTime || '04:00 PM');
    setMarkRemarks(existing?.remarks || '');
  };

  const handleSaveMark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!markModalDate || !markTeacherId) return;
    const teacher = teachers.find((t) => t.id === markTeacherId);
    if (!teacher) return;

    const record: TeacherAttendanceRecord = {
      id: `ta-${markModalDate}-${teacher.id}`,
      date: markModalDate,
      teacherId: teacher.id,
      employeeId: teacher.employeeId,
      teacherName: teacher.name,
      designation: teacher.designation,
      status: markStatus,
      checkInTime: markStatus === 'Absent' || markStatus.toLowerCase().includes('leave') ? '' : markCheckIn,
      checkOutTime: markStatus === 'Absent' || markStatus.toLowerCase().includes('leave') ? '' : markCheckOut,
      remarks: markRemarks.trim(),
      updatedAt: new Date().toISOString(),
      updatedBy: currentUserName,
    };

    onSaveTeacherAttendance(record);
    setMarkModalDate(null);
  };

  const bucketCellStyle = (bucket: AttendanceBucket): string => {
    switch (bucket) {
      case 'Present':
        return 'bg-emerald-50 text-emerald-900';
      case 'Absent':
        return 'bg-red-50 text-red-900';
      case 'Late':
        return 'bg-amber-50 text-amber-950';
      case 'Leave':
        return 'bg-blue-50 text-blue-900';
      case 'Holiday':
        return 'bg-slate-50/70 text-red-700';
      default:
        return 'bg-white text-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
              Color-Coded Monthly Attendance Calendar &amp; Reports
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Track daily presence, late arrivals, approved leaves, and absences with instant PDF &amp; Excel exports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenFaceAttendance}
              className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              Face Recognition Check-In
            </button>

            {isAdmin && teachers.length > 0 && (
              <button
                type="button"
                onClick={() => openMarkModal(selectedDateIso)}
                className="h-10 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Record Attendance
              </button>
            )}
          </div>
        </div>

        {/* Filters & Export Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Teacher"
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-800"
            >
              <option value="ALL">All Teachers (School Summary)</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.employeeId})
                </option>
              ))}
            </select>

            <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Previous Month"
                className="h-9 w-9 flex items-center justify-center hover:bg-slate-50 text-slate-700"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-sm font-medium text-slate-900 tabular-nums">
                {MONTH_NAMES[month]} {year}
              </span>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label="Next Month"
                className="h-9 w-9 flex items-center justify-center hover:bg-slate-50 text-slate-700"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Report Period"
              value={reportPeriod}
              onChange={(e) => setReportPeriod(e.target.value as AttendanceSummaryPeriod)}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-800"
            >
              <option value="daily">Daily Report</option>
              <option value="weekly">Weekly Summary</option>
              <option value="monthly">Monthly Report</option>
            </select>

            <button
              type="button"
              onClick={() =>
                exportAttendanceCalendarReportPdf({
                  school,
                  period: reportPeriod,
                  monthKey,
                  selectedDate: selectedDateIso,
                  teachers,
                  attendanceRecords,
                  leaveApplications,
                })
              }
              className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4 text-slate-600" />
              Export PDF
            </button>

            <button
              type="button"
              onClick={() =>
                exportAttendanceAndManualExcel({
                  school,
                  monthKey,
                  teachers,
                  attendanceRecords,
                  manualRecords,
                  holidays,
                })
              }
              className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              Export Excel
            </button>
          </div>
        </div>

        {/* Monthly Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-slate-100">
          <div>
            <div className="text-xs font-medium text-slate-500">Present</div>
            <div className="text-xl font-semibold text-emerald-700 tabular-nums mt-0.5">
              {monthlyTotals.present}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Absent</div>
            <div className="text-xl font-semibold text-red-700 tabular-nums mt-0.5">
              {monthlyTotals.absent}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Late</div>
            <div className="text-xl font-semibold text-amber-700 tabular-nums mt-0.5">
              {monthlyTotals.late}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">On Leave</div>
            <div className="text-xl font-semibold text-blue-700 tabular-nums mt-0.5">
              {monthlyTotals.leave}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Monthly Rate</div>
            <div className="text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
              {monthlyTotals.percentage}%
            </div>
          </div>
        </div>

        {/* Strict Colour Key */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
            Green: Present
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-red-600 inline-block" />
            Red: Absent
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-amber-500 inline-block" />
            Yellow: Late
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
            Blue: Leave
          </span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {WEEKDAYS.map((d, idx) => (
            <div
              key={d}
              className={`py-2.5 text-center text-xs font-semibold uppercase tracking-wide ${
                idx === 0 ? 'text-red-700' : 'text-slate-600'
              }`}
            >
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
          {calendarCells.map((cell, idx) => {
            if (!cell.dateIso || cell.dayNum === null) {
              return <div key={`att-blank-${idx}`} className="min-h-[82px] bg-slate-50/40" />;
            }

            const tone = bucketCellStyle(cell.bucket);
            return (
              <div
                key={cell.dateIso}
                onClick={() => {
                  setSelectedDateIso(cell.dateIso!);
                  if (isAdmin && teachers.length > 0) {
                    openMarkModal(cell.dateIso!);
                  }
                }}
                className={`min-h-[82px] sm:min-h-[96px] p-2 flex flex-col justify-between transition-colors ${tone} ${
                  isAdmin ? 'cursor-pointer hover:brightness-95' : ''
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className="text-xs sm:text-sm font-semibold tabular-nums">
                    {cell.dayNum}
                  </span>
                  {cell.bucket !== 'Unmarked' && (
                    <span className="text-[10px] font-semibold uppercase tracking-tight">
                      {cell.bucket === 'Holiday' ? 'Off' : cell.bucket}
                    </span>
                  )}
                </div>

                {selectedTeacherId === 'ALL' && cell.dayTotals &&
                cell.dayTotals.present + cell.dayTotals.absent + cell.dayTotals.late + cell.dayTotals.leave > 0 ? (
                  <div className="text-[10px] leading-snug tabular-nums space-y-0.5 mt-1">
                    {cell.dayTotals.present > 0 && (
                      <div className="text-emerald-800 font-medium">P: {cell.dayTotals.present}</div>
                    )}
                    {cell.dayTotals.late > 0 && (
                      <div className="text-amber-800 font-medium">L: {cell.dayTotals.late}</div>
                    )}
                    {cell.dayTotals.leave > 0 && (
                      <div className="text-blue-800 font-medium">Lv: {cell.dayTotals.leave}</div>
                    )}
                    {cell.dayTotals.absent > 0 && (
                      <div className="text-red-800 font-medium">A: {cell.dayTotals.absent}</div>
                    )}
                  </div>
                ) : cell.record?.checkInTime ? (
                  <div className="text-[10px] tabular-nums opacity-85 mt-1">
                    In: {cell.record.checkInTime}
                    {cell.record.checkOutTime ? ` · Out: ${cell.record.checkOutTime}` : ''}
                  </div>
                ) : cell.holiday ? (
                  <div className="text-[10px] truncate opacity-80 mt-1" title={cell.holiday.name}>
                    {cell.holiday.name}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Weekly Attendance Summary Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Weekly Attendance Summary — {MONTH_NAMES[month]} {year}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <th className="py-2.5 px-4">Week</th>
                <th className="py-2.5 px-4">Date Range</th>
                <th className="py-2.5 px-4 text-emerald-700">Present</th>
                <th className="py-2.5 px-4 text-amber-700">Late</th>
                <th className="py-2.5 px-4 text-blue-700">Leave</th>
                <th className="py-2.5 px-4 text-red-700">Absent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {weeklySummary.map((w) => (
                <tr key={w.label}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{w.label}</td>
                  <td className="py-2.5 px-4 text-slate-600">{w.range}</td>
                  <td className="py-2.5 px-4 font-semibold text-emerald-700">{w.present}</td>
                  <td className="py-2.5 px-4 font-semibold text-amber-700">{w.late}</td>
                  <td className="py-2.5 px-4 font-semibold text-blue-700">{w.leave}</td>
                  <td className="py-2.5 px-4 font-semibold text-red-700">{w.absent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mark / Edit Attendance Modal */}
      {markModalDate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 tabular-nums">
                Record Teacher Attendance ({markModalDate})
              </h3>
              <button
                type="button"
                onClick={() => setMarkModalDate(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMark} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Teacher</label>
                <select
                  required
                  value={markTeacherId}
                  onChange={(e) => setMarkTeacherId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.employeeId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={markStatus}
                  onChange={(e) => setMarkStatus(e.target.value as TeacherAttendanceStatus)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                >
                  <option value="Present">Present (Green)</option>
                  <option value="Late">Late (Yellow)</option>
                  <option value="On Leave">On Leave (Blue)</option>
                  <option value="Absent">Absent (Red)</option>
                  <option value="Half Day">Half Day (Yellow)</option>
                  <option value="On Duty (OD)">On Duty (Green)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Check-In Time</label>
                  <input
                    type="text"
                    value={markCheckIn}
                    onChange={(e) => setMarkCheckIn(e.target.value)}
                    placeholder="09:50 AM"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Check-Out Time</label>
                  <input
                    type="text"
                    value={markCheckOut}
                    onChange={(e) => setMarkCheckOut(e.target.value)}
                    placeholder="04:00 PM"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={markRemarks}
                  onChange={(e) => setMarkRemarks(e.target.value)}
                  placeholder="Optional check-in note or leave reference"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMarkModalDate(null)}
                  className="h-10 px-4 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
                >
                  Save Attendance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
