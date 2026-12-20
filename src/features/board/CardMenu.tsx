import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

export interface CardMenuItem {
  readonly key: string;
  readonly label: string;
  readonly action: () => void;
  readonly danger?: boolean;
}

interface CardMenuProps {
  readonly taskTitle: string;
  readonly items: readonly CardMenuItem[];
  readonly disabled?: boolean;
}

export function CardMenu({ taskTitle, items, disabled = false }: CardMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    itemRefs.current[0]?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const focusable = itemRefs.current
      .slice(0, items.length)
      .filter((item): item is HTMLButtonElement => item !== null && !item.disabled);
    if (focusable.length === 0) {
      return;
    }
    const currentIndex = focusable.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusable[(currentIndex + 1) % focusable.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusable[currentIndex <= 0 ? focusable.length - 1 : currentIndex - 1]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      focusable[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      focusable[focusable.length - 1]?.focus();
    }
  };

  return (
    <div className="card-menu">
      <button
        ref={triggerRef}
        type="button"
        className="card-more"
        aria-label="Mais ações"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          className="card-menu-list"
          role="menu"
          aria-label={`Ações de “${taskTitle}”`}
          onKeyDown={handleKeyDown}
        >
          {items.map((item, index) => (
            <button
              key={item.key}
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
              type="button"
              className={`card-menu-item${item.danger ? " card-menu-item-danger" : ""}`}
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                triggerRef.current?.focus();
                setOpen(false);
                item.action();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
