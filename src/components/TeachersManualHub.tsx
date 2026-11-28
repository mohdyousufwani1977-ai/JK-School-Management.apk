import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  Camera,
  CheckCircle2,
  CloudOff,
  Download,
  Edit3,
  FileSpreadsheet,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  SchoolProfile,
  TeacherAttendanceRecord,
  TeacherLeaveApplication,
  TeacherProfile,
  User,
  UserRole,
} from '../types';
import type { TabType } from './Sidebar';
import {
  TEACHERS_MANUAL_SECTIONS,
  type JkHolidayItem,
  type MultiSchoolProfile,
  type TeachersManualEntry,
  type TeachersManualOfflineMutation,
  type TeachersManualSectionId,
} from '../types/teachersManual';
import { apiFetch } from '../utils/apiConfig';
import {
  downloadTeachersManualBackupJson,
  exportAttendanceAndManualExcel,
  exportTeachersManualPdf,
} from '../utils/teachersManualExports';
import { JkHolidayCalendar } from './JkHolidayCalendar';
import { TeacherAttendanceCalendar } from './TeacherAttendanceCalendar';

interface TeachersManualHubProps {
  school: SchoolProfile;
  teachers: TeacherProfile[];
  teacherAttendance: TeacherAttendanceRecord[];
  leaveApplications: TeacherLeaveApplication[];
  currentUser: User;
  effectiveRole: UserRole;
  isOffline: boolean;
  onSaveTeacherAttendance: (record: TeacherAttendanceRecord) => void;
  onNavigateTab: (tab: TabType) => void;
  onUpdateSchool: React.Dispatch<React.SetStateAction<SchoolProfile>>;
}

type HubView = 'dashboard' | 'manual' | 'holidays' | 'attendance-calendar' | 'admin';

const LOCAL_CACHE_KEY = 'schoolmaster_teachers_manual_cache_v1';
const OFFLINE_QUEUE_KEY = 'schoolmaster_teachers_manual_queue_v1';

export const TeachersManualHub: React.FC<TeachersManualHubProps> = ({
  school,
  teachers,
  teacherAttendance,
  leaveApplications,
  currentUser,
  effectiveRole,
  isOffline,
  onSaveTeacherAttendance,
  onNavigateTab,
  onUpdateSchool,
}) => {
  const isAdmin = effectiveRole !== 'teacher';
  const [activeView, setActiveView] = useState<HubView>('dashboard');
  const [activeSection, setActiveSection] = useState<TeachersManualSectionId>('daily_diary');

  const [holidays, setHolidays] = useState<JkHolidayItem[]>([]);
  const [manualRecords, setManualRecords] = useState<TeachersManualEntry[]>([]);
  const [schools, setSchools] = useState<MultiSchoolProfile[]>([]);
  const [activeSchoolId, setActiveSchoolId] = useState<string>('school-primary-1');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<TeachersManualOfflineMutation[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Record Add/Edit Modal
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [recTeacherName, setRecTeacherName] = useState(currentUser.name || '');
  const [recClassName, setRecClassName] = useState('Class 8');
  const [recSubject, setRecSubject] = useState('Science');
  const [recTitle, setRecTitle] = useState('');
  const [recDetails, setRecDetails] = useState('');
  const [recRemarks, setRecRemarks] = useState('');
  const [recStatus, setRecStatus] = useState('Completed');

  // New School Modal (Admin)
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newSchoolUdise, setNewSchoolUdise] = useState('');
  const [newSchoolZone, setNewSchoolZone] = useState('');
  const [newSchoolDistrict, setNewSchoolDistrict] = useState(school.district || 'Baramulla, J&K');
  const [newSchoolPrincipal, setNewSchoolPrincipal] = useState(school.headTeacherName || '');

  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const persistLocalCache = useCallback(
    (nextHolidays: JkHolidayItem[], nextRecords: TeachersManualEntry[], nextSchools: MultiSchoolProfile[]) => {
      try {
        localStorage.setItem(
          LOCAL_CACHE_KEY,
          JSON.stringify({
            holidays: nextHolidays,
            manualRecords: nextRecords,
            schools: nextSchools,
            updatedAt: new Date().toISOString(),
          })
        );
      } catch {
        // ignore quota errors
      }
    },
    []
  );

  const persistQueue = useCallback((queue: TeachersManualOfflineMutation[]) => {
    setOfflineQueue(queue);
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const fetchServerState = useCallback(async () => {
    try {
      const res = await apiFetch('/api/teachers-manual/state');
      if (!res.ok) throw new Error('Unable to load Teachers Manual records.');
      const data = await res.json();
      const loadedHolidays: JkHolidayItem[] = Array.isArray(data.holidays) ? data.holidays : [];
      const loadedRecords: TeachersManualEntry[] = Array.isArray(data.manualRecords) ? data.manualRecords : [];
      const loadedSchools: MultiSchoolProfile[] = Array.isArray(data.schools) ? data.schools : [];
      setHolidays(loadedHolidays);
      setManualRecords(loadedRecords);
      setSchools(loadedSchools);
      if (loadedSchools.length > 0 && !loadedSchools.some((s) => s.id === activeSchoolId)) {
        setActiveSchoolId(loadedSchools[0].id);
      }
      persistLocalCache(loadedHolidays, loadedRecords, loadedSchools);
    } catch {
      // Load offline cache gracefully
      try {
        const cachedRaw = localStorage.getItem(LOCAL_CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (Array.isArray(cached.holidays)) setHolidays(cached.holidays);
          if (Array.isArray(cached.manualRecords)) setManualRecords(cached.manualRecords);
          if (Array.isArray(cached.schools)) setSchools(cached.schools);
        }
      } catch {
        // ignore
      }
    } finally {
      setLoading(false);
    }
  }, [activeSchoolId, persistLocalCache]);

  const flushOfflineQueue = useCallback(async () => {
    if (isOffline || offlineQueue.length === 0) return;
    setSyncing(true);
    try {
      const res = await apiFetch('/api/teachers-manual/sync-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SchoolMaster-Role': effectiveRole,
        },
        body: JSON.stringify({
          mutations: offlineQueue.map((m) => ({ kind: m.kind, payload: m.payload })),
        }),
      });
      if (!res.ok) throw new Error('Sync failed.');
      const data = await res.json();
      setHolidays(data.holidays || []);
      setManualRecords(data.manualRecords || []);
      setSchools(data.schools || []);
      persistLocalCache(data.holidays || [], data.manualRecords || [], data.schools || []);
      persistQueue([]);
      showToast('ok', `Synced ${data.applied || offlineQueue.length} offline record(s) to server.`);
    } catch {
      showToast('err', 'Offline records remain safely queued and will sync when connection resumes.');
    } finally {
      setSyncing(false);
    }
  }, [isOffline, offlineQueue, effectiveRole, persistLocalCache, persistQueue, showToast]);

  useEffect(() => {
    void fetchServerState();
  }, [fetchServerState]);

  useEffect(() => {
    if (!isOffline && offlineQueue.length > 0) {
      void flushOfflineQueue();
    }
  }, [isOffline, offlineQueue.length, flushOfflineQueue]);

  // Dashboard Metrics
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonthKey = todayIso.slice(0, 7);

  const dashboardStats = useMemo(() => {
    const todayRecs = teacherAttendance.filter((r) => r.date === todayIso);
    const presentToday = todayRecs.filter(
      (r) =>
        r.status === 'Present' ||
        r.status === 'Late' ||
        r.status === 'Late Arrival' ||
        r.status === 'On Duty (OD)'
    ).length;
    const absentToday = todayRecs.filter((r) => r.status === 'Absent').length;
    const onLeaveToday = Math.max(
      todayRecs.filter((r) => r.status.toLowerCase().includes('leave')).length,
      leaveApplications.filter(
        (l) =>
          l.deletedStatus !== 'Deleted' &&
          l.status === 'Approved' &&
          l.startDate <= todayIso &&
          l.endDate >= todayIso
      ).length
    );

    const monthRecs = teacherAttendance.filter((r) => r.date.startsWith(currentMonthKey));
    const monthPresent = monthRecs.filter(
      (r) =>
        r.status === 'Present' ||
        r.status === 'Late' ||
        r.status === 'Late Arrival' ||
        r.status === 'Half Day' ||
        r.status === 'On Duty (OD)'
    ).length;
    const monthlyPct =
      monthRecs.length > 0 ? Math.round((monthPresent / monthRecs.length) * 100) : 0;

    const upcomingHolidays = holidays
      .filter((h) => h.category !== 'Event' && h.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    const upcomingEvents = holidays
      .filter((h) => h.category === 'Event' && h.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    const todaysHoliday = holidays.find((h) => h.date === todayIso);

    return {
      totalTeachers: teachers.length,
      presentToday,
      absentToday,
      onLeaveToday,
      monthlyPct,
      upcomingHolidays,
      upcomingEvents,
      todaysHoliday,
    };
  }, [teachers, teacherAttendance, leaveApplications, holidays, todayIso, currentMonthKey]);

  const activeSectionMeta = useMemo(
    () =>
      TEACHERS_MANUAL_SECTIONS.find((s) => s.id === activeSection) ||
      TEACHERS_MANUAL_SECTIONS[0],
    [activeSection]
  );

  const visibleSectionRecords = useMemo(() => {
    return manualRecords
      .filter((r) => r.section === activeSection)
      .filter((r) => {
        if (isAdmin) return true;
        return (
          r.teacherName.toLowerCase() === (currentUser.name || '').toLowerCase() ||
          r.teacherId === currentUser.id ||
          r.teacherId === currentUser.employeeId
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [manualRecords, activeSection, isAdmin, currentUser]);

  const sectionCounts = useMemo(() => {
    const map: Record<string, number> = {};
    TEACHERS_MANUAL_SECTIONS.forEach((s) => {
      map[s.id] = manualRecords.filter((r) => r.section === s.id).length;
    });
    return map;
  }, [manualRecords]);

  // CRUD: Holidays
  const handleSaveHoliday = async (
    payload: Omit<JkHolidayItem, 'id' | 'updatedAt'> & { id?: string }
  ) => {
    const optimistic: JkHolidayItem = {
      ...payload,
      id: payload.id || `jk-hol-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };

    if (isOffline) {
      const next = [
        ...holidays.filter((h) => h.id !== optimistic.id),
        optimistic,
      ].sort((a, b) => a.date.localeCompare(b.date));
      setHolidays(next);
      persistLocalCache(next, manualRecords, schools);
      persistQueue([
        ...offlineQueue,
        {
          id: `mut-${Date.now()}`,
          kind: 'upsert_holiday',
          payload: optimistic as unknown as Record<string, unknown>,
          queuedAt: new Date().toISOString(),
        },
      ]);
      showToast('ok', 'Holiday saved offline — queued for automatic sync.');
      return;
    }

    const isEdit = Boolean(payload.id);
    const res = await apiFetch(
      isEdit ? `/api/teachers-manual/holidays/${encodeURIComponent(payload.id!)}` : '/api/teachers-manual/holidays',
      {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SchoolMaster-Role': effectiveRole,
        },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save holiday.');
    setHolidays(data.holidays || []);
    persistLocalCache(data.holidays || [], manualRecords, schools);
    showToast('ok', isEdit ? 'Calendar entry updated.' : 'Added to J&K Holiday Calendar.');
  };

  const handleDeleteHoliday = async (id: string) => {
    if (isOffline) {
      const next = holidays.filter((h) => h.id !== id);
      setHolidays(next);
      persistLocalCache(next, manualRecords, schools);
      persistQueue([
        ...offlineQueue,
        {
          id: `mut-${Date.now()}`,
          kind: 'delete_holiday',
          payload: { id },
          queuedAt: new Date().toISOString(),
        },
      ]);
      showToast('ok', 'Deletion queued for sync.');
      return;
    }

    const res = await apiFetch(`/api/teachers-manual/holidays/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'X-SchoolMaster-Role': effectiveRole },
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('err', data.error || 'Unable to delete holiday.');
      return;
    }
    setHolidays(data.holidays || []);
    persistLocalCache(data.holidays || [], manualRecords, schools);
    showToast('ok', 'Holiday entry removed.');
  };

  // CRUD: Manual Records
  const openAddRecordModal = () => {
    setEditingRecordId(null);
    setRecDate(todayIso);
    setRecTeacherName(currentUser.name || teachers[0]?.name || 'Teacher');
    setRecClassName('Class 8');
    setRecSubject('Science');
    setRecTitle('');
    setRecDetails('');
    setRecRemarks('');
    setRecStatus(activeSectionMeta.defaultStatus);
    setIsRecordModalOpen(true);
  };

  const openEditRecordModal = (entry: TeachersManualEntry) => {
    setEditingRecordId(entry.id);
    setRecDate(entry.date);
    setRecTeacherName(entry.teacherName);
    setRecClassName(entry.className);
    setRecSubject(entry.subject);
    setRecTitle(entry.title);
    setRecDetails(entry.details);
    setRecRemarks(entry.remarks);
    setRecStatus(entry.status);
    setIsRecordModalOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim()) return;

    const currentSchool =
      schools.find((s) => s.id === activeSchoolId) || schools[0];
    const entry: TeachersManualEntry = {
      id: editingRecordId || `tm-${Date.now()}`,
      section: activeSection,
      date: recDate,
      teacherId: currentUser.employeeId || currentUser.id || 'STAFF',
      teacherName: recTeacherName.trim() || currentUser.name || 'Teacher',
      className: recClassName.trim() || 'All Classes',
      subject: recSubject.trim() || 'General',
      title: recTitle.trim(),
      details: recDetails.trim(),
      remarks: recRemarks.trim(),
      status: recStatus.trim() || activeSectionMeta.defaultStatus,
      schoolId: currentSchool?.id || 'school-primary-1',
      schoolName: currentSchool?.name || school.name,
      academicSession: school.academicSession || '2026-2027',
      updatedAt: new Date().toISOString(),
      pendingOfflineSync: isOffline,
    };

    if (isOffline) {
      const next = [entry, ...manualRecords.filter((r) => r.id !== entry.id)];
      setManualRecords(next);
      persistLocalCache(holidays, next, schools);
      persistQueue([
        ...offlineQueue,
        {
          id: `mut-${Date.now()}`,
          kind: 'upsert_record',
          payload: entry as unknown as Record<string, unknown>,
          queuedAt: new Date().toISOString(),
        },
      ]);
      setIsRecordModalOpen(false);
      showToast('ok', 'Saved offline — will automatically sync when internet returns.');
      return;
    }

    try {
      const isEdit = Boolean(editingRecordId);
      const res = await apiFetch(
        isEdit ? `/api/teachers-manual/records/${encodeURIComponent(editingRecordId!)}` : '/api/teachers-manual/records',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-SchoolMaster-Role': effectiveRole,
          },
          body: JSON.stringify(entry),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save record.');
      setManualRecords(data.manualRecords || []);
      persistLocalCache(holidays, data.manualRecords || [], schools);
      setIsRecordModalOpen(false);
      showToast('ok', isEdit ? 'Manual entry updated.' : 'Entry saved to Digital Teachers Manual.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to save manual record.');
    }
  };

  const handleDeleteRecord = async (id: string) => {
    if (isOffline) {
      const next = manualRecords.filter((r) => r.id !== id);
      setManualRecords(next);
      persistLocalCache(holidays, next, schools);
      persistQueue([
        ...offlineQueue,
        {
          id: `mut-${Date.now()}`,
          kind: 'delete_record',
          payload: { id },
          queuedAt: new Date().toISOString(),
        },
      ]);
      showToast('ok', 'Record deleted locally and queued for sync.');
      return;
    }

    try {
      const res = await apiFetch(`/api/teachers-manual/records/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'X-SchoolMaster-Role': effectiveRole },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setManualRecords(data.manualRecords || []);
      persistLocalCache(holidays, data.manualRecords || [], schools);
      showToast('ok', 'Record removed.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to delete record.');
    }
  };

  // Multi-school Add & Switch
  const handleAddSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchoolName.trim()) return;
    try {
      const res = await apiFetch('/api/teachers-manual/schools', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SchoolMaster-Role': effectiveRole,
        },
        body: JSON.stringify({
          name: newSchoolName.trim(),
          udiseCode: newSchoolUdise.trim(),
          zone: newSchoolZone.trim(),
          district: newSchoolDistrict.trim(),
          academicSession: school.academicSession || '2026-2027',
          principalName: newSchoolPrincipal.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to add school.');
      setSchools(data.schools || []);
      persistLocalCache(holidays, manualRecords, data.schools || []);
      if (data.school?.id) setActiveSchoolId(data.school.id);
      setNewSchoolName('');
      setNewSchoolUdise('');
      setNewSchoolZone('');
      showToast('ok', 'School profile added.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save school profile.');
    }
  };

  const handleSwitchActiveSchool = (schoolId: string) => {
    setActiveSchoolId(schoolId);
    const chosen = schools.find((s) => s.id === schoolId);
    if (chosen && isAdmin) {
      onUpdateSchool((prev) => ({
        ...prev,
        name: chosen.name,
        code: chosen.udiseCode || prev.code,
        district: chosen.district || prev.district,
        academicSession: chosen.academicSession || prev.academicSession,
        headTeacherName: chosen.principalName || prev.headTeacherName,
      }));
    }
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiFetch('/api/teachers-manual/backup/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SchoolMaster-Role': effectiveRole,
        },
        body: JSON.stringify({
          holidays: parsed.holidays,
          manualRecords: parsed.manualRecords,
          schools: parsed.schools,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Backup restore failed.');
      setHolidays(data.holidays || []);
      setManualRecords(data.manualRecords || []);
      setSchools(data.schools || []);
      persistLocalCache(data.holidays || [], data.manualRecords || [], data.schools || []);
      showToast('ok', 'Backup restored successfully.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Invalid JSON backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const navTabs: Array<{ id: HubView; label: string; icon: React.ElementType; adminOnly?: boolean }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'manual', label: 'Digital Teachers Manual', icon: BookOpen },
    { id: 'holidays', label: 'J&K Holiday Calendar', icon: CalendarDays },
    { id: 'attendance-calendar', label: 'Attendance Calendar', icon: Calendar },
    { id: 'admin', label: 'Admin Control Panel', icon: Shield, adminOnly: true },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-10">
      {/* Unified Header */}
      <header className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
              Teachers Manual &amp; Smart Attendance Management
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {school.name} · Session {school.academicSession || '2026-2027'} · Role:{' '}
              <span className="font-medium text-slate-800">
                {effectiveRole === 'teacher' ? 'Teacher' : 'Admin / Headmaster'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {schools.length > 1 && (
              <select
                aria-label="Active School"
                value={activeSchoolId}
                onChange={(e) => handleSwitchActiveSchool(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-800"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            {offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={() => void flushOfflineQueue()}
                disabled={isOffline || syncing}
                className="h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {isOffline ? <CloudOff className="w-3.5 h-3.5" /> : <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />}
                {offlineQueue.length} Pending Sync
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigateTab('digital-staff-attendance')}
              className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              Face Attendance
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <nav className="flex flex-wrap items-center gap-1.5 mt-5 pt-4 border-t border-slate-100">
          {navTabs.map((tab) => {
            if (tab.adminOnly && !isAdmin) return null;
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={`h-9 px-3.5 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Loading Teachers Manual &amp; Jammu &amp; Kashmir Holiday Calendar...
        </div>
      ) : null}

      {/* 1. OVERVIEW DASHBOARD */}
      {!loading && activeView === 'dashboard' && (
        <div className="space-y-6">
          {/* Today's Notification Reminder Strip */}
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <Bell className="w-4 h-4 text-slate-700 shrink-0 mt-0.5 sm:mt-0" />
              <p className="text-sm text-slate-700">
                {dashboardStats.todaysHoliday ? (
                  <>
                    <strong className={dashboardStats.todaysHoliday.category === 'Event' ? 'text-blue-700' : 'text-red-700'}>
                      Today ({todayIso}): {dashboardStats.todaysHoliday.name}
                    </strong>{' '}
                    · {dashboardStats.todaysHoliday.category} ({dashboardStats.todaysHoliday.region})
                  </>
                ) : (
                  <>
                    <strong className="text-slate-900">Daily Reminder ({todayIso}):</strong>{' '}
                    Complete face recognition check-in and update today’s teaching diary before dismissal.
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('manual')}
              className="text-sm font-medium text-slate-900 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              Open Teachers Manual <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">Total Teachers</div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {dashboardStats.totalTeachers}
              </div>
              <div className="text-xs text-slate-500 mt-1">Registered faculty</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">Present Today</div>
              <div className="text-2xl font-semibold text-emerald-700 tabular-nums mt-1">
                {dashboardStats.presentToday}
              </div>
              <div className="text-xs text-slate-500 mt-1">Checked in today</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">Absent Today</div>
              <div className="text-2xl font-semibold text-red-700 tabular-nums mt-1">
                {dashboardStats.absentToday}
              </div>
              <div className="text-xs text-slate-500 mt-1">Marked absent</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">On Leave</div>
              <div className="text-2xl font-semibold text-blue-700 tabular-nums mt-1">
                {dashboardStats.onLeaveToday}
              </div>
              <div className="text-xs text-slate-500 mt-1">Approved / marked leave</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 md:col-span-1">
              <div className="text-xs font-medium text-slate-500">Monthly Attendance</div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {dashboardStats.monthlyPct}%
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">{currentMonthKey}</div>
            </div>
          </div>

          {/* Upcoming J&K Holidays & School Events */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Upcoming J&amp;K Gazetted &amp; Local Holidays
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveView('holidays')}
                  className="text-xs font-medium text-slate-700 hover:text-slate-900"
                >
                  View Full Calendar
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {dashboardStats.upcomingHolidays.length === 0 ? (
                  <p className="p-5 text-sm text-slate-500">No upcoming holidays scheduled.</p>
                ) : (
                  dashboardStats.upcomingHolidays.map((h) => (
                    <div key={h.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-red-800 truncate">{h.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {h.category} · {h.region}
                        </div>
                      </div>
                      <div className="text-xs font-semibold text-red-700 tabular-nums shrink-0">
                        {h.date}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Upcoming School Activities &amp; Special Events
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveView('holidays')}
                  className="text-xs font-medium text-slate-700 hover:text-slate-900"
                >
                  Manage Events
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {dashboardStats.upcomingEvents.length === 0 ? (
                  <p className="p-5 text-sm text-slate-500">No upcoming school events scheduled.</p>
                ) : (
                  dashboardStats.upcomingEvents.map((ev) => (
                    <div key={ev.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-blue-800 truncate">{ev.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {ev.description || 'School Event'}
                        </div>
                      </div>
                      <div className="text-xs font-semibold text-blue-700 tabular-nums shrink-0">
                        {ev.date}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Digital Teachers Manual 10-Section Quick Grid */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Digital Teachers Manual Sections (10 Registers)
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportTeachersManualPdf({
                      school,
                      entries: manualRecords,
                      sectionFilter: 'all',
                    })
                  }
                  className="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Complete Manual PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportAttendanceAndManualExcel({
                      school,
                      monthKey: currentMonthKey,
                      teachers,
                      attendanceRecords: teacherAttendance,
                      manualRecords,
                      holidays,
                    })
                  }
                  className="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  Excel Export
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:gap-px bg-slate-200">
              {TEACHERS_MANUAL_SECTIONS.map((sec, idx) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(sec.id);
                    setActiveView('manual');
                  }}
                  className="bg-white hover:bg-slate-50 p-4 text-left transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="text-xs font-medium text-slate-400 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1">
                      {sec.shortTitle}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 mt-3 tabular-nums">
                    {sectionCounts[sec.id] || 0} record(s)
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. DIGITAL TEACHERS MANUAL (ALL 10 SECTIONS) */}
      {!loading && activeView === 'manual' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 10-Section Directory Sidebar */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Teachers Manual Registers
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {TEACHERS_MANUAL_SECTIONS.map((sec, idx) => {
                const selected = sec.id === activeSection;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-sm font-medium truncate">
                      <span className={`tabular-nums mr-2 text-xs ${selected ? 'text-slate-300' : 'text-slate-400'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {sec.title}
                    </span>
                    <span className={`text-xs tabular-nums shrink-0 ${selected ? 'text-slate-300' : 'text-slate-400'}`}>
                      {sectionCounts[sec.id] || 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Section Records Workspace */}
          <section className="lg:col-span-8 xl:col-span-9 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{activeSectionMeta.title}</h2>
                <p className="text-sm text-slate-600 mt-0.5">{activeSectionMeta.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeSectionMeta.linkedTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(activeSectionMeta.linkedTab!)}
                    className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    {activeSectionMeta.linkedTabLabel}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    exportTeachersManualPdf({
                      school,
                      entries: visibleSectionRecords,
                      sectionFilter: activeSection,
                    })
                  }
                  className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Section PDF
                </button>
                <button
                  type="button"
                  onClick={openAddRecordModal}
                  className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add Entry
                </button>
              </div>
            </div>

            {/* Records List */}
            <div className="divide-y divide-slate-100">
              {visibleSectionRecords.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm text-slate-500">
                    No entries logged yet in <strong>{activeSectionMeta.title}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={openAddRecordModal}
                    className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Create First Entry
                  </button>
                </div>
              ) : (
                visibleSectionRecords.map((entry) => (
                  <article key={entry.id} className="p-5 hover:bg-slate-50/50 transition-colors">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <h3 className="text-base font-semibold text-slate-900">{entry.title}</h3>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {entry.date} · {entry.teacherName} · {entry.className} · {entry.subject} ·{' '}
                          <span className="font-medium text-slate-700">{entry.status}</span>
                          {entry.pendingOfflineSync && (
                            <span className="text-amber-700 font-medium"> · Queued Offline</span>
                          )}
                        </div>
                        {entry.details && (
                          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line pt-1">
                            {entry.details}
                          </p>
                        )}
                        {entry.remarks && (
                          <p className="text-xs text-slate-500 pt-1">
                            <span className="font-medium text-slate-700">Remarks:</span> {entry.remarks}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            exportTeachersManualPdf({
                              school,
                              entries: [entry],
                              sectionFilter: entry.section,
                              titleOverride: `${activeSectionMeta.title} — ${entry.title}`,
                            })
                          }
                          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          title="Download entry PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditRecordModal(entry)}
                          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          title="Edit entry"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRecord(entry.id)}
                          className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"
                          title="Delete entry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* 3. J&K HOLIDAY CALENDAR */}
      {!loading && activeView === 'holidays' && (
        <JkHolidayCalendar
          school={school}
          holidays={holidays}
          isAdmin={isAdmin}
          actorName={currentUser.name || 'School Admin'}
          onSaveHoliday={handleSaveHoliday}
          onDeleteHoliday={handleDeleteHoliday}
        />
      )}

      {/* 4. COLOR-CODED ATTENDANCE CALENDAR */}
      {!loading && activeView === 'attendance-calendar' && (
        <TeacherAttendanceCalendar
          school={school}
          teachers={teachers}
          attendanceRecords={teacherAttendance}
          leaveApplications={leaveApplications}
          holidays={holidays}
          manualRecords={manualRecords}
          isAdmin={isAdmin}
          currentUserName={currentUser.name || 'School Admin'}
          onSaveTeacherAttendance={onSaveTeacherAttendance}
          onOpenFaceAttendance={() => onNavigateTab('digital-staff-attendance')}
        />
      )}

      {/* 5. ADMIN CONTROL PANEL */}
      {!loading && activeView === 'admin' && isAdmin && (
        <div className="space-y-6">
          {/* Quick Administration Shortcuts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => onNavigateTab('teachers')}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors"
            >
              <Users className="w-5 h-5 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900 mt-3">Manage Teacher Accounts</h3>
              <p className="text-xs text-slate-600 mt-1">
                Add, edit, or remove teacher profiles, CPIS codes, and role permissions.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('digital-staff-attendance')}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors"
            >
              <Camera className="w-5 h-5 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900 mt-3">
                Face Recognition &amp; Enrollment
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Enroll teacher face profiles with consent, review check-in/out logs, and edit attendance.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('holidays')}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors"
            >
              <CalendarDays className="w-5 h-5 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900 mt-3">
                J&amp;K Holiday &amp; Academic Calendar
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Configure year-wise Gazetted, Local, and School holidays plus special events.
              </p>
            </button>
          </div>

          {/* Multi-School Management */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-700" />
                <h3 className="text-base font-semibold text-slate-900">
                  Multi-School Profiles ({schools.length})
                </h3>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {schools.map((s) => {
                  const isCurrent = s.id === activeSchoolId;
                  return (
                    <div key={s.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{s.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          UDISE: {s.udiseCode || '—'} · {s.zone || s.district} · {s.academicSession}
                        </div>
                      </div>
                      {isCurrent ? (
                        <span className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSwitchActiveSchool(s.id)}
                          className="h-8 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                        >
                          Switch
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleAddSchool} className="space-y-3 pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Add Another School
                </div>
                <input
                  type="text"
                  required
                  value={newSchoolName}
                  onChange={(e) => setNewSchoolName(e.target.value)}
                  placeholder="School Name (e.g., Govt. Middle School Sopore)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newSchoolUdise}
                    onChange={(e) => setNewSchoolUdise(e.target.value)}
                    placeholder="UDISE Code"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                  <input
                    type="text"
                    value={newSchoolZone}
                    onChange={(e) => setNewSchoolZone(e.target.value)}
                    placeholder="Education Zone"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newSchoolDistrict}
                    onChange={(e) => setNewSchoolDistrict(e.target.value)}
                    placeholder="District"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                  <input
                    type="text"
                    value={newSchoolPrincipal}
                    onChange={(e) => setNewSchoolPrincipal(e.target.value)}
                    placeholder="Principal / Headmaster"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
                >
                  Register School
                </button>
              </form>
            </div>

            {/* Backup, Restore & Offline Sync Control */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900">
                Data Backup, Restore &amp; Offline Sync
              </h3>
              <p className="text-sm text-slate-600">
                Download a complete JSON backup of all Digital Teachers Manual entries, J&amp;K Holiday Calendars, and Multi-School records, or restore from a previous backup.
              </p>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    downloadTeachersManualBackupJson({
                      schoolName: school.name,
                      holidays,
                      manualRecords,
                      schools,
                    })
                  }
                  className="w-full h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Download Full JSON Backup
                </button>

                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="w-full h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  Restore from JSON Backup
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleRestoreBackupFile}
                />

                <button
                  type="button"
                  onClick={() => void flushOfflineQueue()}
                  disabled={isOffline || syncing || offlineQueue.length === 0}
                  className="w-full h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  {offlineQueue.length > 0
                    ? `Sync ${offlineQueue.length} Queued Offline Record(s)`
                    : 'All Offline Records Synced'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Digital Teachers Manual Entry Modal */}
      {isRecordModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-xl w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingRecordId ? 'Edit' : 'New'} {activeSectionMeta.title} Entry
              </h3>
              <button
                type="button"
                onClick={() => setIsRecordModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRecord} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={recDate}
                    onChange={(e) => setRecDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Teacher</label>
                  <input
                    type="text"
                    required
                    value={recTeacherName}
                    onChange={(e) => setRecTeacherName(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
                  <input
                    type="text"
                    value={recClassName}
                    onChange={(e) => setRecClassName(e.target.value)}
                    placeholder="Class 8"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                  <input
                    type="text"
                    value={recSubject}
                    onChange={(e) => setRecSubject(e.target.value)}
                    placeholder="Science"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <input
                    type="text"
                    value={recStatus}
                    onChange={(e) => setRecStatus(e.target.value)}
                    placeholder="Completed"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Title / Topic / Event Name
                </label>
                <input
                  type="text"
                  required
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="Enter heading for this register entry"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Detailed Record / Observations
                </label>
                <textarea
                  rows={4}
                  required
                  value={recDetails}
                  onChange={(e) => setRecDetails(e.target.value)}
                  placeholder="Describe topics taught, activities conducted, progress findings, or inspection compliance..."
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Headmaster / Teacher Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={recRemarks}
                  onChange={(e) => setRecRemarks(e.target.value)}
                  placeholder="Follow-up notes or verification remarks"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRecordModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium"
                >
                  {editingRecordId ? 'Update Entry' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
