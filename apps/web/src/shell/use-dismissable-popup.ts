import { useEffect, useRef, type RefObject } from 'react';

/** Focuses the button that opens the popup of a top bar menu. */
export function focusPopupTrigger(container: HTMLElement | null): void {
  container?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
}

/**
 * Closes a top bar popup on Escape or on a click outside the returned container, which must
 * wrap both the trigger button and the popup. Escape inside the popup gives the focus back to the
 * trigger, because the focused element goes away with the popup.
 */
export function useDismissablePopup<ContainerElement extends HTMLElement>(
  isOpen: boolean,
  close: () => void,
): RefObject<ContainerElement | null> {
  const containerRef = useRef<ContainerElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    function closeOnOutsideClick(event: MouseEvent): void {
      if (!containerRef.current?.contains(event.target as Node)) {
        close();
      }
    }
    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return;
      if (containerRef.current?.contains(document.activeElement)) {
        focusPopupTrigger(containerRef.current);
      }
      close();
    }
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen, close]);

  return containerRef;
}
