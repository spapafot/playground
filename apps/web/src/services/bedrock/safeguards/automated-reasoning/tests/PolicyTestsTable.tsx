import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { testResultLabel } from '../../safeguards-format';
import { safeguardsPaths } from '../../safeguards-paths';
import { executionResult } from './policy-test-format';
import type { PolicyTests, PolicyTestWithResult } from './policy-tests-types';

export type PolicyTestAction = 'validate' | 'edit' | 'delete';

const NO_BUILD_REASON = "Tests run on a completed build. Start a build on the policy's page.";

function ExecutionResult({ test }: { test: PolicyTestWithResult }) {
  const status = executionResult(test.result);
  if (!status) return EMPTY_VALUE;
  return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
}

function columnsOf(
  canRun: boolean,
  onAction: (action: PolicyTestAction, test: PolicyTestWithResult) => void,
): TableProps.ColumnDefinition<PolicyTestWithResult>[] {
  return [
    { id: 'id', header: 'Test ID', cell: (test) => test.id, isRowHeader: true },
    { id: 'input', header: 'Input', cell: (test) => test.input ?? EMPTY_VALUE },
    { id: 'output', header: 'Output', cell: (test) => test.output || EMPTY_VALUE },
    {
      id: 'expectedResult',
      header: 'Expected result',
      cell: (test) => testResultLabel(test.expectedResult),
    },
    {
      id: 'actualResult',
      header: 'Actual result',
      cell: (test) => testResultLabel(test.result?.actualResult ?? ''),
    },
    {
      id: 'executionResult',
      header: 'Execution result',
      cell: (test) => <ExecutionResult test={test} />,
    },
    {
      id: 'updatedAt',
      header: 'Last updated',
      cell: (test) => formatDateTime(test.updatedAt),
    },
    {
      id: 'actions',
      header: 'Action',
      cell: (test) => (
        <ButtonDropdown
          variant="inline-icon"
          expandToViewport
          ariaLabel={`Actions for ${test.id}`}
          items={[
            {
              id: 'validate',
              text: 'Validate',
              disabled: !canRun,
              disabledReason: NO_BUILD_REASON,
            },
            { id: 'edit', text: 'Edit' },
            { id: 'delete', text: 'Delete' },
          ]}
          onItemClick={({ detail }) => onAction(detail.id as PolicyTestAction, test)}
        />
      ),
    },
  ];
}

interface PolicyTestsTableProps {
  policyId: string;
  data: PolicyTests | undefined;
  isLoading: boolean;
  isStartingRun: boolean;
  /** "Generate", which has its own state. */
  generateButton: ReactNode;
  onAdd: () => void;
  onRunAll: () => void;
  onAction: (action: PolicyTestAction, test: PolicyTestWithResult) => void;
}

/** The policy's tests with the results of their last run; built without a capture. */
export function PolicyTestsTable({
  policyId,
  data,
  isLoading,
  isStartingRun,
  generateButton,
  onAdd,
  onRunAll,
  onAction,
}: PolicyTestsTableProps) {
  const tests = data?.tests ?? [];
  const buildWorkflowId = data?.buildWorkflowId;
  return (
    <Table
      items={tests}
      columnDefinitions={columnsOf(Boolean(buildWorkflowId), onAction)}
      trackBy="id"
      wrapLines
      loading={isLoading}
      loadingText="Loading tests"
      ariaLabels={{ tableLabel: 'Tests' }}
      header={
        <Header
          counter={`(${tests.length})`}
          description={
            buildWorkflowId ? (
              <>
                Tests run on the latest completed build,{' '}
                <RouterLink href={safeguardsPaths.policyBuild(policyId, buildWorkflowId)}>
                  {buildWorkflowId}
                </RouterLink>
                .
              </>
            ) : (
              NO_BUILD_REASON
            )
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!buildWorkflowId || tests.length === 0}
                disabledReason={buildWorkflowId ? 'The policy has no tests.' : NO_BUILD_REASON}
                loading={isStartingRun}
                onClick={onRunAll}
              >
                Validate all tests
              </Button>
              {generateButton}
              <Button variant="primary" onClick={onAdd}>
                Add
              </Button>
            </SpaceBetween>
          }
        >
          Tests
        </Header>
      }
      empty={
        <Box textAlign="center" color="inherit">
          <b>No tests</b>
          <Box variant="p" color="inherit">
            Add a question and an answer, or generate scenarios from the rules.
          </Box>
        </Box>
      }
    />
  );
}
