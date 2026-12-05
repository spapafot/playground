import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { ReactNode } from 'react';

const SUMMARY_COLUMNS = 3;

function formatObjectCount(count: number): string {
  return `${count} ${count === 1 ? 'object' : 'objects'}`;
}

interface ActionStatusViewProps {
  /** Where the objects were, usually a link to the bucket or folder. */
  source: ReactNode;
  succeededCount: number;
  failedCount: number;
  /** Why the action failed, when it did. */
  errorMessage?: string;
}

/** Result of a delete or empty action, laid out like the upload status page. */
export function ActionStatusView({
  source,
  succeededCount,
  failedCount,
  errorMessage,
}: ActionStatusViewProps) {
  const failedText = formatObjectCount(failedCount);
  return (
    <SpaceBetween size="l">
      <Alert type="info">
        After you navigate away from this page, the following information is no longer available.
      </Alert>
      {errorMessage && (
        <Alert type="error" header="Failed to delete objects">
          {errorMessage}
        </Alert>
      )}
      <Container header={<Header variant="h2">Summary</Header>}>
        <KeyValuePairs
          columns={SUMMARY_COLUMNS}
          items={[
            { label: 'Source', value: source },
            {
              label: 'Successfully deleted',
              value: (
                <StatusIndicator type="success">
                  {formatObjectCount(succeededCount)}
                </StatusIndicator>
              ),
            },
            {
              label: 'Failed to delete',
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
    </SpaceBetween>
  );
}
