import { useState } from 'react';

/** Whether a part of the form is open. An error opens it, and it stays open while it is fixed. */
export function useOpenOnError(hasErrors: boolean, initiallyOpen = false) {
  const [isOpen, setIsOpen] = useState(initiallyOpen);
  if (hasErrors && !isOpen) setIsOpen(true);
  return [isOpen, setIsOpen] as const;
}
