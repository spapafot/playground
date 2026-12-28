import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Drawer, { type DrawerProps } from '@cloudscape-design/components/drawer';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { TOP_NAV_ELEMENT_ID } from '../../../shell/TopNav';
import './form-panel.css';

/** Over the messages of the page, and under the top bar with its menus. */
const PANEL_Z_INDEX = 1001;

interface FormPanelProps {
  header: string;
  onSave: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/**
 * The panel over the right side of a form that adds one part of it, such as "Add filesystem". The
 * page behind it stays in use, as in the console. Its fields are not part of the form of the page.
 */
export function FormPanel({ header, onSave, onDismiss, children }: FormPanelProps) {
  const drawerRef = useRef<DrawerProps.Ref>(null);
  const [topOffset] = useState(
    () => document.getElementById(TOP_NAV_ELEMENT_ID)?.offsetHeight ?? 0,
  );

  useEffect(() => {
    const opener = document.activeElement;
    drawerRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <Drawer
      ref={drawerRef}
      header={<h2 className="form-panel__header">{header}</h2>}
      position="fixed"
      placement="end"
      offset={{ top: topOffset }}
      zIndex={PANEL_Z_INDEX}
      closeAction={{ ariaLabel: `Close ${header}` }}
      onClose={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button formAction="none" variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button formAction="none" variant="primary" onClick={onSave}>
                Save
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <div className="form-panel__content">{children}</div>
    </Drawer>
  );
}
