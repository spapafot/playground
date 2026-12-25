import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { StatusCell } from '../../../components/StatusCell';
import { projectStatus } from '../../build-assess-format';
import { buildAssessPaths } from '../../build-assess-paths';
import { useProjects } from '../../build-assess-queries';
import type { ProjectSummary } from '../../build-assess-types';
import { AssociateProjectsModal } from './AssociateProjectsModal';
import { DissociateProjectModal } from './DissociateProjectModal';

/** "Associated projects" of the library details page. */
export function AssociatedProjectsTable({ library }: { library: { arn: string; name: string } }) {
  const { data: projects, error, isPending, refetch } = useProjects();
  const [selectedArn, setSelectedArn] = useState<string | null>(null);
  const [isAssociating, setIsAssociating] = useState(false);
  const [dissociating, setDissociating] = useState<ProjectSummary | null>(null);
  const associated = (projects ?? []).filter(({ libraryArn }) => libraryArn === library.arn);
  const selected = associated.find(({ arn }) => arn === selectedArn);

  if (error && !projects) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="associated projects"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <>
      <Table<ProjectSummary>
        variant="container"
        items={associated}
        trackBy="arn"
        loading={isPending}
        loadingText="Loading associated projects"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedArn(detail.selectedItems[0]?.arn ?? null)}
        ariaLabels={{
          selectionGroupLabel: 'Associated project selection',
          itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
          tableLabel: 'Associated projects',
        }}
        header={
          <Header
            counter={`(${associated.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selected} onClick={() => setDissociating(selected ?? null)}>
                  Dissociate project
                </Button>
                <Button onClick={() => setIsAssociating(true)}>Associate projects</Button>
              </SpaceBetween>
            }
          >
            Associated projects
          </Header>
        }
        empty={
          <EmptyState
            title="No associated projects"
            description="No project uses the custom vocabulary of this library."
          />
        }
        columnDefinitions={[
          {
            id: 'name',
            header: 'Project name',
            cell: ({ arn, name }) => (
              <RouterLink href={buildAssessPaths.project(arn)}>{name}</RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'description',
            header: 'Description',
            cell: ({ description }) => description ?? EMPTY_VALUE,
          },
          {
            id: 'status',
            header: 'Status',
            cell: ({ status }) => <StatusCell status={projectStatus(status)} />,
          },
        ]}
      />
      {isAssociating && (
        <AssociateProjectsModal library={library} onDismiss={() => setIsAssociating(false)} />
      )}
      {dissociating && (
        <DissociateProjectModal
          project={dissociating}
          library={library}
          onDismiss={() => setDissociating(null)}
        />
      )}
    </>
  );
}
