import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { formatOptional } from '../identity-memory/identity-memory-format';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import { AB_TEST_LIMITATION, abTestStatus, executionStatusDisplay } from './optimizations-format';
import { optimizationsPaths } from './optimizations-paths';
import { useAbTests, useDeleteAbTest } from './optimizations-queries';
import type { AbTestSummary } from './optimizations-types';

const COLUMNS: TableProps.ColumnDefinition<AbTestSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name }) => <RouterLink href={optimizationsPaths.abTest(id)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => formatOptional(description),
    sortingField: 'description',
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={abTestStatus(status)} />,
    sortingField: 'status',
  },
  {
    id: 'executionStatus',
    header: 'Execution status',
    cell: ({ executionStatus }) => <StatusCell status={executionStatusDisplay(executionStatus)} />,
    sortingField: 'executionStatus',
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
  },
];

function AbTestsTable() {
  const navigate = useNavigate();
  const deleteAbTest = useDeleteAbTest();
  const [deleting, setDeleting] = useState<AbTestSummary | null>(null);
  return (
    <>
      <ResourceTable
        title="A/B Tests"
        info={<InfoLink topic="A/B Tests" />}
        variant="container"
        query={useAbTests()}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, description }) => [id, name, description ?? '']}
        emptyTitle="No A/B tests available"
        emptyDescription=""
        defaultSorting={{ columnId: 'createdAt', isDescending: true }}
        isSelectable
        renderActions={(selected) => {
          const isBusy = selected !== undefined && isSettling(selected.status);
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected || isBusy}
                disabledReason={isBusy ? NO_CHANGE_WHILE_SETTLING : undefined}
                onClick={() => selected && setDeleting(selected)}
              >
                Delete
              </Button>
              <Button variant="primary" onClick={() => navigate(optimizationsPaths.createAbTest)}>
                Create A/B test
              </Button>
            </SpaceBetween>
          );
        }}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="A/B test"
          name={deleting.name}
          deletion={deleteAbTest}
          variables={deleting.id}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </>
  );
}

/** Insights and Recommendations are left out: the emulator does not have them. */
export function OptimizationsPage() {
  return (
    <ContentLayout header={<Header variant="h1">Optimizations</Header>}>
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Create an A/B test</Header>}>
          <Box variant="p">
            A/B tests validate performance between a control and variant of your agentic
            application. Specify control and variant candidates. {AB_TEST_LIMITATION}
          </Box>
        </Container>
        <AbTestsTable />
      </SpaceBetween>
    </ContentLayout>
  );
}
