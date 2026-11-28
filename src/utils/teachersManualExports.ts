import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type { SchoolProfile, TeacherAttendanceRecord, TeacherLeaveApplication, TeacherProfile } from '../types';
import {
  TEACHERS_MANUAL_SECTIONS,
  type JkHolidayItem,
  type MultiSchoolProfile,
  type TeachersManualEntry,
  type TeachersManualSectionId,
} from '../types/teachersManual';

function saveFileSafely(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function getSectionLabel(sectionId: TeachersManualSectionId): string {
  return TEACHERS_MANUAL_SECTIONS.find((s) => s.id === sectionId)?.title || sectionId;
}

export function exportTeachersManualPdf(params: {
  school: SchoolProfile;
  entries: TeachersManualEntry[];
  sectionFilter?: TeachersManualSectionId | 'all';
  titleOverride?: string;
}): void {
  const { school, entries, sectionFilter = 'all', titleOverride } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 16;

  const drawHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(school.name || 'School Master Institution', margin, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const subtitle =
      titleOverride ||
      (sectionFilter === 'all'
        ? 'Digital Teachers Manual — Consolidated Official Register'
        : `Digital Teachers Manual — ${getSectionLabel(sectionFilter)}`);
    doc.text(subtitle, margin, 17);
    doc.text(
      `Session: ${school.academicSession || '2026-2027'} | UDISE: ${school.code || 'N/A'} | Generated: ${new Date().toLocaleDateString()}`,
      margin,
      22.5
    );
    doc.setTextColor(15, 23, 42);
    y = 33;
  };

  drawHeader();

  if (entries.length === 0) {
    doc.setFontSize(10);
    doc.text('No records available for the selected section.', margin, y);
  } else {
    entries.forEach((entry, idx) => {
      const detailLines = doc.splitTextToSize(entry.details || '—', pageWidth - margin * 2 - 6);
      const remarkLines = entry.remarks
        ? doc.splitTextToSize(`Remarks: ${entry.remarks}`, pageWidth - margin * 2 - 6)
        : [];
      const blockHeight = 20 + detailLines.length * 4.5 + remarkLines.length * 4.5;

      if (y + blockHeight > pageHeight - 18) {
        doc.addPage();
        drawHeader();
      }

      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(margin, y, pageWidth - margin * 2, blockHeight, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${idx + 1}. ${entry.title}`, margin + 3, y + 6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `${getSectionLabel(entry.section)}  |  Date: ${entry.date}  |  Teacher: ${entry.teacherName}  |  Class: ${entry.className}  |  Subject: ${entry.subject}  |  Status: ${entry.status}`,
        margin + 3,
        y + 11.5
      );

      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text(detailLines, margin + 3, y + 17);

      if (remarkLines.length > 0) {
        doc.setTextColor(100, 116, 139);
        doc.text(remarkLines, margin + 3, y + 17 + detailLines.length * 4.5 + 1);
      }

      y += blockHeight + 4;
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${school.name || 'School Master'} — Digital Teachers Manual | Page ${p} of ${pageCount}`,
      margin,
      pageHeight - 8
    );
  }

  const safeSlug = sectionFilter === 'all' ? 'complete-register' : sectionFilter;
  doc.save(`teachers-manual-${safeSlug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportJkHolidayCalendarPdf(params: {
  school: SchoolProfile;
  year: number;
  holidays: JkHolidayItem[];
}): void {
  const { school, year, holidays } = params;
  const filtered = holidays
    .filter((h) => h.year === year)
    .sort((a, b) => a.date.localeCompare(b.date));

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 16;

  const drawHeader = () => {
    doc.setFillColor(153, 27, 27);
    doc.rect(0, 0, pageWidth, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`Jammu & Kashmir Holiday & Event Calendar — ${year}`, margin, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `${school.name || 'School Master'} | Gazetted, Local & School Holidays (Red) • Special Events (Blue)`,
      margin,
      18
    );
    doc.text(`Session: ${school.academicSession || '2026-2027'} | Total Entries: ${filtered.length}`, margin, 23);
    doc.setTextColor(15, 23, 42);
    y = 33;

    // Table header
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, pageWidth - margin * 2, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Date', margin + 2, y + 5);
    doc.text('Day', margin + 27, y + 5);
    doc.text('Holiday / Event Name', margin + 48, y + 5);
    doc.text('Category', margin + 122, y + 5);
    doc.text('Region', margin + 148, y + 5);
    y += 9;
  };

  drawHeader();

  filtered.forEach((h) => {
    if (y > pageHeight - 18) {
      doc.addPage();
      drawHeader();
    }
    const dayName = new Date(`${h.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' });
    const isEvent = h.category === 'Event';

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(isEvent ? 29 : 185, isEvent ? 78 : 28, isEvent ? 216 : 28);
    doc.text(h.date, margin + 2, y + 4);
    doc.text(dayName, margin + 27, y + 4);
    doc.setFont('helvetica', 'bold');
    doc.text(doc.splitTextToSize(h.name, 70)[0] || h.name, margin + 48, y + 4);
    doc.setFont('helvetica', 'normal');
    doc.text(h.category, margin + 122, y + 4);
    doc.setTextColor(71, 85, 105);
    doc.text(h.region, margin + 148, y + 4);

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 6.5, pageWidth - margin, y + 6.5);
    y += 7.5;
  });

  doc.save(`jk-holiday-calendar-${year}.pdf`);
}

export type AttendanceSummaryPeriod = 'daily' | 'weekly' | 'monthly';

export function exportAttendanceCalendarReportPdf(params: {
  school: SchoolProfile;
  period: AttendanceSummaryPeriod;
  monthKey: string; // YYYY-MM
  selectedDate: string; // YYYY-MM-DD
  teachers: TeacherProfile[];
  attendanceRecords: TeacherAttendanceRecord[];
  leaveApplications: TeacherLeaveApplication[];
}): void {
  const { school, period, monthKey, selectedDate, teachers, attendanceRecords, leaveApplications } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 16;

  const periodTitle =
    period === 'daily'
      ? `Daily Teacher Attendance Report (${selectedDate})`
      : period === 'weekly'
      ? `Weekly Teacher Attendance Summary (${monthKey})`
      : `Monthly Teacher Attendance Report (${monthKey})`;

  const drawHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`${school.name || 'School Master'} — ${periodTitle}`, margin, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `Session: ${school.academicSession || '2026-2027'} | Colour Key: Present (Green) • Absent (Red) • Late (Yellow) • Leave (Blue) | Generated: ${new Date().toLocaleString()}`,
      margin,
      18.5
    );
    doc.setTextColor(15, 23, 42);
    y = 30;
  };

  drawHeader();

  const matchingRecords = attendanceRecords.filter((r) =>
    period === 'daily' ? r.date === selectedDate : r.date.startsWith(monthKey)
  );

  // Column header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Teacher Name', margin + 2, y + 5.3);
  doc.text('Employee ID', margin + 62, y + 5.3);
  doc.text('Designation', margin + 98, y + 5.3);
  doc.text('Present', margin + 150, y + 5.3);
  doc.text('Late', margin + 174, y + 5.3);
  doc.text('Leave', margin + 194, y + 5.3);
  doc.text('Absent', margin + 216, y + 5.3);
  doc.text('Attendance %', margin + 240, y + 5.3);
  y += 10;

  teachers.forEach((teacher) => {
    if (y > pageHeight - 16) {
      doc.addPage();
      drawHeader();
    }
    const tRecs = matchingRecords.filter(
      (r) => r.teacherId === teacher.id || r.employeeId === teacher.employeeId
    );
    const present = tRecs.filter((r) => r.status === 'Present' || r.status === 'On Duty (OD)' || r.status === 'Official Duty').length;
    const late = tRecs.filter((r) => r.status === 'Late' || r.status === 'Late Arrival' || r.status === 'Half Day').length;
    const leaveFromRecs = tRecs.filter((r) => r.status.toLowerCase().includes('leave')).length;
    const approvedLeaves = leaveApplications.filter(
      (l) =>
        l.deletedStatus !== 'Deleted' &&
        l.status === 'Approved' &&
        (l.teacherId === teacher.id || l.employeeId === teacher.employeeId) &&
        (l.startDate.startsWith(monthKey) || l.endDate.startsWith(monthKey))
    ).length;
    const leave = Math.max(leaveFromRecs, period === 'daily' ? leaveFromRecs : approvedLeaves);
    const absent = tRecs.filter((r) => r.status === 'Absent').length;
    const denom = Math.max(1, present + late + leave + absent);
    const pct = Math.round(((present + late) / denom) * 100);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(teacher.name.slice(0, 32), margin + 2, y + 4);
    doc.text(teacher.employeeId || '—', margin + 62, y + 4);
    doc.text((teacher.designation || 'Teacher').slice(0, 26), margin + 98, y + 4);

    doc.setTextColor(21, 128, 61);
    doc.text(String(present), margin + 152, y + 4);
    doc.setTextColor(180, 83, 9);
    doc.text(String(late), margin + 176, y + 4);
    doc.setTextColor(29, 78, 216);
    doc.text(String(leave), margin + 196, y + 4);
    doc.setTextColor(185, 28, 28);
    doc.text(String(absent), margin + 218, y + 4);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(`${tRecs.length === 0 && leave === 0 ? 0 : pct}%`, margin + 242, y + 4);

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 6.5, pageWidth - margin, y + 6.5);
    y += 8;
  });

  doc.save(`teacher-attendance-${period}-${period === 'daily' ? selectedDate : monthKey}.pdf`);
}

export function exportAttendanceAndManualExcel(params: {
  school: SchoolProfile;
  monthKey: string;
  teachers: TeacherProfile[];
  attendanceRecords: TeacherAttendanceRecord[];
  manualRecords: TeachersManualEntry[];
  holidays: JkHolidayItem[];
}): void {
  const { school, monthKey, teachers, attendanceRecords, manualRecords, holidays } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Monthly Teacher Attendance Summary
  const summaryRows = teachers.map((t) => {
    const recs = attendanceRecords.filter(
      (r) => r.date.startsWith(monthKey) && (r.teacherId === t.id || r.employeeId === t.employeeId)
    );
    const present = recs.filter((r) => r.status === 'Present' || r.status === 'On Duty (OD)').length;
    const late = recs.filter((r) => r.status === 'Late' || r.status === 'Late Arrival' || r.status === 'Half Day').length;
    const leave = recs.filter((r) => r.status.toLowerCase().includes('leave')).length;
    const absent = recs.filter((r) => r.status === 'Absent').length;
    const total = present + late + leave + absent;
    return {
      School: school.name,
      Month: monthKey,
      'Employee ID': t.employeeId,
      'Teacher Name': t.name,
      Designation: t.designation,
      Present: present,
      Late: late,
      Leave: leave,
      Absent: absent,
      'Attendance %': total > 0 ? `${Math.round(((present + late) / total) * 100)}%` : '0%',
    };
  });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(summaryRows.length > 0 ? summaryRows : [{ Notice: 'No teacher records yet' }]),
    'Monthly Attendance'
  );

  // Sheet 2: Daily Attendance Logs
  const dailyRows = attendanceRecords
    .filter((r) => r.date.startsWith(monthKey))
    .map((r) => ({
      Date: r.date,
      'Employee ID': r.employeeId,
      'Teacher Name': r.teacherName,
      Status: r.status,
      'Check-In': r.checkInTime || '—',
      'Check-Out': r.checkOutTime || '—',
      Remarks: r.remarks || r.remarksByHoi || '',
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(dailyRows.length > 0 ? dailyRows : [{ Notice: 'No daily attendance logs for this month' }]),
    'Daily Logs'
  );

  // Sheet 3: Digital Teachers Manual
  const manualRows = manualRecords.map((m) => ({
    Date: m.date,
    Section: getSectionLabel(m.section),
    Teacher: m.teacherName,
    Class: m.className,
    Subject: m.subject,
    Title: m.title,
    Details: m.details,
    Remarks: m.remarks,
    Status: m.status,
    School: m.schoolName,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(manualRows.length > 0 ? manualRows : [{ Notice: 'No manual entries yet' }]),
    'Teachers Manual'
  );

  // Sheet 4: J&K Holiday Calendar
  const holidayRows = holidays.map((h) => ({
    Year: h.year,
    Date: h.date,
    Name: h.name,
    Category: h.category,
    Region: h.region,
    Description: h.description,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(holidayRows), 'JK Holiday Calendar');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveFileSafely(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `teachers-manual-attendance-${monthKey}.xlsx`
  );
}

export function downloadTeachersManualBackupJson(payload: {
  schoolName: string;
  holidays: JkHolidayItem[];
  manualRecords: TeachersManualEntry[];
  schools: MultiSchoolProfile[];
}): void {
  const backup = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    schoolName: payload.schoolName,
    holidays: payload.holidays,
    manualRecords: payload.manualRecords,
    schools: payload.schools,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  saveFileSafely(blob, `teachers-manual-backup-${new Date().toISOString().slice(0, 10)}.json`);
}
