import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3, TrendingUp } from 'lucide-react';
import type { AttendanceRecord, Student } from '../types';

interface AttendanceTrendD3ChartProps {
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  selectedDate: string;
  selectedClass: string;
  selectedSection: string;
}

interface DayPoint {
  dateIso: string;
  shortLabel: string;
  fullLabel: string;
  percentage: number;
  present: number;
  absent: number;
  late: number;
  totalMarked: number;
  totalStudents: number;
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  const dt =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatAxisDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function formatFullDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getBarColor(point: DayPoint): string {
  if (point.totalMarked === 0) return '#cbd5e1';
  if (point.percentage >= 85) return '#059669'; // Emerald - high engagement
  if (point.percentage >= 75) return '#4f46e5'; // Indigo - meets target
  if (point.percentage >= 60) return '#d97706'; // Amber - watch
  return '#e11d48'; // Rose - intervention needed
}

export const AttendanceTrendD3Chart: React.FC<AttendanceTrendD3ChartProps> = ({
  students,
  attendanceRecords,
  selectedDate,
  selectedClass,
  selectedSection,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Default to School-Wide & 30-Day Bar Chart so principals monitor school-wide engagement
  const [scope, setScope] = useState<'school' | 'class'>('school');
  const [windowDays, setWindowDays] = useState<30 | 7>(30);
  const [hovered, setHovered] = useState<DayPoint | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(720);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.max(320, Math.floor(el.clientWidth));
      setChartWidth(next);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scopedStudents = useMemo(() => {
    const active = students.filter((s) => s.status !== 'Transferred' && s.status !== 'Archived');
    if (scope === 'school') return active;
    return active.filter(
      (s) =>
        String(s.classNumber) === String(selectedClass) &&
        String(s.section).toUpperCase() === String(selectedSection).toUpperCase()
    );
  }, [students, scope, selectedClass, selectedSection]);

  const trendData: DayPoint[] = useMemo(() => {
    const scopedIdSet = new Set(scopedStudents.map((s) => s.id));
    const totalStudents = scopedStudents.length;

    // Index records by date for O(N) performance over 30 days
    const byDate = new Map<string, AttendanceRecord[]>();
    for (const rec of attendanceRecords) {
      if (scope === 'class' && !scopedIdSet.has(rec.studentId)) continue;
      const list = byDate.get(rec.date);
      if (list) list.push(rec);
      else byDate.set(rec.date, [rec]);
    }

    return Array.from({ length: windowDays }, (_, i) => {
      const dateIso = shiftIsoDate(selectedDate, i - (windowDays - 1));
      const dayRecords = byDate.get(dateIso) || [];
      const present = dayRecords.filter((r) => r.status === 'Present').length;
      const late = dayRecords.filter((r) => r.status === 'Late').length;
      const attended = present + late;
      const absent = dayRecords.filter((r) => r.status === 'Absent').length;
      const totalMarked = dayRecords.length;
      const denominator = totalMarked > 0 ? totalMarked : totalStudents;
      const percentage =
        denominator > 0 && totalMarked > 0
          ? Math.round((attended / denominator) * 1000) / 10
          : 0;

      return {
        dateIso,
        shortLabel: formatAxisDate(dateIso),
        fullLabel: formatFullDate(dateIso),
        percentage,
        present: attended,
        absent,
        late,
        totalMarked,
        totalStudents,
      };
    });
  }, [attendanceRecords, scopedStudents, selectedDate, scope, windowDays]);

  const summaryStats = useMemo(() => {
    const markedDays = trendData.filter((d) => d.totalMarked > 0);
    if (markedDays.length === 0) {
      return { avgPct: 0, markedCount: 0, peakDay: null as DayPoint | null, belowTargetDays: 0 };
    }
    const sum = markedDays.reduce((acc, d) => acc + d.percentage, 0);
    const avgPct = Math.round((sum / markedDays.length) * 10) / 10;
    const peakDay = markedDays.reduce((best, cur) => (cur.percentage > best.percentage ? cur : best), markedDays[0]);
    const belowTargetDays = markedDays.filter((d) => d.percentage < 75).length;
    return { avgPct, markedCount: markedDays.length, peakDay, belowTargetDays };
  }, [trendData]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const width = chartWidth;
    const height = 250;
    const margin = { top: 22, right: 20, bottom: 42, left: 46 };
    const innerW = Math.max(180, width - margin.left - margin.right);
    const innerH = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scaleBand<string>()
      .domain(trendData.map((d) => d.dateIso))
      .range([0, innerW])
      .padding(windowDays === 30 ? 0.24 : 0.36);

    const y = d3.scaleLinear().domain([0, 100]).range([innerH, 0]);

    // Horizontal gridlines
    const yTicks = [0, 25, 50, 75, 100];
    g.selectAll('.grid-line')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', (d) => y(d))
      .attr('y2', (d) => y(d))
      .attr('stroke', (d) => (d === 75 ? '#f59e0b' : '#e2e8f0'))
      .attr('stroke-opacity', (d) => (d === 75 ? 0.75 : 0.8))
      .attr('stroke-dasharray', (d) => (d === 75 ? '5 4' : '2 3'))
      .attr('stroke-width', (d) => (d === 75 ? 1.5 : 1));

    // 75% benchmark label
    g.append('text')
      .attr('x', innerW - 2)
      .attr('y', y(75) - 6)
      .attr('text-anchor', 'end')
      .attr('fill', '#d97706')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .text('75% Engagement Target');

    // Y axis
    const yAxis = d3
      .axisLeft(y)
      .tickValues(yTicks)
      .tickFormat((d) => `${d}%`);
    g.append('g')
      .call(yAxis)
      .call((axis) => axis.select('.domain').remove())
      .call((axis) => axis.selectAll('line').remove())
      .call((axis) =>
        axis
          .selectAll('text')
          .attr('fill', '#64748b')
          .attr('font-size', '10px')
          .attr('font-family', 'JetBrains Mono, monospace')
      );

    // X axis (thin tick interval on 30-day view so labels never collide)
    const tickInterval = windowDays === 30 ? (width < 560 ? 6 : 4) : 1;
    const xTickValues = trendData
      .filter((_, idx) => idx === 0 || idx === trendData.length - 1 || idx % tickInterval === 0)
      .map((d) => d.dateIso);

    const dateLabelMap = new Map(trendData.map((d) => [d.dateIso, d.shortLabel]));
    const xAxis = d3
      .axisBottom(x)
      .tickValues(xTickValues)
      .tickFormat((iso) => dateLabelMap.get(String(iso)) || String(iso))
      .tickSizeOuter(0);

    g.append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(xAxis)
      .call((axis) => axis.select('.domain').attr('stroke', '#cbd5e1'))
      .call((axis) => axis.selectAll('line').attr('stroke', '#cbd5e1'))
      .call((axis) =>
        axis
          .selectAll('text')
          .attr('fill', '#475569')
          .attr('font-size', '10px')
          .attr('font-weight', '600')
          .attr('dy', '1.1em')
      );

    // Subtle background tracks for unmarked days
    g.selectAll('.bar-track')
      .data(trendData)
      .enter()
      .append('rect')
      .attr('class', 'bar-track')
      .attr('x', (d) => x(d.dateIso) ?? 0)
      .attr('y', 0)
      .attr('width', x.bandwidth())
      .attr('height', innerH)
      .attr('rx', Math.min(4, x.bandwidth() / 2))
      .attr('fill', '#f1f5f9')
      .attr('opacity', 0.45);

    // D3.js Animated Bar Chart
    const bars = g
      .selectAll<SVGRectElement, DayPoint>('.attendance-bar')
      .data(trendData)
      .enter()
      .append('rect')
      .attr('class', 'attendance-bar')
      .attr('x', (d) => x(d.dateIso) ?? 0)
      .attr('width', x.bandwidth())
      .attr('y', innerH)
      .attr('height', 0)
      .attr('rx', Math.min(4, x.bandwidth() / 2))
      .attr('fill', (d) => getBarColor(d))
      .style('cursor', 'pointer')
      .on('mouseenter', function (_event, d) {
        d3.select(this).attr('opacity', 0.85).attr('stroke', '#0f172a').attr('stroke-width', 1.5);
        setHovered(d);
      })
      .on('mouseleave', function () {
        d3.select(this).attr('opacity', 1).attr('stroke', 'none');
        setHovered(null);
      })
      .on('click', (_event, d) => {
        setHovered(d);
      });

    bars
      .transition()
      .duration(420)
      .delay((_, i) => i * 8)
      .attr('y', (d) => (d.totalMarked > 0 ? y(d.percentage) : innerH - 3))
      .attr('height', (d) => (d.totalMarked > 0 ? Math.max(3, innerH - y(d.percentage)) : 3));

    // Value labels on 7-day mode (clean & uncluttered)
    if (windowDays === 7) {
      g.selectAll('.bar-label')
        .data(trendData.filter((d) => d.totalMarked > 0))
        .enter()
        .append('text')
        .attr('x', (d) => (x(d.dateIso) ?? 0) + x.bandwidth() / 2)
        .attr('y', (d) => Math.max(10, y(d.percentage) - 5))
        .attr('text-anchor', 'middle')
        .attr('fill', '#1e293b')
        .attr('font-size', '10px')
        .attr('font-weight', '700')
        .text((d) => `${Math.round(d.percentage)}%`);
    }
  }, [trendData, chartWidth, windowDays]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Daily Student Attendance Trends (Last {windowDays} Days)</span>
              <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                Avg: {summaryStats.avgPct}%
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive D3.js bar chart for principals to monitor{' '}
              {scope === 'school'
                ? `school-wide engagement (${scopedStudents.length} active students)`
                : `Class ${selectedClass}-${selectedSection} (${scopedStudents.length} students)`}
              {' · '}
              {summaryStats.markedCount} marked {summaryStats.markedCount === 1 ? 'day' : 'days'}
              {summaryStats.belowTargetDays > 0 && (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {' · '}
                  {summaryStats.belowTargetDays} day(s) below 75%
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setWindowDays(30)}
              className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                windowDays === 30
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              30 Days
            </button>
            <button
              type="button"
              onClick={() => setWindowDays(7)}
              className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                windowDays === 7
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              7 Days
            </button>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScope('school')}
              className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                scope === 'school'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              School-Wide
            </button>
            <button
              type="button"
              onClick={() => setScope('class')}
              className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                scope === 'class'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Class {selectedClass}-{selectedSection}
            </button>
          </div>
        </div>
      </div>

      {/* Hover / Selected Day Inspector */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 text-xs">
        {hovered ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 dark:text-slate-200">
            <span className="font-bold text-slate-900 dark:text-white">{hovered.fullLabel}</span>
            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {hovered.totalMarked > 0 ? `${hovered.percentage}%` : 'No Attendance Marked'}
            </span>
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
              Present: {hovered.present}
            </span>
            <span className="text-rose-600 dark:text-rose-400 font-semibold tabular-nums">
              Absent: {hovered.absent}
            </span>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Marked: {hovered.totalMarked}/{hovered.totalStudents}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
            <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
            <span>
              Hover or tap any daily bar to inspect exact present/absent counts.
              {summaryStats.peakDay && (
                <strong className="ml-1.5 text-slate-700 dark:text-slate-200">
                  Peak: {summaryStats.peakDay.shortLabel} ({summaryStats.peakDay.percentage}%)
                </strong>
              )}
            </span>
          </div>
        )}

        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> ≥85%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600" /> 75–84%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" /> 60–74%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" /> &lt;60%
          </span>
        </div>
      </div>

      <div ref={containerRef} className="w-full overflow-x-auto">
        <svg
          ref={svgRef}
          role="img"
          aria-label={`D3.js bar chart showing daily student attendance trends over the last ${windowDays} days`}
          className="block w-full"
        />
      </div>
    </div>
  );
};
