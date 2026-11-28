import { jsPDF } from 'jspdf';
import type { SchoolProfile } from '../types';
import type {
  DigitalAttendanceRecord,
  DigitalEmployeeProfile,
  HierarchicalLeaveApplication,
} from '../types/digitalAttendance';

export type AttendanceReportPeriod = 'daily' | 'monthly' | 'quarterly' | 'half-yearly' | 'yearly';

interface PeriodAttendanceSummaryRow {
  employeeId: string;
  teacherName: string;
  designation: string;
  department: string;
  workingDays: number;
  presentDays: number;
  absentDays: number;
  lateArrivals: number;
  earlyDepartures: number;
  leaveDays: number;
  attendancePct: number;
  avgWorkingHours: string;
  latestArrival: string;
  latestDeparture: string;
  remarks: string;
}

function parseMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2]);
  const mer = (match[3] || '').toUpperCase();
  if (mer === 'PM' && h < 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

function getDateRangeForPeriod(period: AttendanceReportPeriod, anchorDateIso: string): {
  startDate: string;
  endDate: string;
  label: string;
  nominalWorkingDays: number;
} {
  const parts = anchorDateIso.split('-').map(Number);
  const year = parts[0] || new Date().getFullYear();
  const month = parts[1] || new Date().getMonth() + 1;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (period === 'daily') {
    return {
      startDate: anchorDateIso,
      endDate: anchorDateIso,
      label: `Daily Attendance Report (${anchorDateIso})`,
      nominalWorkingDays: 1,
    };
  }
  if (period === 'monthly') {
    const lastDay = new Date(year, month, 0).getDate();
    return {
      startDate: `${year}-${pad(month)}-01`,
      endDate: `${year}-${pad(month)}-${pad(lastDay)}`,
      label: `Monthly Attendance Statement (${year}-${pad(month)})`,
      nominalWorkingDays: 24,
    };
  }
  if (period === 'quarterly') {
    const q = Math.floor((month - 1) / 3);
    const startM = q * 3 + 1;
    const endM = startM + 2;
    const lastDay = new Date(year, endM, 0).getDate();
    return {
      startDate: `${year}-${pad(startM)}-01`,
      endDate: `${year}-${pad(endM)}-${pad(lastDay)}`,
      label: `Quarterly Attendance Report (Q${q + 1} ${year})`,
      nominalWorkingDays: 72,
    };
  }
  if (period === 'half-yearly') {
    const half = month <= 6 ? 1 : 2;
    const startM = half === 1 ? 1 : 7;
    const endM = half === 1 ? 6 : 12;
    const lastDay = new Date(year, endM, 0).getDate();
    return {
      startDate: `${year}-${pad(startM)}-01`,
      endDate: `${year}-${pad(endM)}-${pad(lastDay)}`,
      label: `Half-Yearly Attendance Statement (H${half} ${year})`,
      nominalWorkingDays: 144,
    };
  }
  return {
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
    label: `Annual / Yearly Attendance Statement (${year})`,
    nominalWorkingDays: 280,
  };
}

export function buildTeacherPeriodAttendancePdf(params: {
  school: SchoolProfile;
  employees: DigitalEmployeeProfile[];
  records: DigitalAttendanceRecord[];
  leaves: HierarchicalLeaveApplication[];
  period: AttendanceReportPeriod;
  anchorDateIso: string;
  selectedEmployeeId?: string;
}): { doc: jsPDF; filename: string; label: string; rowCount: number } {
  const { startDate, endDate, label, nominalWorkingDays } = getDateRangeForPeriod(
    params.period,
    params.anchorDateIso
  );

  const filteredEmployees = params.employees.filter((emp) => {
    if (
      params.selectedEmployeeId &&
      params.selectedEmployeeId !== 'ALL' &&
      emp.employeeId !== params.selectedEmployeeId
    ) {
      return false;
    }
    return true;
  });

  const rows: PeriodAttendanceSummaryRow[] = filteredEmployees.map((emp) => {
    const empId = (emp.employeeId || '').toUpperCase();
    const empRecs = params.records.filter(
      (r) =>
        (r.employeeId || '').toUpperCase() === empId &&
        r.date >= startDate &&
        r.date <= endDate
    );

    const empLeaves = params.leaves.filter(
      (l) =>
        (l.employeeId || '').toUpperCase() === empId &&
        l.status === 'Approved' &&
        l.fromDate <= endDate &&
        l.toDate >= startDate
    );

    const presentDays = empRecs.filter((r) =>
      ['P', 'LA', 'ED', 'OD', 'HD'].includes(r.statusCode)
    ).length;
    const lateArrivals = empRecs.filter((r) => r.statusCode === 'LA').length;
    const earlyDepartures = empRecs.filter((r) => {
      if (r.statusCode === 'ED') return true;
      const outMin = parseMinutes(r.checkOutTime);
      return outMin !== null && outMin < 14 * 60 + 45;
    }).length;
    const leaveDays = Math.max(
      empRecs.filter((r) => ['AL', 'CL', 'ML', 'EL', 'FH', 'SH'].includes(r.statusCode)).length,
      empLeaves.reduce((acc, l) => acc + (Number(l.numberOfDays) || 1), 0)
    );
    const absentDays = empRecs.filter((r) => r.statusCode === 'A').length;
    const observedDays = Math.max(presentDays + absentDays + leaveDays, params.period === 'daily' ? 1 : 0);
    const workingDays = observedDays > 0 ? observedDays : nominalWorkingDays;
    const attendancePct =
      workingDays > 0 ? Math.min(100, Math.round((presentDays / workingDays) * 1000) / 10) : 0;

    let totalWorkMins = 0;
    let pairedCount = 0;
    for (const r of empRecs) {
      const inMin = parseMinutes(r.checkInTime);
      const outMin = parseMinutes(r.checkOutTime);
      if (inMin !== null && outMin !== null && outMin > inMin) {
        totalWorkMins += outMin - inMin;
        pairedCount++;
      }
    }
    const avgWorkingHours =
      pairedCount > 0 ? `${(totalWorkMins / pairedCount / 60).toFixed(1)} hrs` : '—';

    const latest = [...empRecs].sort((a, b) => b.date.localeCompare(a.date))[0];
    const latestArrival = latest?.checkInTime || '—';
    const latestDeparture = latest?.checkOutTime || '—';
    const remarks =
      empLeaves.length > 0
        ? `Leave: ${empLeaves[0].leaveCategory}`
        : latest?.remarks || (presentDays > 0 ? 'Verified' : 'No record');

    return {
      employeeId: emp.employeeId || 'N/A',
      teacherName: emp.name,
      designation: emp.designation || 'Teacher',
      department: emp.department || 'General',
      workingDays,
      presentDays,
      absentDays,
      lateArrivals,
      earlyDepartures,
      leaveDays,
      attendancePct,
      avgWorkingHours,
      latestArrival,
      latestDeparture,
      remarks,
    };
  });

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const usableW = pageW - margin * 2;

  doc.setFillColor(15, 23, 42);
  doc.rect(margin, 10, usableW, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text((params.school.name || 'Smart School Master Institution').slice(0, 85), margin + 4, 18);
  doc.setTextColor(253, 230, 138);
  doc.setFontSize(10);
  doc.text(label, margin + 4, 24.5);
  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `Range: ${startDate} to ${endDate} · Generated: ${new Date().toLocaleString()} · Staff Count: ${rows.length}`,
    margin + 4,
    30
  );

  let y = 40;
  const headers = [
    { label: 'Emp ID', x: margin + 2 },
    { label: 'Teacher Name & Dept', x: margin + 26 },
    { label: 'Working', x: margin + 88 },
    { label: 'Present', x: margin + 106 },
    { label: 'Absent', x: margin + 124 },
    { label: 'Late', x: margin + 140 },
    { label: 'Early Out', x: margin + 154 },
    { label: 'Leave', x: margin + 174 },
    { label: 'Att %', x: margin + 190 },
    { label: 'In / Out / Hrs', x: margin + 206 },
    { label: 'Remarks', x: margin + 244 },
  ];

  const drawHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, usableW, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    headers.forEach((h) => doc.text(h.label, h.x, y + 5.3));
    y += 8;
  };

  drawHeader();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(30, 41, 59);

  for (const row of rows) {
    const rowH = 8.5;
    if (y + rowH > pageH - 28) {
      doc.addPage();
      y = 14;
      drawHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(30, 41, 59);
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, usableW, rowH);
    doc.text(row.employeeId.slice(0, 12), margin + 2, y + 5.3);
    doc.text(`${row.teacherName.slice(0, 26)} (${row.department.slice(0, 14)})`, margin + 26, y + 5.3);
    doc.text(String(row.workingDays), margin + 90, y + 5.3);
    doc.text(String(row.presentDays), margin + 108, y + 5.3);
    doc.text(String(row.absentDays), margin + 126, y + 5.3);
    doc.text(String(row.lateArrivals), margin + 142, y + 5.3);
    doc.text(String(row.earlyDepartures), margin + 158, y + 5.3);
    doc.text(String(row.leaveDays), margin + 176, y + 5.3);
    doc.text(`${row.attendancePct}%`, margin + 190, y + 5.3);
    doc.text(`${row.latestArrival}/${row.latestDeparture} (${row.avgWorkingHours})`.slice(0, 22), margin + 206, y + 5.3);
    doc.text(row.remarks.slice(0, 18), margin + 244, y + 5.3);
    y += rowH;
  }

  const sigY = Math.min(pageH - 22, y + 14);
  if (sigY + 12 > pageH - 8) {
    doc.addPage();
  }
  const finalSigY = sigY + 12 > pageH - 8 ? 30 : sigY;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin + 4, finalSigY + 8, margin + 72, finalSigY + 8);
  doc.line(pageW - margin - 72, finalSigY + 8, pageW - margin - 4, finalSigY + 8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Authorized Attendance Officer Signature', margin + 4, finalSigY + 12.5);
  doc.text('Principal / Headmaster Signature & Seal', pageW - margin - 72, finalSigY + 12.5);

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${params.school.name || 'School Master'} · ${label} · Page ${p} of ${totalPages}`,
      pageW - margin,
      pageH - 6,
      { align: 'right' }
    );
  }

  const filename = `Teacher_Attendance_${params.period}_${params.anchorDateIso}.pdf`;
  return { doc, filename, label, rowCount: rows.length };
}
