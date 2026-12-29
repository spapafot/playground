import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { CopyableValue } from '../../../../../components/CopyableValue';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { StatusCell } from '../../../components/StatusCell';
import { formatUtcOffset, projectStatus } from '../../build-assess-format';
import { buildAssessPaths } from '../../build-assess-paths';
import { useProjects } from '../../build-assess-queries';
import type { ProjectSummary } from '../../build-assess-types';
import { AssociateProjectsModal } from './AssociateProjectsModal';
import { DissociateProjectModal } from './DissociateProjectModal';

/** "Associated projects" of the library details page, closed at first as in the console. */
export function AssociatedProjectsTable({ library }: { library: { arn: string; name: string } }) {
  const { data: projects, error, isPending, refetch } = useProjects();
  const [isExpanded, setIsExpanded] = useState(false);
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
      <ExpandableSection
        variant="container"
        headerText="Associated projects"
        headerCounter={projects && `(${associated.length})`}
        headerDescription="Associate a project to your library to improve accuracy for custom vocabulary detection for the workloads you process with your project."
        headerActions={
          isExpanded && (
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!selected} onClick={() => setDissociating(selected ?? null)}>
                Dissociate project
              </Button>
              <Button onClick={() => setIsAssociating(true)}>Associate projects</Button>
            </SpaceBetween>
          )
        }
        expanded={isExpanded}
        onChange={({ detail }) => setIsExpanded(detail.expanded)}
      >
        <Table<ProjectSummary>
          variant="borderless"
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
            { id: 'id', header: 'Project ID', cell: ({ id }) => id },
            {
              id: 'arn',
              header: 'ARN',
              cell: ({ arn }) => <CopyableValue label="ARN" value={arn} />,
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
            {
              id: 'lastModifiedAt',
              header: `Last modified (UTC${formatUtcOffset()})`,
              cell: ({ lastModifiedAt }) => formatDateTime(lastModifiedAt),
            },
          ]}
        />
      </ExpandableSection>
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
