import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { FormModal } from '../../../../components/FormModal';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import {
  ERROR_RESPONSE_TYPE_LABELS,
  errorResponseType,
  MAX_ERROR_RESPONSES,
} from '../error-response-form';
import { useDeleteErrorResponse, useSetPrivateOriginAccess } from '../networking-queries';
import type { DistributionSummary } from '../networking-types';
import { ErrorResponseModal } from './ErrorResponseModal';

type OpenDialog = { action: 'add' } | { action: 'edit' | 'delete'; errorCode: number } | null;

function PrivateOriginAccess({ distribution }: { distribution: DistributionSummary }) {
  const setAccess = useSetPrivateOriginAccess();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { name, origin } = distribution;

  function change(isEnabled: boolean): void {
    setAccess.mutate(
      { name, isEnabled, loaded: { originName: origin?.name ?? null } },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Turned ${isEnabled ? 'on' : 'off'} private origin access for ${name}.`,
          }),
        onError: (error) => reportError(error, 'Failed to change private origin access'),
      },
    );
  }

  return (
    <DoubleClickGuard>
      <Toggle
        checked={origin?.isPrivateAccessEnabled ?? false}
        disabled={setAccess.isPending}
        description={`The distribution can then serve the private objects of ${origin?.name ?? 'the bucket'}, so the bucket does not have to be public.`}
        onChange={({ detail }) => change(detail.checked)}
      >
        Enable private origin access
      </Toggle>
    </DoubleClickGuard>
  );
}

function DeleteErrorResponseModal({
  distributionName,
  errorCode,
  onDismiss,
}: {
  distributionName: string;
  errorCode: number;
  onDismiss: () => void;
}) {
  const deleteResponse = useDeleteErrorResponse();
  const { notify } = useNotifications();

  function confirm(): void {
    deleteResponse.mutate(
      { name: distributionName, errorCode },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Deleted the error response for ${errorCode}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Delete custom error response"
      saveLabel="Delete"
      saving={deleteResponse.isPending}
      error={dialogFailure(deleteResponse.error, 'Failed to delete the error response')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      Viewers of <strong>{distributionName}</strong> get the error of the origin again when it
      answers with <strong>{errorCode}</strong>.
    </FormModal>
  );
}

function ErrorResponses({ distribution }: { distribution: DistributionSummary }) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const closeDialog = () => setDialog(null);
  const { errorResponses } = distribution;
  const isBucket = distribution.origin?.resourceType === 'Bucket';
  const isFull = errorResponses.length >= MAX_ERROR_RESPONSES;
  const addButton = (
    <Button
      disabled={!isBucket || isFull}
      disabledReason={
        isBucket
          ? `A distribution has at most ${MAX_ERROR_RESPONSES} custom error responses.`
          : 'Custom error responses are for a bucket origin.'
      }
      onClick={() => setDialog({ action: 'add' })}
    >
      Add custom error response
    </Button>
  );

  return (
    <>
      <Table
        variant="embedded"
        trackBy="errorCode"
        items={errorResponses}
        ariaLabels={{ tableLabel: 'Custom error responses' }}
        header={
          <Header
            variant="h3"
            counter={`(${errorResponses.length})`}
            description="What viewers get when the origin answers with an error, such as 404 for a missing object."
            actions={addButton}
          >
            Custom error responses
          </Header>
        }
        columnDefinitions={[
          {
            id: 'errorCode',
            header: 'HTTP error code',
            isRowHeader: true,
            cell: ({ errorCode }) => errorCode,
          },
          {
            id: 'type',
            header: 'Error response type',
            cell: (response) => ERROR_RESPONSE_TYPE_LABELS[errorResponseType(response)],
          },
          {
            id: 'path',
            header: 'Response path',
            cell: ({ responsePagePath }) => responsePagePath ?? EMPTY_VALUE,
          },
          {
            id: 'responseCode',
            header: 'HTTP response code',
            cell: ({ responseCode }) => responseCode ?? EMPTY_VALUE,
          },
          {
            id: 'ttl',
            header: 'Minimum TTL (seconds)',
            cell: ({ minimumTtl }) => minimumTtl.toLocaleString('en-US'),
          },
          {
            id: 'actions',
            header: 'Actions',
            cell: ({ errorCode }) => (
              <SpaceBetween direction="horizontal" size="xxs">
                <Button
                  variant="icon"
                  iconName="edit"
                  ariaLabel={`Edit the error response for ${errorCode}`}
                  onClick={() => setDialog({ action: 'edit', errorCode })}
                />
                <Button
                  variant="icon"
                  iconName="remove"
                  ariaLabel={`Delete the error response for ${errorCode}`}
                  onClick={() => setDialog({ action: 'delete', errorCode })}
                />
              </SpaceBetween>
            ),
          },
        ]}
        empty={
          <EmptyState
            title="No custom error responses"
            description="Viewers get the errors of the origin as they are."
          />
        }
      />
      {(dialog?.action === 'add' || dialog?.action === 'edit') && (
        <ErrorResponseModal
          distribution={distribution}
          editedCode={dialog.action === 'edit' ? dialog.errorCode : undefined}
          onDismiss={closeDialog}
        />
      )}
      {dialog?.action === 'delete' && (
        <DeleteErrorResponseModal
          distributionName={distribution.name}
          errorCode={dialog.errorCode}
          onDismiss={closeDialog}
        />
      )}
    </>
  );
}

/**
 * "Hosting settings" (built without a capture), for a distribution that hosts a website from a
 * bucket. Error responses that are stored for another origin are shown too, to edit or delete.
 */
export function HostingSettings({ distribution }: { distribution: DistributionSummary }) {
  const isBucket = distribution.origin?.resourceType === 'Bucket';
  if (!isBucket && distribution.errorResponses.length === 0) return null;

  return (
    <Container header={<Header variant="h2">Hosting settings</Header>}>
      <SpaceBetween size="l">
        {isBucket && <PrivateOriginAccess distribution={distribution} />}
        <Box>
          <ErrorResponses distribution={distribution} />
        </Box>
      </SpaceBetween>
    </Container>
  );
}
