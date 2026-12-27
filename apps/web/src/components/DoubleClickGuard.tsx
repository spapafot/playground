import type { CSSProperties, MouseEvent, ReactNode } from 'react';

interface DoubleClickGuardProps {
  children: ReactNode;
  /** Around a wizard, whose button saves on the last step only: true on that step. */
  active?: boolean;
}

/**
 * Where the row stretches the guard, as in Amplify's dialogs, the button gets the height of its
 * neighbours. A grid would stretch the button to the width of the guard as well. A wizard needs the
 * full width of the page, which a flex item doesn't take.
 */
const BUTTON_GUARD_STYLE: CSSProperties = { display: 'flex' };

/**
 * Around the button that saves: drops the second click of a double click. The local API can refuse
 * a save so fast that this click would already save again, over a change made elsewhere, before
 * anyone has read the warning.
 */
export function DoubleClickGuard({ children, active }: DoubleClickGuardProps) {
  const isAroundWizard = active !== undefined;

  function dropRepeatedClick(event: MouseEvent): void {
    // The browser counts the clicks that follow each other at the same place
    if (active === false || event.detail <= 1) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div style={isAroundWizard ? undefined : BUTTON_GUARD_STYLE} onClickCapture={dropRepeatedClick}>
      {children}
    </div>
  );
}
