import Icon from '@cloudscape-design/components/icon';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { DialogError } from '../../../components/DialogError';
import { RouterLink } from '../../../components/RouterLink';
import type { FailureMessage } from '../../../shell/notifications';
import { usePanelNavigation } from './panel-navigation';
import './panel-body.css';

interface PanelBodyProps {
  /** The panel that the link at the top leads back to. */
  back?: { text: string; panel?: string; item?: string };
  children: ReactNode;
  /** Why the last save failed. */
  error?: FailureMessage;
  /** The buttons at the end. */
  footer?: ReactNode;
}

/** The frame of every panel: the way back, the content, and the buttons at the end. */
export function PanelBody({ back, children, error, footer }: PanelBodyProps) {
  const { hrefOf } = usePanelNavigation();
  return (
    <SpaceBetween size="l">
      {back && (
        <SpaceBetween direction="horizontal" size="xxs">
          <Icon name="angle-left" />
          <RouterLink href={hrefOf(back.panel, back.item)}>{back.text}</RouterLink>
        </SpaceBetween>
      )}
      {children}
      {error && <DialogError error={error} />}
      {footer && <div className="waf-panel-footer">{footer}</div>}
    </SpaceBetween>
  );
}
