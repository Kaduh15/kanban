import { type DragEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Card, TASK_DRAG_TYPE } from "./Card";
import { boardError, COLUMNS, COLUMN_LABELS, create, move, type Column, type Task } from "./model";
import { load, save } from "./storage";
import { TaskForm } from "./TaskForm";

const EMPTY_COLUMN_MESSAGES: Readonly<Record<Column, string>> = {
  backlog: "Nenhuma tarefa em Backlog",
  today: "Nenhuma tarefa em Hoje",
  doing: "Nenhuma tarefa em andamento",
  done: "Nenhuma tarefa concluída",
};

const CREATED_FEEDBACK = "Tarefa criada em Backlog e salva neste navegador.";

type Phase = "loading" | "ready" | "read-error";

interface CardFocusRequest {
  readonly id: string;
  readonly nonce: number;
}

let fallbackIdCounter = 0;

function generateTaskId(tasks: readonly Task[]): string {
  let id = "";
  do {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      id = crypto.randomUUID();
    } else {
      fallbackIdCounter += 1;
      id = `task-${Date.now()}-${fallbackIdCounter}`;
    }
  } while (tasks.some((task) => task.id === id));
  return id;
}

interface BoardProps {
  header?: ReactNode;
}

export function Board({ header }: BoardProps = {}) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [tasks, setTasks] = useState<readonly Task[]>([]);
  const [title, setTitle] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [cardFocusRequest, setCardFocusRequest] = useState<CardFocusRequest | null>(null);
  const pendingFeedback = useRef<string | null>(null);

  useEffect(() => {
    const result = load();
    if (result.ok) {
      setTasks(result.value);
      setPhase("ready");
    } else {
      setPhase("read-error");
    }
  }, []);

  const handleOpenMenu = useCallback((id: string) => {
    setOpenMenuTaskId(id);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setOpenMenuTaskId(null);
  }, []);

  const handleDragStart = useCallback((id: string) => {
    setOpenMenuTaskId(null);
    setDraggingTaskId(id);
  }, []);

  const handleDragEnd = useCallback(() => {
    setDraggingTaskId(null);
  }, []);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (fieldError !== null) {
      setFieldError(null);
    }
  };

  const handleRetryRead = () => {
    const result = load();
    if (result.ok) {
      setTasks(result.value);
      setPhase("ready");
      setWriteError(null);
      setSuccess(null);
      pendingFeedback.current = null;
      setOpenMenuTaskId(null);
      setDraggingTaskId(null);
    } else {
      setPhase("read-error");
    }
  };

  const commitTasks = (nextTasks: readonly Task[], feedback: string) => {
    setTasks(nextTasks);
    const saved = save(nextTasks);
    if (saved.ok) {
      pendingFeedback.current = null;
      setWriteError(null);
      setSuccess(feedback);
    } else {
      pendingFeedback.current = feedback;
      setSuccess(null);
      setWriteError(saved.message);
    }
  };

  const handleSubmit = () => {
    const validation = create(tasks, generateTaskId(tasks), title);
    if (!validation.ok) {
      setSuccess(null);
      setFieldError(validation.message);
      setFocusRequest((value) => value + 1);
      return;
    }

    if (phase !== "ready") {
      return;
    }

    setTitle("");
    setFieldError(null);
    setOpenMenuTaskId(null);
    commitTasks(validation.value, CREATED_FEEDBACK);
  };

  const handleMove = (id: string, column: Column) => {
    setOpenMenuTaskId(null);
    setDraggingTaskId(null);
    if (phase !== "ready") {
      return;
    }

    const result = move(tasks, id, column);
    if (!result.ok) {
      return;
    }

    commitTasks(
      result.tasks,
      `Tarefa movida para ${COLUMN_LABELS[column]} e salva neste navegador.`,
    );
    setCardFocusRequest((previous) => ({ id, nonce: (previous?.nonce ?? 0) + 1 }));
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

  const handleRetryWrite = () => {
    const saved = save(tasks);
    if (saved.ok) {
      const feedback = pendingFeedback.current;
      pendingFeedback.current = null;
      setWriteError(null);
      setSuccess(feedback);
    } else {
      setWriteError(saved.message);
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
              <p className="brand-subtitle">Salvo automaticamente neste navegador · sem login</p>
            </div>
          </div>
          <span className="local-badge">Dados locais · sem conta</span>
        </header>
      )}

      <main className="app-main">
        <TaskForm
          title={title}
          error={fieldError}
          focusRequest={focusRequest}
          onTitleChange={handleTitleChange}
          onSubmit={handleSubmit}
        />

        {writeError !== null && (
          <div className="board-alert board-alert-error" role="alert">
            <p>{writeError}</p>
            <button type="button" className="retry-button" onClick={handleRetryWrite}>
              Tentar novamente
            </button>
          </div>
        )}

        {phase === "read-error" && (
          <div className="board-alert board-alert-error" role="alert">
            <p>{boardError("READ_ERROR").message}</p>
            <button type="button" className="retry-button" onClick={handleRetryRead}>
              Tentar novamente
            </button>
          </div>
        )}

        {success !== null && (
          <p className="board-success" role="status">
            {success}
          </p>
        )}

        {phase === "ready" && tasks.length === 0 && (
          <p className="empty-banner">
            Seu quadro está vazio. Escreva o título de uma tarefa acima e clique em Criar tarefa
            para começar.
          </p>
        )}

        {phase === "loading" ? (
          <LoadingBoard />
        ) : (
          <BoardColumns
            tasks={tasks}
            openMenuTaskId={openMenuTaskId}
            openMenuColumn={openMenuColumn}
            draggingTaskId={draggingTaskId}
            cardFocusRequest={cardFocusRequest}
            onOpenMenu={handleOpenMenu}
            onCloseMenu={handleCloseMenu}
            onMove={handleMove}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragOverColumn={handleColumnDragOver}
            onDropColumn={handleColumnDrop}
          />
        )}

        <p className="board-footer">
          Arraste um card pelo marcador à esquerda ou use Mover para. Cada criação e mudança é salva
          automaticamente neste navegador.
        </p>
      </main>
    </div>
  );
}

function LoadingBoard() {
  return (
    <div className="board-loading" role="status" aria-live="polite" aria-busy="true">
      <p className="loading-text">
        Ao abrir o app, os dados locais são lidos antes de mostrar o quadro.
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
  openMenuTaskId: string | null;
  openMenuColumn: Column | null;
  draggingTaskId: string | null;
  cardFocusRequest: CardFocusRequest | null;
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
  openMenuTaskId,
  openMenuColumn,
  draggingTaskId,
  cardFocusRequest,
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

        return (
          <section
            className={`board-column${isMenuSource ? " column-source" : ""}`}
            data-column={column}
            data-menu-open={isMenuSource ? "true" : undefined}
            key={column}
            aria-labelledby={headingId}
            onDragOver={onDragOverColumn}
            onDrop={(event) => onDropColumn(event, column)}
          >
            <header className="column-header">
              <h2 id={headingId}>{label}</h2>
              <span className="column-count">{columnTasks.length}</span>
            </header>
            {columnTasks.length === 0 ? (
              <p className="column-empty">{EMPTY_COLUMN_MESSAGES[column]}</p>
            ) : (
              <ul className="task-list" aria-label={`Tarefas em ${label}`}>
                {columnTasks.map((task) => (
                  <Card
                    key={task.id}
                    task={task}
                    menuOpen={openMenuTaskId === task.id}
                    dragging={draggingTaskId === task.id}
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
