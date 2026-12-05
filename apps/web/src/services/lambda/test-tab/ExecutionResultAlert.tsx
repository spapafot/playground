import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import {
  formatJsonText,
  formatMegabytes,
  formatMilliseconds,
  formatRelativeTime,
} from '../lambda-format';
import { externalPaths } from '../lambda-paths';
import type { FunctionDetail, InvocationResult } from '../lambda-types';
import '../code/code.css';

const ASYNC_STATUS_CODE = 202;

interface ExecutionResultAlertProps {
  result: InvocationResult;
  functionDetail: FunctionDetail;
  /** ISO time of the invocation. */
  executedAt: string;
  onDismiss: () => void;
}

/** The alert above the Test tab's container after a test invoke, with its "Details". */
export function ExecutionResultAlert({
  result,
  functionDetail,
  executedAt,
  onDismiss,
}: ExecutionResultAlertProps) {
  const logsLink = (
    <RouterLink href={externalPaths.logGroup(functionDetail.logGroup)}>logs</RouterLink>
  );

  if (result.statusCode === ASYNC_STATUS_CODE) {
    return (
      <Alert type="success" dismissible onDismiss={onDismiss} header="Executing function: queued">
        Lambda accepted the event for asynchronous invocation (status code 202). Its output goes to
        the function&apos;s {logsLink}.
      </Alert>
    );
  }

  const failed = result.functionError !== null;
  const report = result.report;
  const summaryItems = [
    { label: 'Code SHA-256', value: functionDetail.codeSha256 || EMPTY_VALUE },
    { label: 'Execution time', value: formatRelativeTime(executedAt) },
    { label: 'Function version', value: result.executedVersion ?? EMPTY_VALUE },
    { label: 'Request ID', value: result.requestId ?? EMPTY_VALUE },
    { label: 'Duration', value: formatMilliseconds(report?.durationMs) },
    { label: 'Billed duration', value: formatMilliseconds(report?.billedDurationMs) },
    { label: 'Resources configured', value: formatMegabytes(report?.memorySizeMb) },
    // The emulator leaves these out of its REPORT line
    ...(report?.maxMemoryUsedMb != null
      ? [{ label: 'Max memory used', value: formatMegabytes(report.maxMemoryUsedMb) }]
      : []),
    ...(report?.initDurationMs != null
      ? [{ label: 'Init duration', value: formatMilliseconds(report.initDurationMs) }]
      : []),
  ];

  return (
    <Alert
      type={failed ? 'error' : 'success'}
      dismissible
      onDismiss={onDismiss}
      header={
        <span>
          Executing function: {failed ? 'failed' : 'succeeded'} ({logsLink})
        </span>
      }
    >
      <ExpandableSection headerText="Details">
        <SpaceBetween size="m">
          <div>
            <Box variant="h3">Response</Box>
            <pre className="lambda-output" aria-label="Response">
              {result.payload ? formatJsonText(result.payload) : 'null'}
            </pre>
          </div>
          <div>
            <Box variant="h3">Summary</Box>
            <KeyValuePairs columns={2} items={summaryItems} />
          </div>
          {result.logTail !== null && (
            <div>
              <Box variant="h3">Log output</Box>
              <Box variant="p">
                The area below shows the last 4 KB of the execution log.{' '}
                <RouterLink href={externalPaths.logGroup(functionDetail.logGroup)}>
                  Click here
                </RouterLink>{' '}
                to view the corresponding CloudWatch log group.
              </Box>
              <pre className="lambda-output" aria-label="Log output">
                {result.logTail}
              </pre>
            </div>
          )}
        </SpaceBetween>
      </ExpandableSection>
    </Alert>
  );
}
