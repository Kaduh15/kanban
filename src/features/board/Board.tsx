import { type DragEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { ApiResult } from "../../api/client";
import type { PomodoroAction, PomodoroTimer } from "../../api/pomodoro";
import {
  createOperationId,
  createTask,
  type DeletePayload,
  deleteTask as deleteTaskRequest,
  editTaskDetails,
  getTasks,
  moveTask,
  type TaskPayload,
} from "../../api/tasks";
import { BoardFilters } from "./BoardFilters";
import { Card, TASK_DRAG_TYPE } from "./Card";
import { CreateTaskDialog } from "./CreateTaskDialog";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";
import {
  describeActiveFilters,
  EMPTY_FILTERS,
  filterTasks,
  hasActiveFilters,
  type TaskFilters,
} from "./filters";
import { ImportOffer } from "./import/ImportOffer";
import {
  COLUMN_LABELS,
  COLUMNS,
  type Column,
  emptyTaskDraft,
  type FieldFocusRequest,
  getLabelSuggestions,
  move,
  type Priority,
  sameTaskDetails,
  type Task,
  type TaskDetails,
  type TaskDraft,
  type TaskFieldErrors,
  TITLE_REQUIRED_CREATE,
  validateTaskDraft,
} from "./model";
import {
  describeHiddenTimer,
  durationFor,
  finishAlertMessage,
  formatClock,
  modeLabel,
  timerControls,
} from "./pomodoro";
import { TaskEditorDialog } from "./TaskEditorDialog";
import { usePomodoro } from "./usePomodoro";

const EMPTY_COLUMN_MESSAGES: Readonly<Record<Column, string>> = {
  backlog: "Nenhuma tarefa em Backlog",
  today: "Nenhuma tarefa em Hoje",
  doing: "Nenhuma tarefa em andamento",
  done: "Nenhuma tarefa concluída",
};

const CREATED_FEEDBACK = "Tarefa criada e sincronizada com sua conta.";
const LOAD_ERROR = "Não foi possível carregar seu quadro. Verifique sua conexão e tente novamente.";
const SAVE_ERROR =
  "Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.";
const EDIT_ERROR =
  "Não foi possível salvar as alterações da tarefa. Nada foi perdido: o formulário continua preenchido. Tente novamente.";
const DELETE_ERROR =
  "Não foi possível excluir a tarefa. Nada foi apagado: a tarefa continua no quadro. Tente novamente.";
const EDIT_SUCCESS = "Tarefa atualizada e sincronizada com sua conta.";
const DELETE_SUCCESS = "Tarefa excluída e sincronizada com sua conta.";
const MISSING_SUCCESS = "A tarefa não existe mais na sua conta. O quadro foi atualizado.";
const EMPTY_MESSAGE = "Seu quadro está vazio. Crie sua primeira tarefa acima para começar.";
const TODAY_LIMIT = 3;
const TODAY_LIMIT_CODE = "TODAY_LIMIT_REACHED";
const EMPTY_FOOTER =
  "Sincronizado com sua conta · suas tarefas ficam disponíveis em qualquer aparelho conectado";
const FILTER_FOOTER =
  "Busca compara título e descrição (sem diferenciar maiúsculas/minúsculas). Clique em Limpar filtros para voltar ao quadro completo.";

type TodayLimitState = "neutral" | "limit" | "over";

function todayLimitState(count: number): TodayLimitState {
  if (count > TODAY_LIMIT) {
    return "over";
  }
  return count === TODAY_LIMIT ? "limit" : "neutral";
}

function todayBlockWarning(count: number, mobile: boolean): string {
  return mobile
    ? `Hoje já tem ${count} tarefas. Para adicionar outra, mova ou conclua uma tarefa antes.`
    : `Hoje já tem ${count} tarefas (${count}/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.`;
}

function todayOverLimitWarning(count: number): string {
  return `Hoje está com ${count}/3 tarefas (acima do limite de ${TODAY_LIMIT}). Nada foi movido ou apagado: todas continuam visíveis e só novas entradas estão bloqueadas.`;
}

function useMobileLayout(): boolean {
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 560px)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const query = window.matchMedia("(max-width: 560px)");
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  return mobile;
}

type Phase = "loading" | "ready" | "load-error";

type MutationIntent =
  | {
      readonly kind: "create";
      readonly operationId: string;
      readonly details: TaskDetails;
    }
  | {
      readonly kind: "move";
      readonly operationId: string;
      readonly id: string;
      readonly column: Column;
    }
  | {
      readonly kind: "edit";
      readonly operationId: string;
      readonly id: string;
      readonly details: TaskDetails;
    }
  | {
      readonly kind: "delete";
      readonly operationId: string;
      readonly id: string;
    };

interface CardFocusRequest {
  readonly id: string;
  readonly nonce: number;
}

type BoardHeader = ReactNode | ((soundControl: ReactNode, newTaskControl: ReactNode) => ReactNode);

interface BoardProps {
  header?: BoardHeader;
  userId?: string;
  refreshToken?: number;
  onSessionExpired?: () => void;
  onLogout?: () => void;
}

export function Board({
  header,
  userId,
  refreshToken = 0,
  onSessionExpired,
  onLogout,
}: BoardProps = {}) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [createOpen, setCreateOpen] = useState(false);
  const [tasks, setTasks] = useState<readonly Task[]>([]);
  const [draft, setDraft] = useState<TaskDraft>(emptyTaskDraft);
  const [formErrors, setFormErrors] = useState<TaskFieldErrors>({});
  const [focusRequest, setFocusRequest] = useState<FieldFocusRequest>({
    field: "title",
    nonce: 0,
  });
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [cardFocusRequest, setCardFocusRequest] = useState<CardFocusRequest | null>(null);
  const [limitNotice, setLimitNotice] = useState(false);
  const [filters, setFilters] = useState<TaskFilters>(EMPTY_FILTERS);
  const mobileLayout = useMobileLayout();

  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);
  const loadAbortRef = useRef<AbortController | null>(null);
  const mutationAbortRef = useRef<AbortController | null>(null);
  const savingRef = useRef(false);
  const pendingMutationRef = useRef<MutationIntent | null>(null);
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const startedRef = useRef(false);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const previousUserIdRef = useRef(userId);
  const pomodoroReconcileRef = useRef<() => void>(() => {});

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadSeqRef.current += 1;
      loadAbortRef.current?.abort();
      mutationAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (previousUserIdRef.current !== userId) {
      previousUserIdRef.current = userId;
      setFilters(EMPTY_FILTERS);
    }
  }, [userId]);

  const todayCount = tasks.filter((task) => task.column === "today").length;
  const todayState = todayLimitState(todayCount);
  const labelSuggestions = getLabelSuggestions(tasks);
  const filtersActive = hasActiveFilters(filters);
  const filteredTasks = filterTasks(tasks, filters);
  const activeFilterDescription = describeActiveFilters(filters);
  const noFilteredResults = tasks.length > 0 && filtersActive && filteredTasks.length === 0;
  const editingTask =
    editingTaskId === null ? undefined : tasks.find((task) => task.id === editingTaskId);
  const deletingTask =
    deletingTaskId === null ? undefined : tasks.find((task) => task.id === deletingTaskId);

  useEffect(() => {
    if (todayCount < TODAY_LIMIT) {
      setLimitNotice(false);
    }
  }, [todayCount]);

  const handleSessionExpired = useCallback(() => {
    onSessionExpiredRef.current?.();
  }, []);

  const expireSession = useCallback(() => {
    loadSeqRef.current += 1;
    loadAbortRef.current?.abort();
    pendingMutationRef.current = null;
    setTasks([]);
    setCreateOpen(false);
    setDraft(emptyTaskDraft());
    setFormErrors({});
    setFocusRequest({ field: "title", nonce: 0 });
    setDetailsOpen(false);
    setEditingTaskId(null);
    setDeletingTaskId(null);
    setPhase("loading");
    setMutationError(null);
    setSuccess(null);
    setLimitNotice(false);
    setFilters(EMPTY_FILTERS);
    setOpenMenuTaskId(null);
    setDraggingTaskId(null);
    handleSessionExpired();
  }, [handleSessionExpired]);

  const loadTasks = useCallback(
    async (mode: "initial" | "refresh") => {
      if (savingRef.current) {
        return;
      }
      const effectiveMode: "initial" | "refresh" =
        mode === "refresh" && phaseRef.current === "ready" ? "refresh" : "initial";
      const seq = ++loadSeqRef.current;
      loadAbortRef.current?.abort();
      const controller = new AbortController();
      loadAbortRef.current = controller;
      if (effectiveMode === "initial") {
        startedRef.current = true;
        setPhase("loading");
        setTasks([]);
      }

      const result = await getTasks(controller.signal);
      if (!mountedRef.current || seq !== loadSeqRef.current) {
        return;
      }
      if (result.ok) {
        if (savingRef.current) {
          return;
        }
        setTasks(result.data.tasks);
        setPhase("ready");
        return;
      }
      if (result.aborted) {
        return;
      }
      if (result.status === 401 || result.code === "SESSION_REQUIRED") {
        expireSession();
        return;
      }
      if (effectiveMode === "initial" || phaseRef.current !== "ready") {
        setPhase("load-error");
      }
    },
    [expireSession],
  );

  useEffect(() => {
    if (Number.isFinite(refreshToken)) {
      void loadTasks(startedRef.current ? "refresh" : "initial");
    }
  }, [loadTasks, refreshToken]);

  const refreshAfterMutation = useCallback(async () => {
    if (savingRef.current) {
      return;
    }
    const seq = ++loadSeqRef.current;
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;

    const result = await getTasks(controller.signal);
    if (!mountedRef.current || seq !== loadSeqRef.current || savingRef.current) {
      return;
    }
    if (result.ok) {
      setTasks(result.data.tasks);
      setPhase("ready");
      return;
    }
    if (result.aborted) {
      return;
    }
    if (result.status === 401 || result.code === "SESSION_REQUIRED") {
      expireSession();
    }
  }, [expireSession]);

  const handleStartFocusResult = useCallback(
    (serverTask: Task | null, taskId: string) => {
      // Leituras antigas do quadro não podem sobrescrever a coluna devolvida pelo startFocus.
      loadSeqRef.current += 1;
      loadAbortRef.current?.abort();
      loadAbortRef.current = null;
      if (serverTask === null) {
        setTasks((previous) => previous.filter((task) => task.id !== taskId));
      } else {
        setTasks((previous) => {
          if (!previous.some((task) => task.id === serverTask.id)) {
            return previous;
          }
          return [...previous.filter((task) => task.id !== serverTask.id), serverTask];
        });
        setCardFocusRequest((previous) => ({
          id: serverTask.id,
          nonce: (previous?.nonce ?? 0) + 1,
        }));
      }
      void refreshAfterMutation();
      pomodoroReconcileRef.current();
    },
    [refreshAfterMutation],
  );

  const taskTitle = useCallback(
    (id: string) => tasks.find((task) => task.id === id)?.title,
    [tasks],
  );

  const pomodoro = usePomodoro({
    userId,
    enabled: phase === "ready",
    onSessionExpired: expireSession,
    onBoardRefresh: () => {
      void refreshAfterMutation();
    },
    taskTitle,
    onStartFocusResult: handleStartFocusResult,
  });
  pomodoroReconcileRef.current = pomodoro.reconcile;

  const applyServerTask = useCallback((intent: MutationIntent, serverTask: Task) => {
    setTasks((previous) => {
      if (intent.kind === "create") {
        if (previous.some((task) => task.id === serverTask.id)) {
          return previous;
        }
        return [...previous, serverTask];
      }
      if (!previous.some((task) => task.id === serverTask.id)) {
        return previous;
      }
      if (intent.kind === "edit") {
        return previous.map((task) => (task.id === serverTask.id ? serverTask : task));
      }
      return [...previous.filter((task) => task.id !== serverTask.id), serverTask];
    });
  }, []);

  const runMutation = useCallback(
    async (intent: MutationIntent) => {
      if (savingRef.current) {
        return;
      }
      savingRef.current = true;
      loadSeqRef.current += 1;
      loadAbortRef.current?.abort();
      loadAbortRef.current = null;
      setSaving(true);
      setMutationError(null);
      setSuccess(null);
      setLimitNotice(false);
      pendingMutationRef.current = intent;
      mutationAbortRef.current?.abort();
      const controller = new AbortController();
      mutationAbortRef.current = controller;

      let result: ApiResult<TaskPayload> | ApiResult<DeletePayload>;
      if (intent.kind === "create") {
        result = await createTask(
          { operationId: intent.operationId, ...intent.details },
          controller.signal,
        );
      } else if (intent.kind === "move") {
        result = await moveTask(
          intent.id,
          { operationId: intent.operationId, column: intent.column },
          controller.signal,
        );
      } else if (intent.kind === "edit") {
        result = await editTaskDetails(
          intent.id,
          { operationId: intent.operationId, ...intent.details },
          controller.signal,
        );
      } else {
        result = await deleteTaskRequest(
          intent.id,
          { operationId: intent.operationId },
          controller.signal,
        );
      }

      if (!mountedRef.current || controller.signal.aborted) {
        savingRef.current = false;
        return;
      }
      savingRef.current = false;
      setSaving(false);
      if (result.ok) {
        pendingMutationRef.current = null;
        setMutationError(null);
        setOpenMenuTaskId(null);
        setDraggingTaskId(null);
        if (intent.kind === "delete") {
          const deletedId = (result.data as DeletePayload).deletedId;
          setTasks((previous) => previous.filter((task) => task.id !== deletedId));
          setDeletingTaskId(null);
          setSuccess(DELETE_SUCCESS);
          pomodoroReconcileRef.current();
        } else {
          const serverTask = (result.data as TaskPayload).task;
          applyServerTask(intent, serverTask);
          if (intent.kind === "create") {
            setCreateOpen(false);
            setDraft(emptyTaskDraft());
            setFormErrors({});
            setDetailsOpen(false);
            setSuccess(CREATED_FEEDBACK);
          } else if (intent.kind === "edit") {
            setEditingTaskId(null);
            setCardFocusRequest((previous) => ({
              id: intent.id,
              nonce: (previous?.nonce ?? 0) + 1,
            }));
            setSuccess(EDIT_SUCCESS);
          } else {
            setCardFocusRequest((previous) => ({
              id: intent.id,
              nonce: (previous?.nonce ?? 0) + 1,
            }));
            setSuccess(
              `Tarefa movida para ${COLUMN_LABELS[intent.column]} e sincronizada com sua conta.`,
            );
          }
        }
        void refreshAfterMutation();
        return;
      }
      if (result.aborted) {
        return;
      }
      if (result.status === 401 || result.code === "SESSION_REQUIRED") {
        expireSession();
        return;
      }
      if (intent.kind === "move" && result.status === 409 && result.code === TODAY_LIMIT_CODE) {
        pendingMutationRef.current = null;
        setMutationError(null);
        setSuccess(null);
        setOpenMenuTaskId(null);
        setDraggingTaskId(null);
        setLimitNotice(true);
        setCardFocusRequest((previous) => ({
          id: intent.id,
          nonce: (previous?.nonce ?? 0) + 1,
        }));
        void refreshAfterMutation();
        return;
      }
      if ((intent.kind === "edit" || intent.kind === "delete") && result.status === 404) {
        pendingMutationRef.current = null;
        setMutationError(null);
        setSuccess(MISSING_SUCCESS);
        if (intent.kind === "edit") {
          setEditingTaskId(null);
        } else {
          setDeletingTaskId(null);
        }
        void refreshAfterMutation();
        return;
      }

      setSuccess(null);
      if (intent.kind === "edit") {
        setMutationError(EDIT_ERROR);
      } else if (intent.kind === "delete") {
        setMutationError(DELETE_ERROR);
      } else {
        setMutationError(SAVE_ERROR);
        if (intent.kind === "move") {
          setCardFocusRequest((previous) => ({
            id: intent.id,
            nonce: (previous?.nonce ?? 0) + 1,
          }));
        }
      }
    },
    [applyServerTask, expireSession, refreshAfterMutation],
  );

  const handleOpenMenu = useCallback((id: string) => {
    setLimitNotice(false);
    setOpenMenuTaskId(id);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setOpenMenuTaskId(null);
  }, []);

  const handleDragStart = useCallback((id: string) => {
    setLimitNotice(false);
    setOpenMenuTaskId(null);
    setDraggingTaskId(id);
  }, []);

  const handleDragEnd = useCallback(() => {
    setDraggingTaskId(null);
  }, []);

  const handleTitleChange = (value: string) => {
    setDraft((previous) => ({ ...previous, title: value }));
    setLimitNotice(false);
    setFormErrors((previous) => ({ ...previous, title: undefined }));
    if (mutationError !== null) {
      setMutationError(null);
    }
  };

  const handleDescriptionChange = (value: string) => {
    setDraft((previous) => ({ ...previous, description: value }));
    setFormErrors((previous) => ({ ...previous, description: undefined }));
    if (mutationError !== null) {
      setMutationError(null);
    }
  };

  const handlePriorityChange = (value: Priority | null) => {
    setDraft((previous) => ({ ...previous, priority: value }));
    if (mutationError !== null) {
      setMutationError(null);
    }
  };

  const handleLabelChange = (value: string) => {
    setDraft((previous) => ({ ...previous, label: value }));
    setFormErrors((previous) => ({ ...previous, label: undefined }));
    if (mutationError !== null) {
      setMutationError(null);
    }
  };

  const handleFilterQueryChange = (query: string) => {
    setFilters((previous) => ({ ...previous, query }));
  };

  const handleFilterPriorityChange = (priority: Priority | null) => {
    setFilters((previous) => ({ ...previous, priority }));
  };

  const handleFilterLabelChange = (label: string | null) => {
    setFilters((previous) => ({ ...previous, label }));
  };

  const handleClearFilters = () => {
    setFilters(EMPTY_FILTERS);
  };

  const handleReturnToCard = useCallback((id: string) => {
    setFilters(EMPTY_FILTERS);
    setCardFocusRequest((previous) => ({ id, nonce: (previous?.nonce ?? 0) + 1 }));
  }, []);

  const handleToggleDetails = () => {
    if (savingRef.current) {
      return;
    }
    setDetailsOpen((value) => !value);
  };

  const handleOpenCreate = () => {
    if (savingRef.current || phase !== "ready") {
      return;
    }
    setLimitNotice(false);
    setSuccess(null);
    setMutationError(null);
    setOpenMenuTaskId(null);
    setDraggingTaskId(null);
    setEditingTaskId(null);
    setDeletingTaskId(null);
    setCreateOpen(true);
    setFocusRequest((previous) => ({
      field: "title",
      nonce: previous.nonce + 1,
    }));
  };

  const handleCloseCreate = () => {
    if (savingRef.current) {
      return;
    }
    setCreateOpen(false);
    setMutationError(null);
    setFocusRequest({ field: "title", nonce: 0 });
  };

  const handleSubmit = () => {
    if (savingRef.current || phase !== "ready") {
      return;
    }
    setLimitNotice(false);
    const validated = validateTaskDraft(draft, TITLE_REQUIRED_CREATE);
    if (!validated.ok) {
      setSuccess(null);
      setFormErrors(validated.errors);
      if (validated.firstField !== "title") {
        setDetailsOpen(true);
      }
      setFocusRequest((previous) => ({
        field: validated.firstField,
        nonce: previous.nonce + 1,
      }));
      return;
    }

    setFormErrors({});
    const pending = pendingMutationRef.current;
    if (pending?.kind === "create" && sameTaskDetails(pending.details, validated.details)) {
      void runMutation(pending);
      return;
    }
    void runMutation({
      kind: "create",
      operationId: createOperationId(),
      details: validated.details,
    });
  };

  const handleEditStart = (id: string) => {
    if (savingRef.current || phase !== "ready") {
      return;
    }
    setLimitNotice(false);
    setSuccess(null);
    setMutationError(null);
    setOpenMenuTaskId(null);
    setDraggingTaskId(null);
    setEditingTaskId(id);
  };

  const handleEditCancel = () => {
    if (savingRef.current) {
      return;
    }
    if (pendingMutationRef.current?.kind === "edit") {
      pendingMutationRef.current = null;
    }
    setMutationError(null);
    setEditingTaskId(null);
  };

  const handleEditSubmit = (details: TaskDetails) => {
    if (savingRef.current || phase !== "ready" || editingTaskId === null) {
      return;
    }
    const pending = pendingMutationRef.current;
    if (
      pending?.kind === "edit" &&
      pending.id === editingTaskId &&
      sameTaskDetails(pending.details, details)
    ) {
      void runMutation(pending);
      return;
    }
    void runMutation({
      kind: "edit",
      operationId: createOperationId(),
      id: editingTaskId,
      details,
    });
  };

  const handleDeleteStart = (id: string) => {
    if (savingRef.current || phase !== "ready") {
      return;
    }
    setLimitNotice(false);
    setSuccess(null);
    setMutationError(null);
    setOpenMenuTaskId(null);
    setDraggingTaskId(null);
    setEditingTaskId(null);
    setDeletingTaskId(id);
  };

  const handleDeleteCancel = () => {
    if (savingRef.current) {
      return;
    }
    if (pendingMutationRef.current?.kind === "delete") {
      pendingMutationRef.current = null;
    }
    setMutationError(null);
    setDeletingTaskId(null);
  };

  const handleDeleteConfirm = () => {
    if (savingRef.current || phase !== "ready" || deletingTaskId === null) {
      return;
    }
    const pending = pendingMutationRef.current;
    if (pending?.kind === "delete" && pending.id === deletingTaskId) {
      void runMutation(pending);
      return;
    }
    void runMutation({
      kind: "delete",
      operationId: createOperationId(),
      id: deletingTaskId,
    });
  };

  const handleMove = (id: string, column: Column) => {
    setOpenMenuTaskId(null);
    setDraggingTaskId(null);
    if (savingRef.current || phase !== "ready") {
      return;
    }
    const current = tasks.find((task) => task.id === id);
    if (
      current !== undefined &&
      current.column !== "today" &&
      column === "today" &&
      todayCount >= TODAY_LIMIT
    ) {
      pendingMutationRef.current = null;
      setMutationError(null);
      setSuccess(null);
      setLimitNotice(true);
      setCardFocusRequest((previous) => ({
        id,
        nonce: (previous?.nonce ?? 0) + 1,
      }));
      void loadTasks("refresh");
      return;
    }
    const result = move(tasks, id, column);
    if (!result.ok) {
      return;
    }
    setLimitNotice(false);

    const pending = pendingMutationRef.current;
    if (pending?.kind === "move" && pending.id === id && pending.column === column) {
      void runMutation(pending);
      return;
    }
    void runMutation({
      kind: "move",
      operationId: createOperationId(),
      id,
      column,
    });
  };

  const handleRetryMutation = () => {
    const pending = pendingMutationRef.current;
    if (pending !== null) {
      void runMutation(pending);
    }
  };

  const handleColumnDragOver = (event: DragEvent<HTMLElement>) => {
    if (draggingTaskId === null && !event.dataTransfer.types.includes(TASK_DRAG_TYPE)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  };

  const handleColumnDrop = (event: DragEvent<HTMLElement>, column: Column) => {
    event.preventDefault();
    const id =
      event.dataTransfer.getData(TASK_DRAG_TYPE) ||
      event.dataTransfer.getData("text/plain") ||
      draggingTaskId;
    setDraggingTaskId(null);
    if (id) {
      handleMove(id, column);
    }
  };

  const visibleTaskIds = new Set(filteredTasks.map((task) => task.id));
  const allTimers = pomodoro.snapshot?.timers ?? [];
  const pillTimers = allTimers
    .filter(
      (timer) =>
        timer.state === "running" ||
        (timer.state === "paused" && pomodoro.remainingFor(timer) < durationFor(timer.mode)),
    )
    .sort((left, right) => {
      const priority: Readonly<Record<string, number>> = { running: 0, paused: 1 };
      const stateDiff = (priority[left.state] ?? 2) - (priority[right.state] ?? 2);
      if (stateDiff !== 0) {
        return stateDiff;
      }
      const leftHidden = visibleTaskIds.has(left.taskId) ? 1 : 0;
      const rightHidden = visibleTaskIds.has(right.taskId) ? 1 : 0;
      if (leftHidden !== rightHidden) {
        return leftHidden - rightHidden;
      }
      return left.taskId.localeCompare(right.taskId);
    });
  const pillTimer = pillTimers[0];
  const pillRemaining = pillTimer ? pomodoro.remainingFor(pillTimer) : 0;
  const pillTitle = pillTimer ? (taskTitle(pillTimer.taskId) ?? "Tarefa") : "";
  const pillControls = pillTimer ? timerControls(pillTimer) : [];
  const pillPrimary = pillControls.find((control) => control.primary) ?? pillControls[0];
  const pillHidden = pillTimer !== undefined && !visibleTaskIds.has(pillTimer.taskId);
  const finishAlertTask =
    pomodoro.finishAlert === null
      ? undefined
      : tasks.find((task) => task.id === pomodoro.finishAlert?.taskId);
  const noticeTitle =
    pomodoro.notice?.kind === "paused" && pomodoro.notice.taskId !== undefined
      ? (taskTitle(pomodoro.notice.taskId) ?? "uma tarefa")
      : null;

  const openMenuTask =
    openMenuTaskId === null ? undefined : tasks.find((task) => task.id === openMenuTaskId);
  const openMenuColumn = openMenuTask?.column ?? null;

  const soundControl =
    phase === "ready" ? (
      <button
        type="button"
        className="sound-toggle"
        aria-pressed={pomodoro.soundEnabled}
        aria-label={pomodoro.soundEnabled ? "Som suave: Ligado" : "Som suave: Silenciado"}
        title={pomodoro.soundEnabled ? "Som suave: Ligado" : "Som suave: Silenciado"}
        onClick={pomodoro.toggleSound}
      >
        {pomodoro.soundEnabled ? (
          <svg
            className="sound-icon"
            viewBox="0 0 18 18"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3.5 7h2.3L9 4.3v9.4L5.8 11H3.5z" />
            <path d="M12 6.4a3.6 3.6 0 0 1 0 5.2M13.9 4.5a6.3 6.3 0 0 1 0 9" />
          </svg>
        ) : (
          <svg
            className="sound-icon"
            viewBox="0 0 18 18"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3.5 7h2.3L9 4.3v9.4L5.8 11H3.5z" />
            <path d="m12 6.8 3.2 4.4M15.2 6.8 12 11.2" />
          </svg>
        )}
        <span className="visually-hidden">
          {pomodoro.soundEnabled ? "Som suave: Ligado" : "Som suave: Silenciado"}
        </span>
      </button>
    ) : null;
  const newTaskControl =
    phase === "ready" ? (
      <button type="button" className="primary-button new-task-button" onClick={handleOpenCreate}>
        + Nova tarefa
      </button>
    ) : null;
  const timerPill =
    phase === "ready" && pillTimer !== undefined && pillPrimary !== undefined ? (
      <div
        className={`board-timer-pill${pillHidden ? " pomodoro-hidden-bar" : ""}`}
        role="status"
        data-timer-pill-state={pillTimer.state}
      >
        <span className="timer-pill-dot" aria-hidden="true" />
        <span className="timer-pill-label">
          <span className="timer-pill-mode">
            {modeLabel(pillTimer.mode)} {pillTimer.state === "running" ? "ativo" : "pausado"}
          </span>
          <span className="timer-pill-sep" aria-hidden="true">
            •
          </span>
          <span className="timer-display">{formatClock(pillRemaining)}</span>
        </span>
        {pillHidden && (
          <span className="visually-hidden">
            {" "}
            {describeHiddenTimer(pillTimer, pillRemaining, pillTitle)}
          </span>
        )}
        <button
          type="button"
          className="timer-pill-action"
          aria-label={pillPrimary.label}
          disabled={pomodoro.busy}
          onClick={() => pomodoro.runAction(pillPrimary.action, pillTimer.taskId)}
        >
          {pillPrimary.label}
        </button>
        {pillHidden && (
          <button
            type="button"
            className="timer-pill-return"
            onClick={() => handleReturnToCard(pillTimer.taskId)}
          >
            Voltar ao card
          </button>
        )}
      </div>
    ) : null;
  const renderedHeader =
    typeof header === "function" ? header(soundControl, newTaskControl) : header;

  return (
    <div className="app-shell">
      {renderedHeader ?? (
        <header className="app-header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              K
            </span>
            <h1>Kanban Foco</h1>
          </div>
          <div className="account-area">
            {newTaskControl}
            {soundControl}
          </div>
        </header>
      )}

      <main className="app-main" data-board-phase={phase}>
        {phase === "loading" && <LoadingBoard />}

        {phase === "load-error" && (
          <div className="board-alert board-alert-error board-load-error" role="alert">
            <p>{LOAD_ERROR}</p>
            <div className="board-error-actions">
              <button
                type="button"
                className="retry-button"
                onClick={() => void loadTasks("initial")}
              >
                Tentar novamente
              </button>
              {onLogout && (
                <button type="button" className="retry-button" onClick={onLogout}>
                  Sair
                </button>
              )}
            </div>
          </div>
        )}

        {phase === "ready" && (
          <>
            {pomodoro.audioWarning !== null && (
              <div className="board-alert board-alert-warning pomodoro-audio-warning" role="status">
                <p>{pomodoro.audioWarning}</p>
                <button type="button" className="retry-button" onClick={pomodoro.retryAudio}>
                  Tentar ligar o som
                </button>
              </div>
            )}

            <BoardFilters
              filters={filters}
              labelSuggestions={labelSuggestions}
              timerSlot={timerPill}
              onQueryChange={handleFilterQueryChange}
              onPriorityChange={handleFilterPriorityChange}
              onLabelChange={handleFilterLabelChange}
              onClear={handleClearFilters}
            />

            {filtersActive && (
              <div className="visually-hidden board-filter-banner" role="status">
                <p>
                  {`Filtro ativo: mostrando ${filteredTasks.length} de ${tasks.length} tarefas. O contador de Hoje (${todayCount}/3) continua exibindo o total real salvo na conta (não apenas os cards filtrados).`}
                </p>
              </div>
            )}

            {pomodoro.finishAlert !== null && finishAlertTask !== undefined && (
              <div className="board-alert pomodoro-finish-alert" role="alert">
                <p>
                  {finishAlertMessage(
                    {
                      mode: pomodoro.finishAlert.mode,
                      focusCycles: pomodoro.finishAlert.focusCycles,
                    },
                    finishAlertTask.title,
                  )}
                </p>
                <button
                  type="button"
                  className="retry-button"
                  onClick={pomodoro.dismissFinishAlert}
                >
                  Dispensar alerta de fim de ciclo
                </button>
              </div>
            )}

            {pomodoro.notice !== null && (
              <div className="board-alert board-alert-info pomodoro-notice" role="status">
                <p>
                  {pomodoro.notice.kind === "paused"
                    ? `A tarefa “${noticeTitle ?? "uma tarefa"}” foi pausada para manter um timer ativo por vez.`
                    : (pomodoro.notice.message ?? "")}
                </p>
                <button type="button" className="retry-button" onClick={pomodoro.dismissNotice}>
                  Dispensar aviso do timer
                </button>
              </div>
            )}

            {pomodoro.error !== null && (
              <div className="board-alert board-alert-error pomodoro-error" role="alert">
                <p>{pomodoro.error.message}</p>
                {pomodoro.error.canRetry && (
                  <button
                    type="button"
                    className="retry-button"
                    disabled={pomodoro.busy}
                    onClick={pomodoro.retryPending}
                  >
                    Tentar novamente
                  </button>
                )}
              </div>
            )}

            {limitNotice && (
              <div className="board-alert board-alert-warning board-limit-notice" role="alert">
                <p>{todayBlockWarning(Math.max(todayCount, TODAY_LIMIT), mobileLayout)}</p>
              </div>
            )}

            {!limitNotice && todayCount > TODAY_LIMIT && (
              <div className="board-alert board-alert-warning board-limit-banner" role="status">
                <p>{todayOverLimitWarning(todayCount)}</p>
              </div>
            )}

            {mutationError !== null &&
              pendingMutationRef.current?.kind !== "edit" &&
              pendingMutationRef.current?.kind !== "delete" &&
              pendingMutationRef.current?.kind !== "create" && (
                <div className="board-alert board-alert-error" role="alert">
                  <p>{mutationError}</p>
                  <button
                    type="button"
                    className="retry-button"
                    disabled={saving}
                    onClick={handleRetryMutation}
                  >
                    Tentar novamente
                  </button>
                </div>
              )}

            {success !== null && (
              <p className="board-success" role="status">
                {success}
              </p>
            )}

            {tasks.length === 0 && <p className="empty-banner">{EMPTY_MESSAGE}</p>}

            {noFilteredResults && (
              <section className="filter-empty" role="status" aria-live="polite">
                <p className="filter-empty-title">
                  Nenhuma tarefa encontrada para {activeFilterDescription}.
                </p>
                <p className="filter-empty-help">
                  Tente outro termo de busca ou limpe os filtros para ver todo o quadro novamente.
                </p>
              </section>
            )}

            <BoardColumns
              tasks={filteredTasks}
              hasBoardTasks={tasks.length > 0}
              filterActive={filtersActive}
              todayCount={todayCount}
              todayState={todayState}
              timersByTask={pomodoro.timersByTask}
              remainingFor={pomodoro.remainingFor}
              timerBusy={pomodoro.busy}
              timerInFlight={pomodoro.inFlight}
              onTimerAction={pomodoro.runAction}
              openMenuTaskId={openMenuTaskId}
              openMenuColumn={openMenuColumn}
              draggingTaskId={draggingTaskId}
              cardFocusRequest={cardFocusRequest}
              busy={saving}
              onOpenMenu={handleOpenMenu}
              onCloseMenu={handleCloseMenu}
              onMove={handleMove}
              onEdit={handleEditStart}
              onDelete={handleDeleteStart}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOverColumn={handleColumnDragOver}
              onDropColumn={handleColumnDrop}
            />

            <p className="board-footer">
              {todayState === "over"
                ? `Acima do limite (${todayCount}/3) · todas as tarefas seguem visíveis · nada é movido ou apagado · novas entradas bloqueadas até Hoje cair abaixo de 3.`
                : filtersActive
                  ? FILTER_FOOTER
                  : EMPTY_FOOTER}
            </p>

            {createOpen && (
              <CreateTaskDialog
                title={draft.title}
                description={draft.description}
                priority={draft.priority}
                label={draft.label}
                errors={formErrors}
                focusRequest={focusRequest}
                expanded={detailsOpen}
                suggestions={labelSuggestions}
                busy={saving}
                error={pendingMutationRef.current?.kind === "create" ? mutationError : null}
                onTitleChange={handleTitleChange}
                onDescriptionChange={handleDescriptionChange}
                onPriorityChange={handlePriorityChange}
                onLabelChange={handleLabelChange}
                onToggleDetails={handleToggleDetails}
                onCancel={handleCloseCreate}
                onSubmit={handleSubmit}
                onRetry={handleRetryMutation}
              />
            )}

            {editingTask !== undefined && (
              <TaskEditorDialog
                key={editingTask.id}
                task={editingTask}
                suggestions={labelSuggestions}
                saving={saving}
                error={pendingMutationRef.current?.kind === "edit" ? mutationError : null}
                onCancel={handleEditCancel}
                onSubmit={handleEditSubmit}
                onRetry={handleRetryMutation}
              />
            )}

            {deletingTask !== undefined && (
              <DeleteConfirmDialog
                key={deletingTask.id}
                task={deletingTask}
                todayCount={todayCount}
                timerActive={pomodoro.timersByTask.has(deletingTask.id)}
                deleting={saving}
                error={pendingMutationRef.current?.kind === "delete" ? mutationError : null}
                onCancel={handleDeleteCancel}
                onConfirm={handleDeleteConfirm}
                onRetry={handleRetryMutation}
              />
            )}

            {userId !== undefined && (
              <ImportOffer
                userId={userId}
                onImported={() => void loadTasks("refresh")}
                onSessionExpired={expireSession}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function LoadingBoard() {
  return (
    <div className="board-loading" role="status" aria-live="polite" aria-busy="true">
      <p className="loading-text">
        Nenhuma tarefa aparece até a leitura terminar; a sessão não é perdida.
      </p>
      <div className="board-columns" aria-hidden="true">
        {COLUMNS.map((column) => (
          <div className="board-column skeleton-column" key={column}>
            <span className="skeleton-bar skeleton-title" />
            <span className="skeleton-bar" />
            <span className="skeleton-bar" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface BoardColumnsProps {
  tasks: readonly Task[];
  hasBoardTasks: boolean;
  filterActive: boolean;
  todayCount: number;
  todayState: TodayLimitState;
  timersByTask: ReadonlyMap<string, PomodoroTimer>;
  remainingFor: (timer: PomodoroTimer) => number;
  timerBusy: boolean;
  timerInFlight: { readonly taskId: string; readonly action: PomodoroAction } | null;
  onTimerAction: (action: PomodoroAction, taskId: string) => void;
  openMenuTaskId: string | null;
  openMenuColumn: Column | null;
  draggingTaskId: string | null;
  cardFocusRequest: CardFocusRequest | null;
  busy: boolean;
  onOpenMenu: (id: string) => void;
  onCloseMenu: () => void;
  onMove: (id: string, column: Column) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onDragOverColumn: (event: DragEvent<HTMLElement>) => void;
  onDropColumn: (event: DragEvent<HTMLElement>, column: Column) => void;
}

function BoardColumns({
  tasks,
  hasBoardTasks,
  filterActive,
  todayCount,
  todayState,
  timersByTask,
  remainingFor,
  timerBusy,
  timerInFlight,
  onTimerAction,
  openMenuTaskId,
  openMenuColumn,
  draggingTaskId,
  cardFocusRequest,
  busy,
  onOpenMenu,
  onCloseMenu,
  onMove,
  onEdit,
  onDelete,
  onDragStart,
  onDragEnd,
  onDragOverColumn,
  onDropColumn,
}: BoardColumnsProps) {
  return (
    <div className="board-columns">
      {COLUMNS.map((column) => {
        const label = COLUMN_LABELS[column];
        const headingId = `column-${column}-heading`;
        const columnTasks = tasks.filter((task) => task.column === column);
        const isMenuSource = openMenuColumn === column;
        const columnClass =
          column === "today" && todayState !== "neutral" ? ` column-today-${todayState}` : "";

        return (
          <section
            className={`board-column${isMenuSource ? " column-source" : ""}${columnClass}`}
            data-column={column}
            data-menu-open={isMenuSource ? "true" : undefined}
            data-limit-state={column === "today" ? todayState : undefined}
            key={column}
            aria-labelledby={headingId}
            aria-busy={busy || undefined}
            onDragOver={onDragOverColumn}
            onDrop={(event) => onDropColumn(event, column)}
          >
            <header className="column-header">
              <h2 id={headingId}>{label}</h2>
              {column === "today" ? (
                <span className="column-count today-counter" data-limit-state={todayState}>
                  {todayCount}/3
                </span>
              ) : (
                <span className="column-count">{columnTasks.length}</span>
              )}
            </header>
            {column === "today" && todayState !== "neutral" && (
              <p className={`today-help today-help-${todayState}`}>
                {todayState === "over"
                  ? "Acima do limite · novas entradas bloqueadas"
                  : "Limite atingido · libere espaço em Hoje"}
              </p>
            )}
            {columnTasks.length === 0 ? (
              <p className="column-empty">
                {filterActive && hasBoardTasks
                  ? `Nenhum resultado em ${label}`
                  : EMPTY_COLUMN_MESSAGES[column]}
              </p>
            ) : (
              <ul className="task-list" aria-label={`Tarefas em ${label}`}>
                {columnTasks.map((task) => {
                  const timer = timersByTask.get(task.id);
                  return (
                    <Card
                      key={task.id}
                      task={task}
                      todayCount={todayCount}
                      menuOpen={openMenuTaskId === task.id}
                      dragging={draggingTaskId === task.id}
                      busy={busy}
                      timer={timer}
                      remainingMs={timer === undefined ? undefined : remainingFor(timer)}
                      timerBusy={timerBusy}
                      savingComplete={
                        timerInFlight?.taskId === task.id && timerInFlight.action === "complete"
                      }
                      focusRequest={cardFocusRequest?.id === task.id ? cardFocusRequest.nonce : 0}
                      onTimerAction={onTimerAction}
                      onOpenMenu={onOpenMenu}
                      onCloseMenu={onCloseMenu}
                      onMove={onMove}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onDragStart={onDragStart}
                      onDragEnd={onDragEnd}
                    />
                  );
                })}
              </ul>
            )}
            {column === "today" && filterActive && (
              <p className="today-filter-help">
                Mostrando {columnTasks.length} de {todayCount} tarefas salvas em Hoje (filtro
                ativo).
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
