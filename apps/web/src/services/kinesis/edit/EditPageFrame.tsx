import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent, ReactNode, Ref } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { kinesisPaths, type StreamTabId } from '../kinesis-paths';
import { isActive, useDataStream } from '../kinesis-queries';

interface EditPageFrameProps {
  streamName: string;
  title: string;
  info?: ReactNode;
  /** The tab that the page came from, where "Cancel" goes. */
  tab?: StreamTabId;
  isSaving: boolean;
  formRef?: Ref<HTMLFormElement>;
  onSubmit: () => void;
  children: ReactNode;
}

/** The frame of the pages that change one thing of a stream. */
export function EditPageFrame({
  streamName,
  title,
  info,
  tab = 'configuration',
  isSaving,
  formRef,
  onSubmit,
  children,
}: EditPageFrameProps) {
  const navigate = useNavigate();
  const { data: stream } = useDataStream(streamName);
  const isBusy = stream !== undefined && !isActive(stream);

  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form ref={formRef} onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={info}>
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={isSaving}
            isSubmitDisabled={isBusy}
            onCancel={() => navigate(kinesisPaths.stream(streamName, tab))}
          />
        }
      >
        <SpaceBetween size="l">
          {children}
          {isBusy && !isSaving && (
            <Alert type="info">
              Another change of this data stream is in progress. You can save as soon as the stream
              is active again.
            </Alert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
