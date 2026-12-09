import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';

/** Narrower columns hide their header text and sort button. */
const MIN_COLUMN_WIDTH_PX = 60;
/** Width change per arrow key press on a focused resizer. */
const RESIZE_KEY_STEPS_PX: Readonly<Record<string, number>> = { ArrowLeft: -10, ArrowRight: 10 };
/** Used when the column has no width yet and the browser reports none (as in tests). */
const FALLBACK_COLUMN_WIDTH_PX = 150;

export interface ColumnResizerProps {
  className: string;
  header: string;
  /** The column's width when it has been set; undefined while the column shares the width. */
  width: number | undefined;
  onResize: (width: number) => void;
}

function measuredWidth(resizer: HTMLElement, width: number | undefined): number {
  if (width !== undefined) {
    return width;
  }
  const cellWidth = resizer.closest('th')?.getBoundingClientRect().width ?? 0;
  return cellWidth > 0 ? cellWidth : FALLBACK_COLUMN_WIDTH_PX;
}

/**
 * The handle at the right edge of a header cell: drag it with the mouse, or focus it and use the
 * arrow keys. The console's tables expose it as a slider named "<header> Column resizer".
 */
export function ColumnResizer({ className, header, width, onResize }: ColumnResizerProps) {
  const stopDragging = useRef<(() => void) | undefined>(undefined);

  // A drag still running when the table unmounts must not leave listeners on the window.
  useEffect(() => () => stopDragging.current?.(), []);

  function handleMouseDown(event: MouseEvent<HTMLButtonElement>): void {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = measuredWidth(event.currentTarget, width);

    function handleMouseMove(moveEvent: globalThis.MouseEvent): void {
      onResize(Math.max(MIN_COLUMN_WIDTH_PX, Math.round(startWidth + moveEvent.clientX - startX)));
    }
    function handleMouseUp(): void {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      stopDragging.current = undefined;
    }
    stopDragging.current?.();
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    stopDragging.current = handleMouseUp;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    const step = RESIZE_KEY_STEPS_PX[event.key];
    if (step === undefined) {
      return;
    }
    event.preventDefault();
    onResize(Math.max(MIN_COLUMN_WIDTH_PX, measuredWidth(event.currentTarget, width) + step));
  }

  return (
    <button
      type="button"
      className={className}
      role="slider"
      aria-label={`${header} Column resizer`}
      aria-orientation="horizontal"
      aria-valuemin={MIN_COLUMN_WIDTH_PX}
      aria-valuenow={width}
      aria-valuetext={width === undefined ? 'Automatic width' : `${width} pixels`}
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
      onClick={(event) => event.stopPropagation()}
    />
  );
}

export interface SelectAllCheckboxProps {
  checked: boolean;
  indeterminate: boolean;
  onChange: () => void;
}

/** The header checkbox of a multi-select table; mixed while only some rows are selected. */
export function SelectAllCheckbox({ checked, indeterminate, onChange }: SelectAllCheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);
  return (
    <input
      ref={inputRef}
      type="checkbox"
      aria-label="Toggle select all"
      checked={checked}
      onChange={onChange}
    />
  );
}
