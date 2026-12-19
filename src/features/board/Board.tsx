import { useEffect, useRef, useState } from "react";
import { boardError, COLUMNS, create, type Column, type Task } from "./model";
import { load, save } from "./storage";
import { TaskForm } from "./TaskForm";

const COLUMN_LABELS: Readonly<Record<Column, string>> = {
  backlog: "Backlog",
  today: "Hoje",
  doing: "Em andamento",
  done: "Concluído",
};

const EMPTY_COLUMN_MESSAGES: Readonly<Record<Column, string>> = {
  backlog: "Nenhuma tarefa em Backlog",
  today: "Nenhuma tarefa em Hoje",
  doing: "Nenhuma tarefa em andamento",
  done: "Nenhuma tarefa concluída",
};

const CREATED_FEEDBACK = "Tarefa criada em Backlog e salva neste navegador.";

type Phase = "loading" | "ready" | "read-error";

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

export function Board() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [tasks, setTasks] = useState<readonly Task[]>([]);
  const [title, setTitle] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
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
    } else {
      setPhase("read-error");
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

    const nextTasks = validation.value;
    setTasks(nextTasks);
    setTitle("");
    setFieldError(null);

    const saved = save(nextTasks);
    if (saved.ok) {
      pendingFeedback.current = null;
      setWriteError(null);
      setSuccess(CREATED_FEEDBACK);
    } else {
      pendingFeedback.current = CREATED_FEEDBACK;
      setSuccess(null);
      setWriteError(saved.message);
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

  return (
    <div className="app-shell">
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

        {phase === "loading" ? <LoadingBoard /> : <BoardColumns tasks={tasks} />}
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

function BoardColumns({ tasks }: { tasks: readonly Task[] }) {
  return (
    <div className="board-columns">
      {COLUMNS.map((column) => {
        const label = COLUMN_LABELS[column];
        const headingId = `column-${column}-heading`;
        const columnTasks = tasks.filter((task) => task.column === column);

        return (
          <section
            className="board-column"
            data-column={column}
            key={column}
            aria-labelledby={headingId}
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
                  <li className="task-card" key={task.id}>
                    <p className="task-title">{task.title}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
