import { type KeyboardEvent, useEffect, useId, useRef } from "react";
import { COLUMNS, COLUMN_LABELS, type Column } from "./model";

interface MoveMenuProps {
  currentColumn: Column;
  open: boolean;
  disabled?: boolean;
  onOpen: () => void;
  onClose: () => void;
  onMove: (column: Column) => void;
}

export function MoveMenu({
  currentColumn,
  open,
  disabled = false,
  onOpen,
  onClose,
  onMove,
}: MoveMenuProps) {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const destinations = COLUMNS.filter((column) => column !== currentColumn);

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
      onClose();
    };

    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      onClose();
      triggerRef.current?.focus();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, onClose]);

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current
      .slice(0, destinations.length)
      .filter((item): item is HTMLButtonElement => item !== null);
    if (items.length === 0) {
      return;
    }

    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const previousIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
      items[previousIndex]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  return (
    <div className="move-menu">
      <button
        ref={triggerRef}
        type="button"
        className="move-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => (open ? onClose() : onOpen())}
      >
        Mover para
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          className="move-menu-list"
          role="menu"
          aria-label="Mover para"
          onKeyDown={handleMenuKeyDown}
        >
          {destinations.map((column, index) => (
            <button
              key={column}
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
              type="button"
              className="move-menu-item"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                onMove(column);
                onClose();
              }}
            >
              {COLUMN_LABELS[column]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
