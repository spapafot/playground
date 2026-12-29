import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { ExecutionStatusIndicator } from '../ExecutionStatusIndicator';
import { FormattedJson } from '../FormattedJson';
import { formatElapsed, formatExactTime, millisecondsBetween } from '../stepfunctions-format';
import type { SyncExecution } from '../stepfunctions-types';

const COLUMNS = 2;

interface SyncExecutionResultProps {
  stateMachineName: string;
  execution: SyncExecution;
  /** Where the state machine writes its logs, or null when it writes none. */
  logGroupName: string | null;
  onStartAgain: () => void;
  onDismiss: () => void;
}

function valueWithUnit(value: number | null, unit: string): string {
  return value === null ? EMPTY_VALUE : `${value} ${unit}`;
}

/** What StartSyncExecution answered. It is not stored, so it is gone once the dialog closes. */
export function SyncExecutionResult({
  stateMachineName,
  execution,
  logGroupName,
  onStartAgain,
  onDismiss,
}: SyncExecutionResultProps) {
  return (
    <Modal
      visible
      size="large"
      header={`Execution result: ${stateMachineName}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onStartAgain}>New execution</Button>
            <Button variant="primary" onClick={onDismiss}>
              Close
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={COLUMNS}
          items={[
            {
              label: 'Execution status',
              value: <ExecutionStatusIndicator status={execution.status} />,
            },
            { label: 'Start time', value: formatExactTime(execution.startedAt) },
            {
              label: 'Name',
              value: <CopyableValue label="Name" value={execution.name} />,
            },
            {
              label: 'Duration',
              value: formatElapsed(millisecondsBetween(execution.startedAt, execution.stoppedAt)),
            },
            { label: 'Billed duration', value: valueWithUnit(execution.billedDurationMs, 'ms') },
            { label: 'Billed memory', value: valueWithUnit(execution.billedMemoryMb, 'MB') },
            ...(execution.error === null ? [] : [{ label: 'Error', value: execution.error }]),
            ...(execution.cause === null ? [] : [{ label: 'Cause', value: execution.cause }]),
          ]}
        />
        {execution.output !== null && <FormattedJson label="Output" text={execution.output} />}
        {logGroupName === null ? (
          <Box color="text-body-secondary">
            This result is not stored. Turn on logging to find the events of each execution in
            CloudWatch Logs.
          </Box>
        ) : (
          <Box>
            The events that match the log level are in the log group{' '}
            <RouterLink href={cloudwatchPaths.logGroup(logGroupName)}>{logGroupName}</RouterLink>.
          </Box>
        )}
      </SpaceBetween>
    </Modal>
  );
}
