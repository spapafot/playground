import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { DoubleClickGuard } from '../../../../../components/DoubleClickGuard';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { ClampedText } from '../../../components/ClampedText';
import { testResultLabel } from '../../safeguards-format';
import { safeguardsPaths } from '../../safeguards-paths';
import { type PolicyBuilds, testRunBuildOf } from '../policy-builds';
import { executionResult } from './policy-test-format';
import type { PolicyTests, PolicyTestWithResult } from './policy-tests-types';

export type PolicyTestAction = 'validate' | 'edit' | 'delete';

function ExecutionResult({ test }: { test: PolicyTestWithResult }) {
  const status = executionResult(test.result);
  if (!status) return EMPTY_VALUE;
  return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
}

function columnsOf(
  blockedReason: string | undefined,
  onAction: (action: PolicyTestAction, test: PolicyTestWithResult) => void,
): TableProps.ColumnDefinition<PolicyTestWithResult>[] {
  return [
    { id: 'id', header: 'Test ID', cell: (test) => test.id, isRowHeader: true },
    {
      id: 'input',
      header: 'Input',
      cell: (test) => <ClampedText>{test.input ?? EMPTY_VALUE}</ClampedText>,
    },
    {
      id: 'output',
      header: 'Output',
      cell: (test) => <ClampedText>{test.output || EMPTY_VALUE}</ClampedText>,
    },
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
              disabled: blockedReason !== undefined,
              disabledReason: blockedReason,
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

/** Which build the results are from, and why no test can run now. */
function BuildDescription({
  policyId,
  resultsBuildId,
  blockedReason,
}: {
  policyId: string;
  resultsBuildId: string | null;
  blockedReason: string | undefined;
}) {
  if (!resultsBuildId) return blockedReason;
  const link = (
    <RouterLink href={safeguardsPaths.policyBuild(policyId, resultsBuildId)}>
      {resultsBuildId}
    </RouterLink>
  );
  return blockedReason ? (
    <>
      {blockedReason} The results are those of build {link}.
    </>
  ) : (
    <>Tests run on the latest completed build, {link}.</>
  );
}

interface PolicyTestsTableProps {
  policyId: string;
  builds: PolicyBuilds;
  /** Undefined while the builds or the tests are read. */
  data: PolicyTests | undefined;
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
  builds,
  data,
  isStartingRun,
  generateButton,
  onAdd,
  onRunAll,
  onAction,
}: PolicyTestsTableProps) {
  const tests = data?.tests ?? [];
  const { blockedReason } = testRunBuildOf(builds);
  return (
    <Table
      items={tests}
      columnDefinitions={columnsOf(blockedReason, onAction)}
      trackBy="id"
      wrapLines
      loading={!data}
      loadingText="Loading tests"
      ariaLabels={{ tableLabel: 'Tests' }}
      header={
        <Header
          counter={`(${tests.length})`}
          description={
            data && (
              <BuildDescription
                policyId={policyId}
                resultsBuildId={data.buildWorkflowId}
                blockedReason={blockedReason}
              />
            )
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <DoubleClickGuard>
                <Button
                  disabled={blockedReason !== undefined || tests.length === 0}
                  disabledReason={blockedReason ?? 'The policy has no tests.'}
                  loading={isStartingRun}
                  onClick={onRunAll}
                >
                  Validate all tests
                </Button>
              </DoubleClickGuard>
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
