import '../s3-pages.css';

import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications } from '../../../shell/notifications';
import { ActionStatusView, type ActionStatusLabels } from '../components/ActionStatusView';
import { buildS3Uri } from '../s3-format';
import { s3Paths } from '../s3-paths';
import type { ActionResult } from './object-actions-api';
import type { ObjectSelection } from './ObjectActionPage';
import { SpecifiedObjectsTable } from './SpecifiedObjectsTable';

export interface ObjectActionLabels extends ActionStatusLabels {
  title: string;
  submit: string;
  /** The notification once every object succeeded. */
  success: string;
}

interface ObjectActionFormProps {
  selection: ObjectSelection;
  labels: ObjectActionLabels;
  /** What to know before running the action, one bullet each. */
  notes: ReactNode[];
  notesType?: 'info' | 'warning';
  /** Where the objects go, as an S3 URI, once the action ran. */
  destination?: string;
  isSubmitDisabled?: boolean;
  /**
   * Called on submit; returns null when a field has an error to show first, and 'unchanged' when
   * there is nothing to save.
   */
  prepare: () => (() => Promise<ActionResult>) | 'unchanged' | null;
  /** The settings of the action, above the objects. */
  children?: ReactNode;
  /** The typed confirmation, below the objects. */
  confirmation?: ReactNode;
}

/** The console's page for an action on objects: settings, the objects, then the results. */
export function ObjectActionForm({
  selection: { bucketName, prefix, rows, returnPath },
  labels,
  notes,
  notesType = 'info',
  destination,
  isSubmitDisabled = false,
  prepare,
  children,
  confirmation,
}: ObjectActionFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const action = useMutation<ActionResult, ApiError, () => Promise<ActionResult>>({
    mutationFn: (run) => run(),
    onSuccess: ({ failed }) => {
      if (failed.length === 0) notify({ type: 'success', content: labels.success });
    },
    // A failed action may have changed some objects, also in the destination bucket
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.buckets }),
  });

  function submit(event: FormEvent): void {
    event.preventDefault();
    const run = isSubmitDisabled ? null : prepare();
    if (run === 'unchanged') {
      navigate(returnPath);
    } else if (run) {
      action.mutate(run);
    }
  }

  if (action.isSuccess || action.isError) {
    const failures = action.data?.failed ?? [];
    return (
      <ContentLayout
        header={
          <Header
            variant="h1"
            actions={
              <Button variant="primary" onClick={() => navigate(returnPath)}>
                Close
              </Button>
            }
          >
            {labels.title}: status
          </Header>
        }
      >
        <ActionStatusView
          labels={labels}
          source={
            <RouterLink href={s3Paths.folder(bucketName, prefix)}>
              {buildS3Uri(bucketName, prefix)}
            </RouterLink>
          }
          destination={destination}
          succeededCount={action.data?.succeededCount ?? 0}
          failedCount={action.isError ? rows.length : failures.length}
          failures={failures}
          errorMessage={action.error?.message}
        />
      </ContentLayout>
    );
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={labels.title} />}>
          {labels.title}
        </Header>
      }
    >
      <form onSubmit={submit} noValidate>
        <Form
          actions={
            <FormActions
              submitLabel={labels.submit}
              isSubmitting={action.isPending}
              isSubmitDisabled={isSubmitDisabled}
              onCancel={() => navigate(returnPath)}
            />
          }
        >
          <SpaceBetween size="l">
            <Alert type={notesType}>
              <ul className="s3-alert-list">
                {notes.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ul>
            </Alert>
            {children}
            <SpecifiedObjectsTable bucketName={bucketName} rows={rows} />
            {confirmation}
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
