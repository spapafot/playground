import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Popover from '@cloudscape-design/components/popover';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type ReactNode, useState } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { RouterLink } from '../../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { matchCountText } from '../../../../../utils/match-count';
import { ClampedText } from '../../../components/ClampedText';
import { selectedRows } from '../../../selected-rows';
import { testResultLabel } from '../../safeguards-format';
import { safeguardsPaths } from '../../safeguards-paths';
import { type PolicyBuilds, testRunBuildOf } from '../policy-builds';
import { EXPECTED_RESULTS } from './policy-test-form';
import { executionResult } from './policy-test-format';
import type { PolicyTests, PolicyTestWithResult } from './policy-tests-types';
import './policy-tests-table.css';

export type PolicyTestAction = 'edit' | 'delete';

const ALL = 'all';
const ALL_OPTION = { value: ALL, label: 'All' };

const RESULT_OPTIONS = [
  ALL_OPTION,
  { value: 'PASSED', label: 'Passed' },
  { value: 'FAILED', label: 'Failed' },
];

const EXPECTED_OPTIONS = [
  ALL_OPTION,
  ...EXPECTED_RESULTS.map((value) => ({ value, label: testResultLabel(value) })),
];

/** "Passed" or "Failed"; a failed test says which result it got instead. */
function TestResult({ test }: { test: PolicyTestWithResult }) {
  const status = executionResult(test.result);
  if (!status) return EMPTY_VALUE;
  const indicator = <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
  const actualResult = test.result?.actualResult;
  if (test.result?.runResult !== 'FAILED' || !actualResult) return indicator;
  return (
    <Popover
      dismissButton={false}
      size="small"
      content={`The actual result is "${testResultLabel(actualResult)}".`}
    >
      {indicator}
    </Popover>
  );
}

const COLUMNS: TableProps.ColumnDefinition<PolicyTestWithResult>[] = [
  { id: 'id', header: 'ID', cell: ({ id }) => id, sortingField: 'id', isRowHeader: true },
  {
    id: 'test',
    header: 'Test',
    cell: ({ input, output }) => (
      <div>
        {input && <ClampedText>{input}</ClampedText>}
        <ClampedText>{output || EMPTY_VALUE}</ClampedText>
      </div>
    ),
    sortingComparator: (first, second) =>
      (first.input ?? first.output).localeCompare(second.input ?? second.output),
    minWidth: 280,
  },
  {
    id: 'result',
    header: 'Result',
    cell: (test) => <TestResult test={test} />,
    sortingComparator: (first, second) =>
      (first.result?.runResult ?? '').localeCompare(second.result?.runResult ?? ''),
  },
  {
    id: 'expected',
    header: 'Expected',
    cell: ({ expectedResult }) => testResultLabel(expectedResult),
    sortingField: 'expectedResult',
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: ({ updatedAt }) => formatDateTime(updatedAt),
    sortingField: 'updatedAt',
  },
  {
    id: 'createdAt',
    header: 'Created',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
  },
];
const [CREATED_COLUMN] = COLUMNS.slice(-1);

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
  /** Runs the given tests, or all of them. */
  onRun: (tests?: readonly PolicyTestWithResult[]) => void;
  onAction: (action: PolicyTestAction, test: PolicyTestWithResult) => void;
}

/** The policy's tests with the results of their last run. */
export function PolicyTestsTable({
  policyId,
  builds,
  data,
  isStartingRun,
  generateButton,
  onAdd,
  onRun,
  onAction,
}: PolicyTestsTableProps) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState(ALL);
  const [expected, setExpected] = useState(ALL);
  const tests = data?.tests ?? [];
  const { blockedReason } = testRunBuildOf(builds);
  const shownTests = tests.filter(
    (test) =>
      (result === ALL || test.result?.runResult === result) &&
      (expected === ALL || test.expectedResult === expected),
  );

  function clearFilters(): void {
    actions.setFiltering('');
    setResult(ALL);
    setExpected(ALL);
  }

  const noMatch = (
    <EmptyState
      title="No matches"
      description="No test matches the filter."
      action={<Button onClick={clearFilters}>Clear filter</Button>}
    />
  );
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(shownTests, {
      filtering: {
        fields: ['id', 'input', 'output'],
        empty:
          tests.length > 0 ? (
            noMatch
          ) : (
            <EmptyState
              title="No tests"
              description="Add a question and an answer, or generate scenarios from the rules."
            />
          ),
        noMatch,
      },
      sorting: CREATED_COLUMN
        ? { defaultState: { sortingColumn: CREATED_COLUMN, isDescending: true } }
        : {},
      pagination: { pageSize },
      selection: { trackBy: 'id' },
    });
  const selected = selectedRows(tests, collectionProps.selectedItems, ({ id }) => id);
  const single = selected.length === 1 ? selected[0] : undefined;

  function runAction(actionId: string): void {
    if (actionId === 'validate') onRun(selected);
    else if (actionId === 'validate-all') onRun();
    else if (single) onAction(actionId as PolicyTestAction, single);
  }

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={COLUMNS}
      selectionType="multi"
      trackBy="id"
      wrapLines
      loading={!data}
      loadingText="Loading tests"
      ariaLabels={{
        selectionGroupLabel: 'Test selection',
        allItemsSelectionLabel: () => 'Select all tests',
        itemSelectionLabel: (_selection, { id }) => `Select ${id}`,
        tableLabel: 'Tests',
      }}
      header={
        <Header
          counter={
            selected.length > 0 ? `(${selected.length}/${tests.length})` : `(${tests.length})`
          }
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
              <ButtonDropdown
                loading={isStartingRun}
                items={[
                  {
                    id: 'validate',
                    text: 'Validate',
                    disabled: blockedReason !== undefined || selected.length === 0,
                    disabledReason: blockedReason,
                  },
                  { id: 'edit', text: 'Edit', disabled: !single },
                  { id: 'delete', text: 'Delete', disabled: !single },
                  {
                    id: 'validate-all',
                    text: 'Validate all',
                    disabled: blockedReason !== undefined || tests.length === 0,
                    disabledReason: blockedReason,
                  },
                ]}
                onItemClick={({ detail }) => runAction(detail.id)}
              >
                Actions
              </ButtonDropdown>
              {generateButton}
              <Button onClick={onAdd}>Add</Button>
            </SpaceBetween>
          }
        >
          Tests
        </Header>
      }
      filter={
        <SpaceBetween direction="horizontal" size="s" alignItems="end">
          <Box>
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find tests"
              filteringAriaLabel="Find tests"
              countText={matchCountText(filteredItemsCount)}
            />
          </Box>
          <div className="bedrock-test-filter">
            <Select
              inlineLabelText="Result"
              selectedOption={RESULT_OPTIONS.find(({ value }) => value === result) ?? ALL_OPTION}
              options={RESULT_OPTIONS}
              onChange={({ detail }) => setResult(detail.selectedOption.value ?? ALL)}
            />
          </div>
          <div className="bedrock-test-filter">
            <Select
              inlineLabelText="Expected"
              selectedOption={
                EXPECTED_OPTIONS.find(({ value }) => value === expected) ?? ALL_OPTION
              }
              options={EXPECTED_OPTIONS}
              onChange={({ detail }) => setExpected(detail.selectedOption.value ?? ALL)}
            />
          </div>
        </SpaceBetween>
      }
      pagination={<Pagination {...paginationProps} />}
      preferences={
        <TablePreferences
          pageSize={pageSize}
          resourceLabel="tests"
          onPageSizeChange={setPageSize}
        />
      }
    />
  );
}
