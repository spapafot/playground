import { useEffect, useRef, type RefObject } from 'react';

/**
 * Closes a top bar popup on Escape or on a click outside the returned container, which must
 * wrap both the trigger button and the popup.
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
      if (event.key === 'Escape') {
        close();
      }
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
