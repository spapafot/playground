import { useState } from 'react';

interface SectionState {
  startsOpen: boolean;
  /** A message in the section opens it, and it stays open when the value is right again. */
  hasError: boolean;
  /** Opens the section at the moment that this becomes true. The user can close it again. */
  opensWhen?: boolean;
}

/** Whether a section of a form is open, and the function for its toggle. */
export function useSectionState({
  startsOpen,
  hasError,
  opensWhen = false,
}: SectionState): [isOpen: boolean, setIsOpen: (isOpen: boolean) => void] {
  const [isOpen, setIsOpen] = useState(startsOpen || hasError || opensWhen);
  const [wasTrue, setWasTrue] = useState(opensWhen);
  if (opensWhen !== wasTrue) {
    setWasTrue(opensWhen);
    if (opensWhen) setIsOpen(true);
  }
  // Also after the user closed it: a message must not be hidden
  if (hasError && !isOpen) setIsOpen(true);
  return [isOpen, setIsOpen];
}
