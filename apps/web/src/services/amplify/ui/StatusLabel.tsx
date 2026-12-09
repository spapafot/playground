import type { ReactNode } from 'react';

import { Icon, type IconName } from './Icon';

export type StatusLabelStatus = 'success' | 'error' | 'pending' | 'info' | 'neutral';

const STATUS_ICONS: Readonly<Record<StatusLabelStatus, IconName>> = {
  success: 'circle-check',
  error: 'circle-x',
  pending: 'loader-circle',
  info: 'info',
  neutral: 'circle-dashed',
};

export interface StatusLabelProps {
  status: StatusLabelStatus;
  /** The status text, for example "Deployed". */
  children: ReactNode;
}

/** The console's bold coloured status with its icon after the text ("Deployed" with a check). */
export function StatusLabel({ status, children }: StatusLabelProps) {
  return (
    <span className={`amplify-status amplify-status--${status}`} data-status={status}>
      {children}
      <Icon name={STATUS_ICONS[status]} size={16} spin={status === 'pending'} />
    </span>
  );
}
