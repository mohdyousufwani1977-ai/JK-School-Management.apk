import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { SchoolProfile } from '../types';
import type {
  JkHolidayCategory,
  JkHolidayItem,
  JkHolidayRegion,
} from '../types/teachersManual';
import { exportJkHolidayCalendarPdf } from '../utils/teachersManualExports';

interface JkHolidayCalendarProps {
  school: SchoolProfile;
  holidays: JkHolidayItem[];
  isAdmin: boolean;
  actorName: string;
  onSaveHoliday: (holiday: Omit<JkHolidayItem, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>;
  onDeleteHoliday: (id: string) => Promise<void>;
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

const YEAR_OPTIONS = [2025, 2026, 2027, 2028];

export const JkHolidayCalendar: React.FC<JkHolidayCalendarProps> = ({
  school,
  holidays,
  isAdmin,
  actorName,
  onSaveHoliday,
  onDeleteHoliday,
}) => {
  const now = new Date();
  const initialYear = YEAR_OPTIONS.includes(now.getFullYear()) ? now.getFullYear() : 2026;
  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth()); // 0-11
  const [categoryFilter, setCategoryFilter] = useState<'All' | JkHolidayCategory>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal state for Admin Add/Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formDate, setFormDate] = useState(`${initialYear}-01-26`);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<JkHolidayCategory>('Gazetted');
  const [formRegion, setFormRegion] = useState<JkHolidayRegion>('J&K UT');
  const [formDescription, setFormDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const yearHolidays = useMemo(() => {
    return holidays
      .filter((h) => h.year === selectedYear)
      .filter((h) => (categoryFilter === 'All' ? true : h.category === categoryFilter))
      .filter((h) => {
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          h.name.toLowerCase().includes(q) ||
          h.category.toLowerCase().includes(q) ||
          h.region.toLowerCase().includes(q) ||
          h.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [holidays, selectedYear, categoryFilter, searchTerm]);

  const holidayByDate = useMemo(() => {
    const map = new Map<string, JkHolidayItem[]>();
    holidays
      .filter((h) => h.year === selectedYear)
      .forEach((h) => {
        const list = map.get(h.date) || [];
        list.push(h);
        map.set(h.date, list);
      });
    return map;
  }, [holidays, selectedYear]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(selectedYear, selectedMonth, 1).getDay();
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const cells: Array<{
      dateIso: string | null;
      dayNum: number | null;
      isSunday: boolean;
      items: JkHolidayItem[];
    }> = [];

    for (let i = 0; i < firstDay; i++) {
      cells.push({ dateIso: null, dayNum: null, isSunday: i === 0, items: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(selectedMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateIso = `${selectedYear}-${mm}-${dd}`;
      const dow = new Date(selectedYear, selectedMonth, d).getDay();
      cells.push({
        dateIso,
        dayNum: d,
        isSunday: dow === 0,
        items: holidayByDate.get(dateIso) || [],
      });
    }
    return cells;
  }, [selectedYear, selectedMonth, holidayByDate]);

  const monthCounts = useMemo(() => {
    const allYear = holidays.filter((h) => h.year === selectedYear);
    return {
      gazetted: allYear.filter((h) => h.category === 'Gazetted').length,
      local: allYear.filter((h) => h.category === 'Local').length,
      school: allYear.filter((h) => h.category === 'School').length,
      events: allYear.filter((h) => h.category === 'Event').length,
    };
  }, [holidays, selectedYear]);

  const openAddModal = (prefillDate?: string) => {
    setEditingId(null);
    setFormDate(
      prefillDate ||
        `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-01`
    );
    setFormName('');
    setFormCategory('Gazetted');
    setFormRegion('J&K UT');
    setFormDescription('');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (item: JkHolidayItem) => {
    setEditingId(item.id);
    setFormDate(item.date);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormRegion(item.region);
    setFormDescription(item.description);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDate || !formName.trim()) {
      setFormError('Please provide both a valid date and holiday/event name.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const derivedYear = Number(formDate.slice(0, 4)) || selectedYear;
      await onSaveHoliday({
        id: editingId || undefined,
        year: derivedYear,
        date: formDate,
        name: formName.trim(),
        category: formCategory,
        region: formRegion,
        description: formDescription.trim(),
        createdBy: actorName || 'School Admin',
      });
      setSelectedYear(derivedYear);
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save holiday.');
    } finally {
      setSaving(false);
    }
  };

  const stepMonth = (delta: number) => {
    let nextMonth = selectedMonth + delta;
    let nextYear = selectedYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear = Math.max(2025, selectedYear - 1);
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear = Math.min(2028, selectedYear + 1);
    }
    setSelectedMonth(nextMonth);
    setSelectedYear(nextYear);
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
              Jammu &amp; Kashmir Holiday &amp; Academic Event Calendar ({selectedYear})
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Gazetted, Local, School holidays and Sundays are highlighted in red; special school events are highlighted in blue.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select Calendar Year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 tabular-nums"
            >
              {YEAR_OPTIONS.map((yr) => (
                <option key={yr} value={yr}>
                  Year {yr}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                exportJkHolidayCalendarPdf({
                  school,
                  year: selectedYear,
                  holidays,
                })
              }
              className="h-10 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 text-slate-600" />
              Export {selectedYear} PDF
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => openAddModal()}
                className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Holiday / Event
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics & Colour Key */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
          <div>
            <div className="text-xs font-medium text-slate-500">Gazetted Holidays</div>
            <div className="text-xl font-semibold text-red-700 tabular-nums mt-0.5">
              {monthCounts.gazetted}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Local Holidays (J&amp;K)</div>
            <div className="text-xl font-semibold text-red-700 tabular-nums mt-0.5">
              {monthCounts.local}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">School Holidays</div>
            <div className="text-xl font-semibold text-red-700 tabular-nums mt-0.5">
              {monthCounts.school}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Special School Events</div>
            <div className="text-xl font-semibold text-blue-700 tabular-nums mt-0.5">
              {monthCounts.events}
            </div>
          </div>
        </div>

        {/* Colour Coding Legend */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-red-600 inline-block" />
            Gazetted / Local / School Holiday &amp; Sundays (Red)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
            Special School Event (Blue)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-white border border-slate-300 inline-block" />
            Regular Working Day (Normal)
          </span>
        </div>
      </div>

      {/* Month Calendar Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Previous Month"
              className="w-9 h-9 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h3 className="text-base font-semibold text-slate-900 min-w-[165px] text-center tabular-nums">
              {MONTH_NAMES[selectedMonth]} {selectedYear}
            </h3>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Next Month"
              className="w-9 h-9 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <select
            aria-label="Jump to Month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700"
          >
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {WEEKDAYS.map((day, idx) => (
            <div
              key={day}
              className={`py-2.5 text-center text-xs font-semibold uppercase tracking-wide ${
                idx === 0 ? 'text-red-700' : 'text-slate-600'
              }`}
            >
              {day}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
          {calendarCells.map((cell, idx) => {
            if (!cell.dateIso || cell.dayNum === null) {
              return <div key={`blank-${idx}`} className="min-h-[88px] sm:min-h-[104px] bg-slate-50/40" />;
            }

            const hasRedHoliday = cell.items.some(
              (h) => h.category === 'Gazetted' || h.category === 'Local' || h.category === 'School'
            );
            const hasBlueEvent = cell.items.some((h) => h.category === 'Event');
            const isRedDay = cell.isSunday || hasRedHoliday;

            const cellTone = isRedDay
              ? 'bg-red-50/80'
              : hasBlueEvent
              ? 'bg-blue-50/80'
              : 'bg-white';

            const dateNumTone = isRedDay
              ? 'text-red-700 font-semibold'
              : hasBlueEvent
              ? 'text-blue-700 font-semibold'
              : 'text-slate-800 font-medium';

            return (
              <div
                key={cell.dateIso}
                onClick={() => {
                  if (isAdmin) openAddModal(cell.dateIso || undefined);
                }}
                className={`min-h-[88px] sm:min-h-[104px] p-2 flex flex-col justify-between transition-colors ${cellTone} ${
                  isAdmin ? 'cursor-pointer hover:brightness-95' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className={`text-xs sm:text-sm tabular-nums ${dateNumTone}`}>
                    {cell.dayNum}
                  </span>
                  {cell.isSunday && cell.items.length === 0 && (
                    <span className="text-[10px] font-medium text-red-600">Sunday</span>
                  )}
                </div>

                <div className="space-y-1 mt-1">
                  {cell.items.map((item) => {
                    const isEvent = item.category === 'Event';
                    return (
                      <div
                        key={item.id}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          if (isAdmin) openEditModal(item);
                        }}
                        title={`${item.name} (${item.category} · ${item.region})`}
                        className={`text-[11px] leading-tight font-medium px-1.5 py-1 rounded ${
                          isEvent
                            ? 'bg-blue-100/90 text-blue-900'
                            : 'bg-red-100/90 text-red-900'
                        }`}
                      >
                        <div className="line-clamp-2">{item.name}</div>
                        <div className="text-[9px] opacity-80 mt-0.5">{item.category}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Year-Wise Holiday & Event Register Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Gazetted', 'Local', 'School', 'Event'] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat === 'Event' ? 'School Events' : cat}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search holiday or region..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-sm text-slate-800 placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Day</th>
                <th className="py-3 px-4">Holiday / Event Name</th>
                <th className="py-3 px-4">Category &amp; Region</th>
                <th className="py-3 px-4">Notes</th>
                {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {yearHolidays.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-8 px-4 text-center text-slate-500">
                    No holidays or school events match this filter for {selectedYear}.
                  </td>
                </tr>
              ) : (
                yearHolidays.map((item) => {
                  const isEvent = item.category === 'Event';
                  const dayLabel = new Date(`${item.date}T00:00:00`).toLocaleDateString('en-IN', {
                    weekday: 'short',
                  });
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td
                        className={`py-3 px-4 font-medium tabular-nums whitespace-nowrap ${
                          isEvent ? 'text-blue-700' : 'text-red-700'
                        }`}
                      >
                        {item.date}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{dayLabel}</td>
                      <td
                        className={`py-3 px-4 font-semibold ${
                          isEvent ? 'text-blue-800' : 'text-red-800'
                        }`}
                      >
                        {item.name}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        <span className={isEvent ? 'text-blue-700 font-medium' : 'text-red-700 font-medium'}>
                          {item.category}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span>{item.region}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={item.description}>
                        {item.description || '—'}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              title="Edit holiday"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteHoliday(item.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Delete holiday"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Add / Edit Holiday Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-700" />
                <h3 className="text-base font-semibold text-slate-900">
                  {editingId ? 'Edit Holiday / Event' : 'Add J&K Holiday or School Event'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as JkHolidayCategory)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                  >
                    <option value="Gazetted">Gazetted Holiday (Red)</option>
                    <option value="Local">Local Holiday (Red)</option>
                    <option value="School">School Holiday (Red)</option>
                    <option value="Event">Special School Event (Blue)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Holiday / Event Title
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Eid-ul-Fitr or Annual Sports Day"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Province / Applicability
                </label>
                <select
                  value={formRegion}
                  onChange={(e) => setFormRegion(e.target.value as JkHolidayRegion)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                >
                  <option value="J&K UT">J&amp;K UT (All Districts)</option>
                  <option value="Kashmir Province">Kashmir Province</option>
                  <option value="Jammu Province">Jammu Province</option>
                  <option value="School">School Level Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description / Notification Order Reference
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Optional Government Order no., moon-sighting note, or event details"
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Entry' : 'Save to Calendar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
