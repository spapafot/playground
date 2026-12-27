import type { MouseEvent, ReactNode } from 'react';

interface DoubleClickGuardProps {
  children: ReactNode;
  /** Around a wizard, whose button saves on the last step only: true on that step. */
  active?: boolean;
}

/**
 * Around the button that saves: drops the second click of a double click. The local API can refuse
 * a save so fast that this click would already save again, over a change made elsewhere, before
 * anyone has read the warning.
 */
export function DoubleClickGuard({ children, active = true }: DoubleClickGuardProps) {
  function dropRepeatedClick(event: MouseEvent): void {
    // The browser counts the clicks that follow each other at the same place
    if (!active || event.detail <= 1) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return <div onClickCapture={dropRepeatedClick}>{children}</div>;
}
