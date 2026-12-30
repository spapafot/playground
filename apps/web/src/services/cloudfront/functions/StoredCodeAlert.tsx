import Alert from '@cloudscape-design/components/alert';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import type { ReactNode } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';

interface StoredCodeAlertProps {
  storedCode: string;
  action?: ReactNode;
  /** What it means for the tab. */
  children: ReactNode;
}

/** For a development stage whose code was changed elsewhere since the user saw it. */
export function StoredCodeAlert({ storedCode, action, children }: StoredCodeAlertProps) {
  return (
    <Alert type="warning" header="The stored code was changed elsewhere" action={action}>
      {children}
      <ExpandableSection headerText="Stored code" defaultExpanded>
        <JsonBlock text={storedCode} label="Stored code" />
      </ExpandableSection>
    </Alert>
  );
}
