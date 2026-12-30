import { type RefObject, useEffect, useRef } from 'react';

/**
 * Runs `focus` when a panel has gone and took the focus with it. The shell removes the panel after
 * the effects of the page, and a focus that is somewhere by then stays there.
 */
function focusOnceLost(focus: () => void): () => void {
  const frame = requestAnimationFrame(() => {
    if (document.activeElement === document.body) focus();
  });
  return () => cancelAnimationFrame(frame);
}

/** For a page with a panel: gives the focus back to the button or link that opened the panel. */
export function useReturnedFocus(isOpen: boolean): void {
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    if (isOpen) {
      opener.current = document.activeElement;
      return undefined;
    }
    const { current } = opener;
    opener.current = null;
    return current instanceof HTMLElement ? focusOnceLost(() => current.focus()) : undefined;
  }, [isOpen]);
}

/**
 * For the list beside a panel: moves the focus to the row whose panel was closed, also when the
 * panel was opened by its address. `selectedIndex` is the place of the row, -1 without a panel.
 */
export function useFocusOfClosedRow(
  list: RefObject<HTMLElement | null>,
  selectedIndex: number,
): void {
  const lastIndex = useRef(-1);
  useEffect(() => {
    const index = lastIndex.current;
    lastIndex.current = selectedIndex;
    if (selectedIndex !== -1 || index === -1) return undefined;
    return focusOnceLost(() => {
      const rows = list.current?.querySelectorAll<HTMLElement>('tbody input[type="radio"]');
      rows?.[index]?.focus();
    });
  }, [list, selectedIndex]);
}
