import { type DragEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createOperationId, createTask, getTasks, moveTask } from "../../api/tasks";
import { Card, TASK_DRAG_TYPE } from "./Card";
import { ImportOffer } from "./import/ImportOffer";
import { boardError, COLUMN_LABELS, COLUMNS, type Column, move, type Task } from "./model";
import { TaskForm } from "./TaskForm";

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
const EMPTY_MESSAGE = "Seu quadro está vazio. Crie sua primeira tarefa acima para começar.";
const TODAY_LIMIT = 3;
const TODAY_LIMIT_CODE = "TODAY_LIMIT_REACHED";
const EMPTY_FOOTER =
  "Sincronizado com sua conta · suas tarefas ficam disponíveis em qualquer aparelho conectado";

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
  | { readonly kind: "create"; readonly operationId: string; readonly title: string }
  | {
      readonly kind: "move";
      readonly operationId: string;
      readonly id: string;
      readonly column: Column;
    };

interface CardFocusRequest {
  readonly id: string;
  readonly nonce: number;
}

interface BoardProps {
  header?: ReactNode;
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
  const [tasks, setTasks] = useState<readonly Task[]>([]);
  const [title, setTitle] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [cardFocusRequest, setCardFocusRequest] = useState<CardFocusRequest | null>(null);
  const [limitNotice, setLimitNotice] = useState(false);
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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadSeqRef.current += 1;
      loadAbortRef.current?.abort();
      mutationAbortRef.current?.abort();
    };
  }, []);

  const todayCount = tasks.filter((task) => task.column === "today").length;
  const todayState = todayLimitState(todayCount);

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
    setTitle("");
    setPhase("loading");
    setMutationError(null);
    setSuccess(null);
    setLimitNotice(false);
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

      const result =
        intent.kind === "create"
          ? await createTask(
              { operationId: intent.operationId, title: intent.title },
              controller.signal,
            )
          : await moveTask(
              intent.id,
              { operationId: intent.operationId, column: intent.column },
              controller.signal,
            );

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
        applyServerTask(intent, result.data.task);
        if (intent.kind === "create") {
          setTitle("");
          setFieldError(null);
          setSuccess(CREATED_FEEDBACK);
        } else {
          setCardFocusRequest((previous) => ({
            id: intent.id,
            nonce: (previous?.nonce ?? 0) + 1,
          }));
          setSuccess(
            `Tarefa movida para ${COLUMN_LABELS[intent.column]} e sincronizada com sua conta.`,
          );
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

      setSuccess(null);
      setMutationError(SAVE_ERROR);
      if (intent.kind === "move") {
        setCardFocusRequest((previous) => ({
          id: intent.id,
          nonce: (previous?.nonce ?? 0) + 1,
        }));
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
    setTitle(value);
    setLimitNotice(false);
    if (fieldError !== null) {
      setFieldError(null);
    }
    if (mutationError !== null) {
      setMutationError(null);
    }
  };

  const handleSubmit = () => {
    if (savingRef.current || phase !== "ready") {
      return;
    }
    setLimitNotice(false);
    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setSuccess(null);
      setFieldError(boardError("TITLE_REQUIRED").message);
      setFocusRequest((value) => value + 1);
      return;
    }

    setFieldError(null);
    const pending = pendingMutationRef.current;
    if (pending?.kind === "create" && pending.title === trimmedTitle) {
      void runMutation(pending);
      return;
    }
    void runMutation({
      kind: "create",
      operationId: createOperationId(),
      title: trimmedTitle,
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

  const openMenuTask =
    openMenuTaskId === null ? undefined : tasks.find((task) => task.id === openMenuTaskId);
  const openMenuColumn = openMenuTask?.column ?? null;

  return (
    <div className="app-shell">
      {header ?? (
        <header className="app-header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              K
            </span>
            <div>
              <h1>Kanban Foco Diário</h1>
              <p className="brand-subtitle">
                Seu quadro pessoal · sincronizado em qualquer aparelho
              </p>
            </div>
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
            <TaskForm
              title={title}
              error={fieldError}
              focusRequest={focusRequest}
              busy={saving}
              onTitleChange={handleTitleChange}
              onSubmit={handleSubmit}
            />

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

            {mutationError !== null && (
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

            <BoardColumns
              tasks={tasks}
              todayCount={todayCount}
              todayState={todayState}
              openMenuTaskId={openMenuTaskId}
              openMenuColumn={openMenuColumn}
              draggingTaskId={draggingTaskId}
              cardFocusRequest={cardFocusRequest}
              busy={saving}
              onOpenMenu={handleOpenMenu}
              onCloseMenu={handleCloseMenu}
              onMove={handleMove}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOverColumn={handleColumnDragOver}
              onDropColumn={handleColumnDrop}
            />

            <p className="board-footer">
              {todayState === "over"
                ? `Acima do limite (${todayCount}/3) · todas as tarefas seguem visíveis · nada é movido ou apagado · novas entradas bloqueadas até Hoje cair abaixo de 3.`
                : EMPTY_FOOTER}
            </p>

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
  todayCount: number;
  todayState: TodayLimitState;
  openMenuTaskId: string | null;
  openMenuColumn: Column | null;
  draggingTaskId: string | null;
  cardFocusRequest: CardFocusRequest | null;
  busy: boolean;
  onOpenMenu: (id: string) => void;
  onCloseMenu: () => void;
  onMove: (id: string, column: Column) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onDragOverColumn: (event: DragEvent<HTMLElement>) => void;
  onDropColumn: (event: DragEvent<HTMLElement>, column: Column) => void;
}

function BoardColumns({
  tasks,
  todayCount,
  todayState,
  openMenuTaskId,
  openMenuColumn,
  draggingTaskId,
  cardFocusRequest,
  busy,
  onOpenMenu,
  onCloseMenu,
  onMove,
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
              <p className="column-empty">{EMPTY_COLUMN_MESSAGES[column]}</p>
            ) : (
              <ul className="task-list" aria-label={`Tarefas em ${label}`}>
                {columnTasks.map((task) => (
                  <Card
                    key={task.id}
                    task={task}
                    todayCount={todayCount}
                    menuOpen={openMenuTaskId === task.id}
                    dragging={draggingTaskId === task.id}
                    busy={busy}
                    focusRequest={cardFocusRequest?.id === task.id ? cardFocusRequest.nonce : 0}
                    onOpenMenu={onOpenMenu}
                    onCloseMenu={onCloseMenu}
                    onMove={onMove}
                    onDragStart={onDragStart}
                    onDragEnd={onDragEnd}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
