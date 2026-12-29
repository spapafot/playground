import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';

import type { ApiError } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { ExecutionStatusIndicator } from '../ExecutionStatusIndicator';
import { FormattedJson } from '../FormattedJson';
import { IamRoleValue } from '../IamRoleValue';
import { formatElapsed, formatExactTime, millisecondsBetween } from '../stepfunctions-format';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import type { ExecutionDetail, ExecutionStateMachine } from '../stepfunctions-types';

const COLUMNS = 2;

export interface ExecutionStateMachineQuery {
  data: ExecutionStateMachine | undefined;
  error: ApiError | null;
  refetch: () => Promise<unknown>;
}

interface ExecutionSummaryProps {
  stateMachineName: string;
  execution: ExecutionDetail;
  /** The state machine as the execution runs it. */
  stateMachine: ExecutionStateMachineQuery;
  /** Null while not all events are loaded. */
  transitionCount: number | null;
}

function Details({
  stateMachineName,
  execution,
  stateMachine,
  transitionCount,
}: ExecutionSummaryProps) {
  const { alias, version, redriveCount } = execution;
  const left: KeyValuePairsProps.Item[] = [
    { label: 'Execution status', value: <ExecutionStatusIndicator status={execution.status} /> },
    // Step Functions keeps no executions of an Express state machine
    { label: 'Execution type', value: 'Standard' },
    { label: 'Execution ARN', value: <CopyableValue label="ARN" value={execution.arn} /> },
    {
      label: 'IAM role ARN',
      value: stateMachine.data ? <IamRoleValue roleArn={stateMachine.data.roleArn} /> : EMPTY_VALUE,
    },
    {
      label: 'State transitions',
      info: <InfoLink topic="State transitions" />,
      value: transitionCount ?? EMPTY_VALUE,
    },
  ];
  const right: KeyValuePairsProps.Item[] = [
    { label: 'Start time', value: formatExactTime(execution.startedAt) },
    { label: 'End time', value: formatExactTime(execution.stoppedAt) },
    {
      label: 'Duration',
      value: formatElapsed(millisecondsBetween(execution.startedAt, execution.stoppedAt)),
    },
    {
      label: 'Alias',
      value:
        alias === null ? (
          EMPTY_VALUE
        ) : (
          <RouterLink href={stepFunctionsPaths.alias(stateMachineName, alias)}>{alias}</RouterLink>
        ),
    },
    {
      label: 'Version',
      value:
        version === null ? (
          EMPTY_VALUE
        ) : (
          <RouterLink href={stepFunctionsPaths.version(stateMachineName, version)}>
            {version}
          </RouterLink>
        ),
    },
    ...(redriveCount > 0
      ? [
          { label: 'Redrive count', value: redriveCount },
          { label: 'Last redrive', value: formatExactTime(execution.redrivenAt) },
        ]
      : []),
  ];
  return (
    <ColumnLayout columns={COLUMNS} borders="vertical">
      <KeyValuePairs items={left} />
      <KeyValuePairs items={right} />
    </ColumnLayout>
  );
}

function DataText({ label, text }: { label: string; text: string | null }) {
  return (
    <SpaceBetween size="xs">
      <Box variant="h3">{label}</Box>
      {text === null ? <Box>{EMPTY_VALUE}</Box> : <FormattedJson label={label} text={text} />}
    </SpaceBetween>
  );
}

function Definition({ stateMachine }: Pick<ExecutionSummaryProps, 'stateMachine'>) {
  const { data, error, refetch } = stateMachine;
  if (data) return <FormattedJson label="Definition" text={data.definition} />;
  return error ? (
    <ResourceErrorAlert error={error} resourceLabel="definition" onRetry={() => void refetch()} />
  ) : (
    <LoadingState text="Loading definition" />
  );
}

/** The container at the top of the page of an execution. */
export function ExecutionSummary(props: ExecutionSummaryProps) {
  const { execution, stateMachine } = props;
  return (
    <Tabs
      ariaLabel="Execution"
      variant="container"
      tabs={[
        { id: 'details', label: 'Details', content: <Details {...props} /> },
        {
          id: 'data',
          label: 'Execution input and output',
          content: (
            <ColumnLayout columns={COLUMNS}>
              <DataText label="State input" text={execution.input} />
              <DataText label="State output" text={execution.output} />
            </ColumnLayout>
          ),
        },
        {
          id: 'definition',
          label: 'Definition',
          content: <Definition stateMachine={stateMachine} />,
        },
      ]}
    />
  );
}
