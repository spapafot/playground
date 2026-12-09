import { Button, Heading } from '@aws-amplify/ui-react';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

import { Icon } from './Icon';

const DEFAULT_WIDTH_PX = 320;

export interface SidePanelProps {
  open: boolean;
  onClose: () => void;
  /** Shown as the panel's heading and used as its region name, for example "Examples". */
  heading: string;
  /** The close button's label. The console's redirects editor says "Close editor". */
  closeLabel?: string;
  width?: number;
  children: ReactNode;
}

/**
 * The panel that slides over the right of the content column, as the examples next to the
 * redirects JSON editor. It covers the content column of AmplifyLayout from the top. Like the
 * console's, it is a region named by its heading; focus moves into it when it opens, Escape
 * closes it, and focus then returns to the element that opened it.
 */
export function SidePanel(props: SidePanelProps) {
  if (!props.open) {
    return null;
  }
  return <OpenSidePanel {...props} />;
}

function OpenSidePanel({
  onClose,
  heading,
  closeLabel = 'Close',
  width = DEFAULT_WIDTH_PX,
  children,
}: SidePanelProps) {
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  }

  return (
    <div className="amplify-side-panel__wrapper">
      <section
        ref={panelRef}
        className="amplify-side-panel__panelContent"
        role="region"
        aria-label={heading}
        tabIndex={-1}
        style={{ width }}
        onKeyDown={handleKeyDown}
      >
        <div className="amplify-side-panel__heading">
          <Heading level={2} fontSize="large">
            {heading}
          </Heading>
          <Button aria-label={closeLabel} variation="link" size="small" onClick={onClose}>
            <Icon name="x" size={20} />
          </Button>
        </div>
        <div className="amplify-side-panel__formWrapper">{children}</div>
      </section>
    </div>
  );
}
