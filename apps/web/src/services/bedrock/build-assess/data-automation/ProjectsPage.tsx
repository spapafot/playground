import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatUtcOffset, projectStatus } from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import { useProjects } from '../build-assess-queries';
import type { ProjectSummary } from '../build-assess-types';
import { StatusCell } from '../../components/StatusCell';
import { DeleteProjectModal } from './DeleteProjectModal';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const RESOURCE_LABEL = 'projects';

function projectColumns(): TableProps.ColumnDefinition<ProjectSummary>[] {
  return [
    {
      id: 'name',
      width: 260,
      header: 'Project name',
      cell: (project) => (
        <RouterLink href={buildAssessPaths.project(project.arn)}>{project.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'description',
      width: 260,
      header: 'Description',
      cell: (project) => project.description ?? EMPTY_VALUE,
    },
    { id: 'id', width: 260, header: 'Project Id', cell: (project) => project.id },
    {
      id: 'status',
      width: 150,
      header: 'Status',
      cell: (project) => <StatusCell status={projectStatus(project.status)} />,
      sortingField: 'status',
    },
    {
      id: 'lastModifiedAt',
      width: 280,
      header: `Last modified (UTC${formatUtcOffset()})`,
      cell: (project) => formatDateTime(project.lastModifiedAt),
      sortingField: 'lastModifiedAt',
    },
  ];
}

function matchesProject(project: ProjectSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [project.name, project.id, project.description ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

function HowProjectsWork() {
  return (
    <ExpandableSection variant="container" headerText="How BDA Project works" defaultExpanded>
      {/* The console gives Custom Output twice the width, with its two steps side by side */}
      <Grid gridDefinition={[{ colspan: 3 }, { colspan: 6 }, { colspan: 3 }]}>
        <SpaceBetween size="xs">
          <Box variant="h3">Standard Output</Box>
          <Box variant="p">Standard output is pre-defined extraction managed by Bedrock.</Box>
          <Box variant="p">
            It can extract information from documents, images, videos, and audio. When creating a
            BDA Project, you can set your preference.
          </Box>
        </SpaceBetween>
        <SpaceBetween size="xs">
          <Box variant="h3">Custom Output</Box>
          <Box variant="p">
            Custom output provides the flexibility to define extraction that are not offered from
            the standard output, it also allows you to transit information with a format that can
            merge into your data management system schema. To configure custom output, you need to
            add Blueprint(s) into a BDA Project as a custom output configuration.
          </Box>
          <ColumnLayout columns={2}>
            <SpaceBetween size="xs">
              <Box variant="h4">Create Blueprint</Box>
              <Box variant="p">
                If you do not find a corresponding blueprint from the existing blueprint list, you
                can create a blueprint. When you upload a file to create a new blueprint, the system
                will try to match from global categories. If the system cannot find a match, you can
                generate a blueprint in a minute
              </Box>
            </SpaceBetween>
            <SpaceBetween size="xs">
              <Box variant="h4">Add from Blueprint list</Box>
              <Box variant="p">
                You can add sample or custom blueprints into a BDA Project. You can only extract
                files through blueprints of their respective modalities (For example, an image file
                can only be processed by an image blueprint).
              </Box>
            </SpaceBetween>
          </ColumnLayout>
        </SpaceBetween>
        <SpaceBetween size="xs">
          <Box variant="h3">Test &amp; deploy</Box>
          <Box variant="p">
            After creating, you can use the project in inference or test your project in console.
          </Box>
        </SpaceBetween>
      </Grid>
    </ExpandableSection>
  );
}

export function ProjectsPage() {
  const { data: projects, error, isPending, isFetching, refetch } = useProjects();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingProject, setDeletingProject] = useState<ProjectSummary | null>(null);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(projects ?? [], {
      filtering: {
        filteringFunction: matchesProject,
        empty: (
          <Box textAlign="center" color="inherit">
            <SpaceBetween size="m">
              <Box variant="strong" color="inherit">
                No projects to display
              </Box>
              <Button onClick={() => navigate(buildAssessPaths.createProject)}>
                Create a new BDA Project
              </Button>
            </SpaceBetween>
          </Box>
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No projects match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'lastModifiedAt' }, isDescending: true },
      },
      selection: { trackBy: 'arn', keepSelection: true },
    });
  const [selected] = selectedRows(projects, collectionProps.selectedItems, ({ arn }) => arn);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Projects" />}
          description="The BDA Project is a configuration setup designed for use with an API. Within each BDA Project, you can configure the standard output, custom outputs or both to extract information from document, image, video or audio. BDA Supports Sync and Async project. But console only supports Async Projects."
          actions={
            <Button variant="primary" onClick={() => navigate(buildAssessPaths.createProject)}>
              Create project
            </Button>
          }
        >
          Projects
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowProjectsWork />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="projects"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={projectColumns()}
          variant="container"
          resizableColumns
          selectionType="single"
          trackBy="arn"
          loading={isPending}
          loadingText="Loading projects"
          ariaLabels={{
            selectionGroupLabel: 'Project selection',
            itemSelectionLabel: (_selection, project) => `Select ${project.name}`,
            tableLabel: 'Projects',
          }}
          header={
            <Header
              counter={`(${projects?.length ?? 0})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh projects"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button
                    disabled={!selected}
                    disabledReason="Project not selected"
                    onClick={() => setDeletingProject(selected ?? null)}
                  >
                    Delete
                  </Button>
                </SpaceBetween>
              }
            >
              Projects
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find projects"
              filteringAriaLabel="Find projects"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={
            <Pagination
              {...paginationProps}
              ariaLabels={{
                nextPageLabel: 'Next page',
                previousPageLabel: 'Previous page',
                pageLabel: (pageNumber) => `Page ${pageNumber}`,
              }}
            />
          }
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel={RESOURCE_LABEL}
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
      {deletingProject && (
        <DeleteProjectModal
          project={deletingProject}
          onDismiss={() => setDeletingProject(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
