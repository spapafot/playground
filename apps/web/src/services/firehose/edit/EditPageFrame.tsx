import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent, ReactNode, Ref } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { firehosePaths } from '../firehose-paths';
import { isActive, useFirehoseStream } from '../firehose-queries';

interface EditPageFrameProps {
  streamName: string;
  title: string;
  isSaving: boolean;
  formRef?: Ref<HTMLFormElement>;
  onSubmit: () => void;
  children: ReactNode;
}

/** The frame of the pages that change one section of a stream. */
export function EditPageFrame({
  streamName,
  title,
  isSaving,
  formRef,
  onSubmit,
  children,
}: EditPageFrameProps) {
  const navigate = useNavigate();
  const { data: stream } = useFirehoseStream(streamName);
  const isBusy = stream !== undefined && !isActive(stream);

  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form ref={formRef} onSubmit={submit}>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={isSaving}
            isSubmitDisabled={isBusy}
            onCancel={() => navigate(firehosePaths.stream(streamName, 'configuration'))}
          />
        }
      >
        <SpaceBetween size="l">
          {children}
          {isBusy && !isSaving && (
            <Alert type="info">You can save as soon as the Firehose stream is active.</Alert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
