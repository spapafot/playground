import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent, ReactNode } from 'react';

import { TRIGGER_FORM_ID } from './source-form';

interface SourceFormFrameProps {
  onSubmit: () => void;
  /** The last line of the form, for example about the permission Lambda adds. */
  note: string;
  children: ReactNode;
}

export function SourceFormFrame({ onSubmit, note, children }: SourceFormFrameProps) {
  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form id={TRIGGER_FORM_ID} noValidate onSubmit={submit}>
      <SpaceBetween size="l">
        {children}
        <Box variant="p">{note}</Box>
      </SpaceBetween>
    </form>
  );
}

/** The note the console ends most push sources with. */
export function permissionNote(serviceName: string): string {
  return `Lambda will add the necessary permissions for ${serviceName} to invoke your Lambda function from this trigger.`;
}
