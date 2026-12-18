import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { formatObjectCount } from '../s3-format';
import type { ActionFailure } from '../s3-types';

const SUMMARY_COLUMNS = 3;

/** How one action is named in its results, for example "Successfully deleted". */
export interface ActionStatusLabels {
  succeeded: string;
  failed: string;
  /** Heading of the alert when the whole action failed. */
  error: string;
}

export const DELETE_STATUS_LABELS: ActionStatusLabels = {
  succeeded: 'Successfully deleted',
  failed: 'Failed to delete',
  error: 'Failed to delete objects',
};

interface ActionStatusViewProps {
  labels: ActionStatusLabels;
  /** Where the objects were, usually a link to the bucket or folder. */
  source: ReactNode;
  destination?: ReactNode;
  succeededCount: number;
  failedCount: number;
  /** The objects that failed one by one. */
  failures?: ActionFailure[];
  /** Why the whole action failed, when it did. */
  errorMessage?: string;
}

/** Result of an action on objects, laid out like the upload status page. */
export function ActionStatusView({
  labels,
  source,
  destination,
  succeededCount,
  failedCount,
  failures = [],
  errorMessage,
}: ActionStatusViewProps) {
  const failedText = formatObjectCount(failedCount);
  return (
    <SpaceBetween size="l">
      <Alert type="info">
        After you navigate away from this page, the following information is no longer available.
      </Alert>
      {errorMessage && (
        <Alert type="error" header={labels.error}>
          {errorMessage}
        </Alert>
      )}
      <Container header={<Header variant="h2">Summary</Header>}>
        <KeyValuePairs
          columns={SUMMARY_COLUMNS}
          items={[
            { label: 'Source', value: source },
            ...(destination ? [{ label: 'Destination', value: destination }] : []),
            {
              label: labels.succeeded,
              value: (
                <StatusIndicator type="success">
                  {formatObjectCount(succeededCount)}
                </StatusIndicator>
              ),
            },
            {
              label: labels.failed,
              value:
                failedCount > 0 ? (
                  <StatusIndicator type="error">{failedText}</StatusIndicator>
                ) : (
                  failedText
                ),
            },
          ]}
        />
      </Container>
      {failures.length > 0 && (
        <Table
          variant="container"
          items={failures}
          wrapLines
          ariaLabels={{ tableLabel: labels.failed }}
          columnDefinitions={[
            { id: 'name', header: 'Name', cell: (failure) => failure.key, isRowHeader: true },
            { id: 'error', header: 'Error', cell: (failure) => failure.message },
          ]}
          header={
            <Header variant="h2" counter={`(${failures.length})`}>
              {labels.failed}
            </Header>
          }
        />
      )}
    </SpaceBetween>
  );
}
