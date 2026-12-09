import { Card } from '@aws-amplify/ui-react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';

export type DeploymentCardStatus = 'success' | 'error' | 'pending' | 'neutral';

/** Clicks on these inside the card do their own thing and do not open the card. */
const INTERACTIVE_SELECTOR = 'a, button, input, select, textarea, label, [role="button"]';

export interface DeploymentCardProps {
  /** Tints the blurred bubble in the top left corner: green for success, red for error. */
  status: DeploymentCardStatus;
  /** Makes the whole card open something (the app or the branch), with Enter and Space too. */
  onClick?: () => void;
  /** Names the card for screen readers when it is clickable, for example "View app". */
  ariaLabel?: string;
  children: ReactNode;
}

function isFromInteractiveChild(target: EventTarget, card: HTMLElement): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  const interactive = target.closest(INTERACTIVE_SELECTOR);
  return interactive !== null && interactive !== card && card.contains(interactive);
}

/** The console's app and branch card with the blurred status bubble (All apps, Overview). */
export function DeploymentCard({ status, onClick, ariaLabel, children }: DeploymentCardProps) {
  const classes = ['amplify-deployment-card', `amplify-deployment-card--${status}`];
  if (onClick) {
    classes.push('amplify-deployment-card--isClickable');
  }

  function handleClick(event: MouseEvent<HTMLDivElement>): void {
    if (!onClick || isFromInteractiveChild(event.target, event.currentTarget)) {
      return;
    }
    onClick();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!onClick || event.target !== event.currentTarget) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  }

  return (
    <Card
      className={classes.join(' ')}
      role={onClick ? 'group' : undefined}
      aria-label={onClick ? ariaLabel : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <div className="amplify-deployment-card__container" aria-hidden="true">
        <div className="amplify-deployment-card__bubble" />
      </div>
      <div className="amplify-deployment-card__content">{children}</div>
    </Card>
  );
}
