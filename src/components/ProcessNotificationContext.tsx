import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  X,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';

export type ProcessPhase = 'starting' | 'progress' | 'success' | 'error';

export interface ProcessNotificationItem {
  id: string;
  title: string;
  detail: string;
  phase: ProcessPhase;
  progressPct?: number;
  createdAt: number;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  details?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
}

interface PendingConfirmState {
  options: ConfirmOptions;
  resolve: (accepted: boolean) => void;
}

interface ProcessNotificationContextValue {
  startProcess: (title: string, detail?: string) => string;
  progressProcess: (id: string, detail: string, progressPct?: number) => void;
  finishProcess: (
    id: string,
    status: 'success' | 'error',
    detail: string
  ) => void;
  notifyQuickProcess: (
    title: string,
    startDetail: string,
    progressDetail: string,
    doneDetail: string
  ) => void;
  dismissNotification: (id: string) => void;
  confirmAction: (options: ConfirmOptions) => Promise<boolean>;
}

const ProcessNotificationContext =
  createContext<ProcessNotificationContextValue | null>(null);

export const waitBriefUiBeat = (ms = 140): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const useProcessNotification = (): ProcessNotificationContextValue => {
  const ctx = useContext(ProcessNotificationContext);
  if (!ctx) {
    throw new Error(
      'useProcessNotification harus dipakai di dalam ProcessNotificationProvider.'
    );
  }
  return ctx;
};

export const ProcessNotificationProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [items, setItems] = useState<ProcessNotificationItem[]>([]);
  const [pendingConfirm, setPendingConfirm] =
    useState<PendingConfirmState | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const clearItemTimer = (id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
  };

  const dismissNotification = useCallback((id: string) => {
    clearItemTimer(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleAutoDismiss = useCallback((id: string, delayMs: number) => {
    clearItemTimer(id);
    const timer = setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
      timersRef.current.delete(id);
    }, delayMs);
    timersRef.current.set(id, timer);
  }, []);

  const startProcess = useCallback((title: string, detail = ''): string => {
    const id = `proc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => {
      const next: ProcessNotificationItem[] = [
        {
          id,
          title,
          detail: detail || 'Menyiapkan proses...',
          phase: 'starting',
          createdAt: Date.now(),
        },
        ...prev,
      ];
      return next.slice(0, 4);
    });
    return id;
  }, []);

  const progressProcess = useCallback(
    (id: string, detail: string, progressPct?: number) => {
      clearItemTimer(id);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                phase: 'progress',
                detail,
                progressPct,
              }
            : item
        )
      );
    },
    []
  );

  const finishProcess = useCallback(
    (id: string, status: 'success' | 'error', detail: string) => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                phase: status,
                detail,
                progressPct: status === 'success' ? 100 : item.progressPct,
              }
            : item
        )
      );
      scheduleAutoDismiss(id, status === 'error' ? 9000 : 5500);
    },
    [scheduleAutoDismiss]
  );

  const notifyQuickProcess = useCallback(
    (
      title: string,
      startDetail: string,
      progressDetail: string,
      doneDetail: string
    ) => {
      const id = startProcess(title, startDetail);
      setTimeout(() => {
        progressProcess(id, progressDetail, 55);
      }, 130);
      setTimeout(() => {
        finishProcess(id, 'success', doneDetail);
      }, 320);
    },
    [finishProcess, progressProcess, startProcess]
  );

  const confirmAction = useCallback(
    (options: ConfirmOptions): Promise<boolean> => {
      return new Promise((resolve) => {
        setPendingConfirm((prev) => {
          if (prev) prev.resolve(false);
          return { options, resolve };
        });
      });
    },
    []
  );

  const handleResolveConfirm = useCallback((accepted: boolean) => {
    setPendingConfirm((prev) => {
      if (prev) {
        prev.resolve(accepted);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!pendingConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleResolveConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingConfirm, handleResolveConfirm]);

  return (
    <ProcessNotificationContext.Provider
      value={{
        startProcess,
        progressProcess,
        finishProcess,
        notifyQuickProcess,
        dismissNotification,
        confirmAction,
      }}
    >
      {children}

      {/* Global Confirmation Modal Popup */}
      <AnimatePresence>
        {pendingConfirm && (
          <motion.div
            key="confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => handleResolveConfirm(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              key="confirm-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-dialog-title"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md bg-[#12161F] border ${
                pendingConfirm.options.tone === 'danger'
                  ? 'border-red-500/60'
                  : 'border-slate-700'
              } rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`p-2.5 rounded-xl shrink-0 border ${
                    pendingConfirm.options.tone === 'danger'
                      ? 'bg-red-950/50 border-red-800/70 text-red-400'
                      : 'bg-amber-400/10 border-amber-400/30 text-amber-400'
                  }`}
                >
                  {pendingConfirm.options.tone === 'danger' ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <HelpCircle className="w-5 h-5" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h2
                    id="confirm-dialog-title"
                    className="text-base font-display font-bold text-slate-50 leading-snug"
                  >
                    {pendingConfirm.options.title}
                  </h2>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    {pendingConfirm.options.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleResolveConfirm(false)}
                  aria-label="Tutup dialog konfirmasi"
                  className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {pendingConfirm.options.details && (
                <div className="p-3 rounded-lg bg-[#090B10] border border-slate-800 text-[11px] font-mono text-amber-300 break-words max-h-32 overflow-y-auto whitespace-pre-wrap">
                  {pendingConfirm.options.details}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => handleResolveConfirm(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:text-slate-100 hover:border-slate-500 transition-colors cursor-pointer"
                >
                  {pendingConfirm.options.cancelLabel || 'Batal'}
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => handleResolveConfirm(true)}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    pendingConfirm.options.tone === 'danger'
                      ? 'bg-red-500 text-white hover:bg-red-400'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  {pendingConfirm.options.confirmLabel || 'Ya, Lanjutkan'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Notification Stack */}
      <div
        aria-live="polite"
        aria-label="Notifikasi proses"
        className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[390px] z-40 flex flex-col-reverse gap-2.5 pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const borderCls =
              item.phase === 'success'
                ? 'border-emerald-500/60'
                : item.phase === 'error'
                ? 'border-red-500/60'
                : item.phase === 'progress'
                ? 'border-amber-400/70'
                : 'border-slate-700';

            const phaseLabel =
              item.phase === 'starting'
                ? 'Akan Mulai'
                : item.phase === 'progress'
                ? 'Dalam Proses'
                : item.phase === 'success'
                ? 'Sudah Selesai'
                : 'Proses Gagal';

            const phaseTextCls =
              item.phase === 'success'
                ? 'text-emerald-400'
                : item.phase === 'error'
                ? 'text-red-400'
                : 'text-amber-300';

            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`pointer-events-auto bg-[#12161F]/95 backdrop-blur-md border ${borderCls} rounded-xl p-3.5 shadow-2xl space-y-2.5`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.phase === 'starting' && (
                      <Clock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    )}
                    {item.phase === 'progress' && (
                      <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0 mt-0.5" />
                    )}
                    {item.phase === 'success' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    {item.phase === 'error' && (
                      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium">
                        <span className={phaseTextCls}>{phaseLabel}</span>
                        {typeof item.progressPct === 'number' &&
                          item.phase === 'progress' && (
                            <>
                              <span className="text-slate-600" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono text-slate-300 tabular-nums">
                                {Math.round(item.progressPct)}%
                              </span>
                            </>
                          )}
                      </div>
                      <div className="text-xs font-semibold text-slate-100 truncate mt-0.5">
                        {item.title}
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5 leading-snug break-words">
                        {item.detail}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => dismissNotification(item.id)}
                    aria-label="Tutup notifikasi"
                    className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 3-stage progress strip: Mulai -> Proses -> Selesai */}
                <div className="space-y-1.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    <div
                      className={`h-1 rounded-full transition-colors ${
                        item.phase === 'error'
                          ? 'bg-red-500/80'
                          : 'bg-amber-400'
                      }`}
                    />
                    <div
                      className={`h-1 rounded-full transition-colors ${
                        item.phase === 'starting'
                          ? 'bg-slate-800'
                          : item.phase === 'error'
                          ? 'bg-red-500/70'
                          : item.phase === 'progress'
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                    />
                    <div
                      className={`h-1 rounded-full transition-colors ${
                        item.phase === 'success'
                          ? 'bg-emerald-400'
                          : item.phase === 'error'
                          ? 'bg-red-500'
                          : 'bg-slate-800'
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                    <span
                      className={
                        item.phase === 'starting'
                          ? 'text-amber-300'
                          : 'text-slate-300'
                      }
                    >
                      1. Mulai
                    </span>
                    <span
                      className={
                        item.phase === 'progress'
                          ? 'text-amber-300'
                          : item.phase === 'success'
                          ? 'text-slate-300'
                          : ''
                      }
                    >
                      2. Proses
                    </span>
                    <span
                      className={
                        item.phase === 'success'
                          ? 'text-emerald-400'
                          : item.phase === 'error'
                          ? 'text-red-400'
                          : ''
                      }
                    >
                      {item.phase === 'error' ? '3. Gagal' : '3. Selesai'}
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ProcessNotificationContext.Provider>
  );
};
