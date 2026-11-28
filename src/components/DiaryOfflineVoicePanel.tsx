import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudOff,
  CloudUpload,
  CheckCircle2,
  Mic,
  MicOff,
  RefreshCw,
  Trash2,
  Volume2,
  FilePlus2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  OfflineVoiceObservation,
  deleteOfflineVoiceObservation,
  listOfflineVoiceObservations,
  markOfflineVoiceObservationSynced,
  saveOfflineVoiceObservation,
} from '../utils/diaryOfflineVoiceDb';

interface DiaryOfflineVoicePanelProps {
  date: string;
  subject: string;
  topic: string;
  lessonName: string;
  onInsertTranscript: (transcript: string) => void;
  onSyncObservationToDiary: (obs: OfflineVoiceObservation) => Promise<boolean>;
  onNotify: (msg: string) => void;
}

export const DiaryOfflineVoicePanel: React.FC<DiaryOfflineVoicePanelProps> = ({
  date,
  subject,
  topic,
  lessonName,
  onInsertTranscript,
  onSyncObservationToDiary,
  onNotify,
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [observations, setObservations] = useState<OfflineVoiceObservation[]>([]);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [draftTranscript, setDraftTranscript] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [speechStatus, setSpeechStatus] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [voiceLang, setVoiceLang] = useState<string>('en-IN');
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const draftTranscriptRef = useRef<string>('');
  const durationRef = useRef<number>(0);

  useEffect(() => {
    draftTranscriptRef.current = draftTranscript;
  }, [draftTranscript]);

  const refreshQueue = useCallback(async () => {
    const rows = await listOfflineVoiceObservations();
    setObservations(rows);
  }, []);

  useEffect(() => {
    void refreshQueue();
  }, [refreshQueue]);

  // Manage object URLs for stored IndexedDB audio blobs cleanly
  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    for (const obs of observations) {
      if (obs.audioBlob) {
        nextUrls[obs.id] = URL.createObjectURL(obs.audioBlob);
      }
    }
    setAudioUrls(nextUrls);
    return () => {
      Object.values(nextUrls).forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
    };
  }, [observations]);

  const pendingObservations = useMemo(
    () => observations.filter((o) => o.status === 'pending_sync'),
    [observations]
  );

  const handleSyncPending = useCallback(
    async (silentIfEmpty = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!silentIfEmpty) {
          onNotify('Device is offline. Voice observations remain safely queued in IndexedDB.');
        }
        return;
      }
      const current = await listOfflineVoiceObservations();
      const pending = current.filter((o) => o.status === 'pending_sync');
      if (pending.length === 0) {
        if (!silentIfEmpty) onNotify('All offline voice observations are already synced.');
        return;
      }

      setIsSyncing(true);
      let syncedCount = 0;
      try {
        for (const item of pending) {
          const ok = await onSyncObservationToDiary(item);
          if (ok) {
            await markOfflineVoiceObservationSynced(item.id);
            syncedCount++;
          }
        }
        await refreshQueue();
        if (syncedCount > 0) {
          onNotify(
            `Synced ${syncedCount} offline voice observation${syncedCount === 1 ? '' : 's'} from IndexedDB to Teacher's Diary.`
          );
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [onNotify, onSyncObservationToDiary, refreshQueue]
  );

  // Automatic sync when connectivity returns
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void handleSyncPending(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [handleSyncPending]);

  const cleanupMediaTracks = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      cleanupMediaTracks();
    };
  }, []);

  const persistObservationToIndexedDb = async (
    transcriptText: string,
    audioBlob?: Blob,
    audioMimeType?: string,
    durationSec?: number
  ) => {
    const cleanText = transcriptText.trim();
    if (!cleanText && !audioBlob) return;

    const obs: OfflineVoiceObservation = {
      id: `voice-obs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      date: date || new Date().toISOString().slice(0, 10),
      subject: subject || 'General',
      topic: topic || 'Classroom Observation',
      lessonName: lessonName || 'Daily Teaching Note',
      transcript:
        cleanText ||
        `Offline audio observation recorded (${durationSec || 1}s) — ready for review & sync.`,
      language: voiceLang,
      recordedOffline: !isOnline,
      status: 'pending_sync',
      audioBlob,
      audioMimeType,
      durationSec,
    };

    await saveOfflineVoiceObservation(obs);
    await refreshQueue();
    if (cleanText) {
      onInsertTranscript(cleanText);
    }
    onNotify(
      isOnline
        ? 'Voice observation saved to IndexedDB. Click "Sync Now" to push to Diary records.'
        : 'Saved voice observation to IndexedDB (Offline). It will auto-sync on next connection.'
    );
  };

  const handleStartRecording = async () => {
    setSpeechStatus(null);
    setInterimTranscript('');
    audioChunksRef.current = [];
    durationRef.current = 0;
    setRecordingSeconds(0);

    // 1. Start Web Speech API dictation (works online and on devices with on-device offline speech packs)
    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognitionCtor) {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = voiceLang;
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event: any) => {
          let finalChunk = '';
          let interimChunk = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const seg = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) {
              finalChunk += `${seg} `;
            } else {
              interimChunk += seg;
            }
          }
          if (finalChunk.trim()) {
            setDraftTranscript((prev) =>
              prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim()
            );
          }
          setInterimTranscript(interimChunk);
        };

        recognition.onerror = (event: any) => {
          if (event?.error === 'network') {
            setSpeechStatus(
              'Offline detected — live audio recording continues and will be stored in IndexedDB until sync.'
            );
          } else if (event?.error !== 'no-speech' && event?.error !== 'aborted') {
            setSpeechStatus(`Voice notice: ${event.error}`);
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        setSpeechStatus('Speech engine unavailable — recording offline audio note to IndexedDB.');
      }
    } else {
      setSpeechStatus('Web Speech API unavailable on this browser — recording audio note to IndexedDB.');
    }

    // 2. Simultaneously capture offline audio via MediaRecorder so dictation is NEVER lost offline
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start(500);
      } catch {
        // Microphone stream unavailable (e.g., permission denied); manual/Web Speech mode still works
      }
    }

    setIsRecording(true);
    timerRef.current = window.setInterval(() => {
      durationRef.current += 1;
      setRecordingSeconds(durationRef.current);
    }, 1000);
  };

  const handleStopRecording = () => {
    setIsRecording(false);
    setInterimTranscript('');

    try {
      recognitionRef.current?.stop?.();
      recognitionRef.current = null;
    } catch {
      // ignore
    }

    const recorder = mediaRecorderRef.current;
    const elapsed = durationRef.current;

    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob =
          audioChunksRef.current.length > 0 ? new Blob(audioChunksRef.current, { type: mime }) : undefined;
        cleanupMediaTracks();
        mediaRecorderRef.current = null;
        void persistObservationToIndexedDb(draftTranscriptRef.current, blob, mime, elapsed);
      };
      try {
        recorder.stop();
      } catch {
        cleanupMediaTracks();
        void persistObservationToIndexedDb(draftTranscriptRef.current, undefined, undefined, elapsed);
      }
    } else {
      cleanupMediaTracks();
      void persistObservationToIndexedDb(draftTranscriptRef.current, undefined, undefined, elapsed);
    }
  };

  const handleSaveManualOfflineNote = async () => {
    if (!draftTranscript.trim()) return;
    await persistObservationToIndexedDb(draftTranscript);
    setDraftTranscript('');
  };

  const handleDeleteObs = async (id: string) => {
    await deleteOfflineVoiceObservation(id);
    await refreshQueue();
  };

  return (
    <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/25 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Mic className="w-3.5 h-3.5" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>Offline Voice-to-Text Observations (IndexedDB)</span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  isOnline
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                }`}
              >
                {isOnline ? <Wifi className="w-2.5 h-2.5" /> : <WifiOff className="w-2.5 h-2.5" />}
                {isOnline ? 'Online' : 'Offline Queue Active'}
              </span>
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Dictate observations with or without internet. Stored in IndexedDB until the next sync.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value)}
            aria-label="Voice dictation language"
            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="en-IN">English (India)</option>
            <option value="ur-PK">Urdu / Kashmiri</option>
            <option value="hi-IN">Hindi</option>
          </select>

          <button
            type="button"
            onClick={() => (isRecording ? handleStopRecording() : void handleStartRecording())}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              isRecording
                ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            {isRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{isRecording ? `Stop (${recordingSeconds}s)` : 'Record Voice Note'}</span>
          </button>

          {pendingObservations.length > 0 && (
            <button
              type="button"
              disabled={isSyncing || !isOnline}
              onClick={() => void handleSyncPending(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
            >
              {isSyncing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              <span>Sync ({pendingObservations.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Dictation / Offline Observation Draft Area */}
      <div className="space-y-1.5">
        <textarea
          rows={2}
          value={interimTranscript ? `${draftTranscript} ${interimTranscript}`.trim() : draftTranscript}
          onChange={(e) => setDraftTranscript(e.target.value)}
          placeholder="Tap 'Record Voice Note' to dictate classroom observations offline, or type notes to queue in IndexedDB..."
          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {speechStatus ||
              (isRecording
                ? 'Listening & recording audio backup to IndexedDB...'
                : 'Dictated notes can be inserted directly into the diary or queued offline.')}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!draftTranscript.trim()}
              onClick={() => {
                onInsertTranscript(draftTranscript.trim());
                onNotify('Inserted voice observation into Diary Introduction.');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 disabled:opacity-40"
            >
              <FilePlus2 className="w-3 h-3" />
              <span>Insert into Diary</span>
            </button>
            <button
              type="button"
              disabled={!draftTranscript.trim()}
              onClick={() => void handleSaveManualOfflineNote()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white text-[11px] font-bold disabled:opacity-40"
            >
              <CloudOff className="w-3 h-3" />
              <span>Queue in IndexedDB</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stored IndexedDB Voice Observations Queue */}
      {observations.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-indigo-200/70 dark:border-indigo-800/60">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
            <span>
              IndexedDB Voice Queue ({pendingObservations.length} pending ·{' '}
              {observations.length - pendingObservations.length} synced)
            </span>
          </div>
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
            {observations.slice(0, 8).map((obs) => (
              <div
                key={obs.id}
                className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {obs.status === 'synced' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <CloudOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {obs.subject} · {obs.date}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        obs.status === 'synced'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {obs.status === 'synced' ? 'Synced' : 'Pending Sync'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInsertTranscript(obs.transcript)}
                      className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold"
                    >
                      Use
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteObs(obs.id)}
                      aria-label="Delete queued voice note"
                      className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2">
                  {obs.transcript}
                </p>
                {audioUrls[obs.id] && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <Volume2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <audio
                      controls
                      preload="metadata"
                      src={audioUrls[obs.id]}
                      className="h-7 w-full max-w-xs"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
