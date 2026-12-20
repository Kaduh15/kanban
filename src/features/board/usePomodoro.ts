import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getPomodoro,
  type PomodoroAction,
  type PomodoroSnapshot,
  type PomodoroTimer,
  sendPomodoroAction,
} from "../../api/pomodoro";
import { createOperationId } from "../../api/tasks";
import {
  POMODORO_CHANNEL_PREFIX,
  POMODORO_POLL_MS,
  POMODORO_TICK_MS,
  remainingMsFor,
} from "./pomodoro";
import type { Task } from "./model";

export interface PomodoroNotice {
  readonly kind: "paused" | "info";
  readonly taskId?: string;
  readonly message?: string;
}

export interface PomodoroFinishAlert {
  readonly taskId: string;
  readonly mode: "focus" | "break";
  readonly focusCycles: number;
}

export interface PomodoroPendingAction {
  readonly operationId: string;
  readonly taskId: string;
  readonly revision: string;
  readonly action: PomodoroAction;
}

export interface PomodoroError {
  readonly message: string;
  readonly canRetry: boolean;
}

export interface PomodoroInFlight {
  readonly taskId: string;
  readonly action: PomodoroAction;
}

export interface UsePomodoroOptions {
  readonly userId?: string;
  readonly enabled: boolean;
  readonly onSessionExpired: () => void;
  readonly onBoardRefresh: () => void;
  readonly taskTitle: (id: string) => string | undefined;
  readonly onStartFocusResult?: (task: Task | null, taskId: string) => void;
}

export interface UsePomodoroResult {
  readonly snapshot: PomodoroSnapshot | null;
  readonly timersByTask: ReadonlyMap<string, PomodoroTimer>;
  readonly remainingFor: (timer: PomodoroTimer) => number;
  readonly busy: boolean;
  readonly inFlight: PomodoroInFlight | null;
  readonly error: PomodoroError | null;
  readonly notice: PomodoroNotice | null;
  readonly finishAlert: PomodoroFinishAlert | null;
  readonly soundEnabled: boolean;
  readonly audioWarning: string | null;
  readonly toggleSound: () => void;
  readonly retryAudio: () => void;
  readonly dismissNotice: () => void;
  readonly dismissFinishAlert: () => void;
  readonly runAction: (action: PomodoroAction, taskId: string) => void;
  readonly retryPending: () => void;
  readonly reconcile: () => void;
}

type SnapshotSource = "initial" | "poll" | "reconcile" | "action";

const AUDIO_BLOCKED_MESSAGE = "O navegador bloqueou o som suave. O alerta visual continua ativo.";
const STALE_MESSAGE = "O timer mudou em outro aparelho. O estado foi atualizado.";
const DUE_MESSAGE = "Um ciclo terminou antes desta ação. O ciclo vencido será concluído.";
const MISSING_MESSAGE = "A tarefa não existe mais na sua conta. O quadro foi atualizado.";
const COMPLETE_ERROR_MESSAGE =
  "Não foi possível salvar o ciclo concluído. O contador segue em 00:00 e o ciclo ainda não foi creditado.";
const ACTION_ERROR_MESSAGE = "Não foi possível atualizar o timer. Tente novamente.";
const START_ERROR_MESSAGE =
  "Não foi possível iniciar o foco. O quadro e o timer foram atualizados com o servidor. Tente novamente.";

function compareRevision(left: string, right: string): number {
  try {
    const a = BigInt(left);
    const b = BigInt(right);
    return a === b ? 0 : a > b ? 1 : -1;
  } catch {
    return left === right ? 0 : left > right ? 1 : -1;
  }
}

function isPomodoroBroadcast(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { type?: unknown }).type === "pomodoro-changed"
  );
}

type AudioContextConstructor = new () => AudioContext;

function audioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const candidate = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return candidate.AudioContext ?? candidate.webkitAudioContext ?? null;
}

export function usePomodoro({
  userId,
  enabled,
  onSessionExpired,
  onBoardRefresh,
  taskTitle,
  onStartFocusResult,
}: UsePomodoroOptions): UsePomodoroResult {
  const [snapshot, setSnapshot] = useState<PomodoroSnapshot | null>(null);
  const [nowMono, setNowMono] = useState(() =>
    typeof performance !== "undefined" ? performance.now() : 0,
  );
  const [busy, setBusy] = useState(false);
  const [inFlight, setInFlight] = useState<PomodoroInFlight | null>(null);
  const [error, setError] = useState<PomodoroError | null>(null);
  const [notice, setNotice] = useState<PomodoroNotice | null>(null);
  const [finishAlert, setFinishAlert] = useState<PomodoroFinishAlert | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [audioWarning, setAudioWarning] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const onBoardRefreshRef = useRef(onBoardRefresh);
  onBoardRefreshRef.current = onBoardRefresh;
  const taskTitleRef = useRef(taskTitle);
  taskTitleRef.current = taskTitle;
  const onStartFocusResultRef = useRef(onStartFocusResult);
  onStartFocusResultRef.current = onStartFocusResult;

  const generationRef = useRef(0);
  const revisionRef = useRef<string | null>(null);
  const snapshotRef = useRef<PomodoroSnapshot | null>(null);
  const baselineRef = useRef(0);
  const timerStatesRef = useRef<Map<string, string>>(new Map());
  const announcedRef = useRef<Set<string>>(new Set());
  const pendingRef = useRef<PomodoroPendingAction | null>(null);
  const inFlightRef = useRef(false);
  const completeAttemptRef = useRef<string | null>(null);
  const getInFlightRef = useRef(false);
  const getSeqRef = useRef(0);
  const getAbortRef = useRef<AbortController | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const soundEnabledRef = useRef(false);
  soundEnabledRef.current = soundEnabled;
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      getAbortRef.current?.abort();
      channelRef.current?.close();
      channelRef.current = null;
      try {
        void audioContextRef.current?.close();
      } catch {
        // O contexto de áudio já estava indisponível.
      }
      audioContextRef.current = null;
    };
  }, []);

  const stopAudio = useCallback(() => {
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context) {
      try {
        void context.close();
      } catch {
        // O contexto de áudio já estava indisponível.
      }
    }
  }, []);

  const ensureAudio = useCallback(async (): Promise<AudioContext | null> => {
    const Constructor = audioContextConstructor();
    if (Constructor === null) {
      setAudioWarning(AUDIO_BLOCKED_MESSAGE);
      return null;
    }
    try {
      const context = audioContextRef.current ?? new Constructor();
      audioContextRef.current = context;
      if (context.state === "suspended" && typeof context.resume === "function") {
        await context.resume();
      }
      return context;
    } catch {
      setAudioWarning(AUDIO_BLOCKED_MESSAGE);
      return null;
    }
  }, []);

  const playAlert = useCallback(() => {
    if (!soundEnabledRef.current) {
      return;
    }
    void (async () => {
      const context = await ensureAudio();
      if (context === null) {
        return;
      }
      try {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = context.currentTime;
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(660, start);
        oscillator.frequency.linearRampToValueAtTime(880, start + 0.18);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.12, start + 0.04);
        gain.gain.linearRampToValueAtTime(0.0001, start + 0.4);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.42);
        setAudioWarning(null);
      } catch {
        setAudioWarning(AUDIO_BLOCKED_MESSAGE);
      }
    })();
  }, [ensureAudio]);

  const playAlertRef = useRef(playAlert);
  playAlertRef.current = playAlert;

  const toggleSound = useCallback(() => {
    if (soundEnabledRef.current) {
      setSoundEnabled(false);
      setAudioWarning(null);
      stopAudio();
      return;
    }
    setSoundEnabled(true);
    void ensureAudio().then((context) => {
      if (context !== null) {
        setAudioWarning(null);
      }
    });
  }, [ensureAudio, stopAudio]);

  const retryAudio = useCallback(() => {
    if (!soundEnabledRef.current) {
      return;
    }
    void ensureAudio().then((context) => {
      if (context !== null) {
        setAudioWarning(null);
      }
    });
  }, [ensureAudio]);

  const acceptSnapshot = useCallback((next: PomodoroSnapshot, source: SnapshotSource) => {
    const currentRevision = revisionRef.current;
    if (currentRevision !== null && compareRevision(next.revision, currentRevision) < 0) {
      return false;
    }
    const previousStates = timerStatesRef.current;
    const previousTimers = snapshotRef.current?.timers ?? [];
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    baselineRef.current = now;
    revisionRef.current = next.revision;
    snapshotRef.current = next;
    timerStatesRef.current = new Map(next.timers.map((timer) => [timer.taskId, timer.state]));
    setSnapshot(next);
    setNowMono(now);

    if (source !== "initial") {
      let alert: PomodoroFinishAlert | null = null;
      for (const timer of next.timers) {
        if (timer.state !== "finished") {
          continue;
        }
        const key = `${timer.taskId}:${next.revision}`;
        if (previousStates.get(timer.taskId) === "finished" || announcedRef.current.has(key)) {
          continue;
        }
        announcedRef.current.add(key);
        alert = { taskId: timer.taskId, mode: timer.mode, focusCycles: timer.focusCycles };
      }
      if (alert !== null) {
        setFinishAlert(alert);
        playAlertRef.current();
      }
    }

    if (
      (source === "poll" || source === "reconcile") &&
      currentRevision !== null &&
      compareRevision(next.revision, currentRevision) > 0
    ) {
      onBoardRefreshRef.current();
    }

    if (source === "poll") {
      const present = new Set(next.timers.map((timer) => timer.taskId));
      const removed = previousTimers.find((timer) => !present.has(timer.taskId));
      if (removed !== undefined && previousStates.has(removed.taskId)) {
        const title = taskTitleRef.current(removed.taskId) ?? "uma tarefa";
        setNotice({
          kind: "info",
          message: `O timer de “${title}” foi encerrado em outro aparelho ou pela exclusão da tarefa.`,
        });
      }
    }
    return true;
  }, []);

  const fetchSnapshotRef = useRef<
    (reason: "initial" | "poll" | "focus" | "reconcile" | "broadcast") => Promise<void>
  >(async () => {});

  const fetchSnapshot = useCallback(
    async (reason: "initial" | "poll" | "focus" | "reconcile" | "broadcast") => {
      if (!enabledRef.current || inFlightRef.current) {
        return;
      }
      if (getInFlightRef.current) {
        if (reason !== "focus" && reason !== "reconcile") {
          return;
        }
        // Uma leitura explícita substitui a leitura silenciosa ainda em andamento.
        getAbortRef.current?.abort();
      }
      if (
        reason === "poll" &&
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
      const generation = generationRef.current;
      const requestSeq = ++getSeqRef.current;
      getInFlightRef.current = true;
      const controller = new AbortController();
      getAbortRef.current = controller;
      try {
        const result = await getPomodoro(controller.signal);
        if (generation !== generationRef.current || !mountedRef.current) {
          return;
        }
        if (result.ok) {
          const source: SnapshotSource =
            reason === "initial" ? "initial" : reason === "reconcile" ? "reconcile" : "poll";
          acceptSnapshot(result.data, source);
          return;
        }
        if (result.aborted) {
          return;
        }
        if (result.status === 401 || result.code === "SESSION_REQUIRED") {
          pendingRef.current = null;
          onSessionExpiredRef.current();
        }
      } finally {
        if (generation === generationRef.current && requestSeq === getSeqRef.current) {
          getInFlightRef.current = false;
        }
      }
    },
    [acceptSnapshot],
  );
  fetchSnapshotRef.current = fetchSnapshot;

  const broadcastChange = useCallback(() => {
    try {
      channelRef.current?.postMessage({ type: "pomodoro-changed" });
    } catch {
      // Sem BroadcastChannel disponível, as outras abas sincronizam pela leitura periódica.
    }
  }, []);

  const sendIntent = useCallback(
    async (intent: PomodoroPendingAction, isRetry: boolean) => {
      if (!enabledRef.current || inFlightRef.current) {
        return;
      }
      const generation = generationRef.current;
      inFlightRef.current = true;
      pendingRef.current = intent;
      setInFlight({ taskId: intent.taskId, action: intent.action });
      setBusy(true);
      if (!isRetry) {
        setError(null);
      }
      const result = await sendPomodoroAction(intent);
      if (generation !== generationRef.current || !mountedRef.current) {
        return;
      }
      inFlightRef.current = false;
      setInFlight(null);
      setBusy(false);
      if (result.ok) {
        pendingRef.current = null;
        setError(null);
        acceptSnapshot(result.data, "action");
        if (result.data.pausedTaskId !== undefined) {
          setNotice({ kind: "paused", taskId: result.data.pausedTaskId });
        }
        if (intent.action === "startFocus") {
          onStartFocusResultRef.current?.(result.data.task ?? null, intent.taskId);
        }
        if (intent.action === "complete") {
          onBoardRefreshRef.current();
        }
        broadcastChange();
        return;
      }
      if (result.aborted) {
        return;
      }
      if (result.status === 401 || result.code === "SESSION_REQUIRED") {
        pendingRef.current = null;
        onSessionExpiredRef.current();
        return;
      }
      if (result.status === 409 && result.code === "TIMER_STALE") {
        pendingRef.current = null;
        setError(null);
        setNotice({ kind: "info", message: STALE_MESSAGE });
        onBoardRefreshRef.current();
        void fetchSnapshotRef.current("reconcile");
        return;
      }
      if (result.status === 409 && result.code === "OPERATION_CONFLICT") {
        pendingRef.current = null;
        setError(null);
        setNotice({ kind: "info", message: STALE_MESSAGE });
        onBoardRefreshRef.current();
        void fetchSnapshotRef.current("reconcile");
        return;
      }
      if (result.status === 409 && result.code === "TIMER_DUE") {
        pendingRef.current = null;
        completeAttemptRef.current = null;
        setError(null);
        setNotice({ kind: "info", message: DUE_MESSAGE });
        onBoardRefreshRef.current();
        void fetchSnapshotRef.current("reconcile");
        return;
      }
      if (result.status === 404 && result.code === "TASK_NOT_FOUND") {
        pendingRef.current = null;
        setError(null);
        setNotice({ kind: "info", message: MISSING_MESSAGE });
        onBoardRefreshRef.current();
        void fetchSnapshotRef.current("reconcile");
        return;
      }
      setError({
        message:
          intent.action === "complete"
            ? COMPLETE_ERROR_MESSAGE
            : intent.action === "startFocus"
              ? START_ERROR_MESSAGE
              : ACTION_ERROR_MESSAGE,
        canRetry: true,
      });
      if (intent.action === "startFocus") {
        onBoardRefreshRef.current();
        void fetchSnapshotRef.current("reconcile");
      }
    },
    [acceptSnapshot, broadcastChange],
  );

  const runAction = useCallback(
    (action: PomodoroAction, taskId: string) => {
      if (!enabledRef.current || inFlightRef.current || action === "complete") {
        return;
      }
      const revision = revisionRef.current ?? "0";
      setNotice(null);
      setFinishAlert(null);
      void sendIntent({ operationId: createOperationId(), taskId, revision, action }, false);
    },
    [sendIntent],
  );

  const retryPending = useCallback(() => {
    const pending = pendingRef.current;
    if (pending === null || inFlightRef.current) {
      return;
    }
    void sendIntent(pending, true);
  }, [sendIntent]);

  const reconcile = useCallback(() => {
    void fetchSnapshotRef.current("reconcile");
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);
  const dismissFinishAlert = useCallback(() => setFinishAlert(null), []);

  useEffect(() => {
    generationRef.current += 1;
    getAbortRef.current?.abort();
    getAbortRef.current = null;
    getSeqRef.current += 1;
    getInFlightRef.current = false;
    inFlightRef.current = false;
    revisionRef.current = null;
    snapshotRef.current = null;
    baselineRef.current = 0;
    timerStatesRef.current = new Map();
    announcedRef.current = new Set();
    pendingRef.current = null;
    completeAttemptRef.current = null;
    channelRef.current?.close();
    channelRef.current = null;
    stopAudio();
    setSnapshot(null);
    setNowMono(typeof performance !== "undefined" ? performance.now() : 0);
    setBusy(false);
    setInFlight(null);
    setError(null);
    setNotice(null);
    setFinishAlert(null);
    setSoundEnabled(false);
    setAudioWarning(null);

    if (!enabled) {
      return;
    }

    let cancelled = false;
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(`${POMODORO_CHANNEL_PREFIX}:${userId ?? "anon"}`);
      channelRef.current = channel;
      channel.onmessage = (event: MessageEvent<unknown>) => {
        if (!cancelled && isPomodoroBroadcast(event.data)) {
          void fetchSnapshotRef.current("broadcast");
        }
      };
    }
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchSnapshotRef.current("focus");
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleVisibility);
    const pollId = window.setInterval(() => {
      void fetchSnapshotRef.current("poll");
    }, POMODORO_POLL_MS);
    void fetchSnapshotRef.current("initial");

    return () => {
      cancelled = true;
      generationRef.current += 1;
      getAbortRef.current?.abort();
      getAbortRef.current = null;
      getSeqRef.current += 1;
      getInFlightRef.current = false;
      inFlightRef.current = false;
      window.clearInterval(pollId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleVisibility);
      channelRef.current?.close();
      channelRef.current = null;
      stopAudio();
    };
  }, [enabled, userId, stopAudio]);

  const hasRunningTimer = snapshot?.timers.some((timer) => timer.state === "running") ?? false;

  useEffect(() => {
    if (!enabled || !hasRunningTimer) {
      return;
    }
    const tickId = window.setInterval(() => {
      setNowMono(typeof performance !== "undefined" ? performance.now() : 0);
    }, POMODORO_TICK_MS);
    return () => window.clearInterval(tickId);
  }, [enabled, hasRunningTimer]);

  useEffect(() => {
    if (!enabled || snapshot === null || inFlightRef.current) {
      return;
    }
    const running = snapshot.timers.find((timer) => timer.state === "running");
    if (!running) {
      return;
    }
    const remaining = remainingMsFor(running, snapshot.serverNow, baselineRef.current, nowMono);
    if (remaining > 0) {
      return;
    }
    const key = `${snapshot.revision}:${running.taskId}`;
    if (completeAttemptRef.current === key) {
      return;
    }
    const pending = pendingRef.current;
    if (
      pending !== null &&
      pending.action === "complete" &&
      pending.taskId === running.taskId &&
      pending.revision === snapshot.revision
    ) {
      return;
    }
    completeAttemptRef.current = key;
    void sendIntent(
      {
        operationId: createOperationId(),
        taskId: running.taskId,
        revision: snapshot.revision,
        action: "complete",
      },
      false,
    );
  }, [enabled, snapshot, nowMono, sendIntent]);

  const timersByTask = useMemo(
    () => new Map((snapshot?.timers ?? []).map((timer) => [timer.taskId, timer])),
    [snapshot],
  );

  const remainingFor = useCallback(
    (timer: PomodoroTimer): number => {
      if (snapshot === null) {
        return Math.max(0, timer.remainingMs);
      }
      return remainingMsFor(timer, snapshot.serverNow, baselineRef.current, nowMono);
    },
    [snapshot, nowMono],
  );

  return {
    snapshot,
    timersByTask,
    remainingFor,
    busy,
    inFlight,
    error,
    notice,
    finishAlert,
    soundEnabled,
    audioWarning,
    toggleSound,
    retryAudio,
    dismissNotice,
    dismissFinishAlert,
    runAction,
    retryPending,
    reconcile,
  };
}
