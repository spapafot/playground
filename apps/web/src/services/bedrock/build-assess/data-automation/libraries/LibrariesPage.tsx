import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { InfoLink } from '../../../../../components/InfoLink';
import { ResourceTable } from '../../../../../components/ResourceTable';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { StatusCell } from '../../../components/StatusCell';
import { formatUtcOffset } from '../../build-assess-format';
import { buildAssessPaths } from '../../build-assess-paths';
import { CreateLibraryModal } from './CreateLibraryModal';
import { DeleteLibraryModal } from './DeleteLibraryModal';
import { ENTITY_TYPES, libraryStatus } from './library-format';
import { useLibraries } from './library-queries';
import type { LibrarySummary } from './library-types';

function libraryColumns(): TableProps.ColumnDefinition<LibrarySummary>[] {
  return [
    {
      id: 'name',
      header: 'Library name',
      cell: (library) => (
        <RouterLink href={buildAssessPaths.library(library.arn)}>{library.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (library) => <StatusCell status={libraryStatus(library.status)} />,
      sortingField: 'status',
    },
    {
      id: 'description',
      header: 'Library description',
      cell: (library) => library.description ?? EMPTY_VALUE,
      sortingField: 'description',
    },
    { id: 'entityTypes', header: 'Entity types', cell: () => ENTITY_TYPES },
    {
      id: 'createdAt',
      header: `Created on (UTC${formatUtcOffset()})`,
      cell: (library) => formatDateTime(library.createdAt),
      sortingField: 'createdAt',
    },
  ];
}

function HowLibrariesWork() {
  return (
    <ExpandableSection variant="container" headerText="How libraries work" defaultExpanded>
      <ColumnLayout columns={3} variant="text-grid">
        <div>
          <Box variant="h3">Key benefits</Box>
          <ul>
            <li>Improved accuracy: Tailor recognition to your specific needs</li>
            <li>Cross-modality support: Enhance audio and video analysis</li>
            <li>Flexible management: Easily create, update, and associate to projects</li>
          </ul>
        </div>
        <div>
          <Box variant="h3">Entity types</Box>
          <ul>
            <li>Custom vocabulary: Enhance speech recognition and transcription</li>
          </ul>
        </div>
        <div>
          <Box variant="h3">How to use</Box>
          <ol>
            <li>Create a library and add your custom entities</li>
            <li>Associate the library with your BDA projects</li>
            <li>Run your jobs with enhanced recognition</li>
          </ol>
        </div>
      </ColumnLayout>
    </ExpandableSection>
  );
}

/** "Manage libraries" of the Data Automation overview. */
export function LibrariesPage() {
  const query = useLibraries();
  const [isCreating, setIsCreating] = useState(false);
  const [deleting, setDeleting] = useState<LibrarySummary | null>(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Libraries" />}
          description="A library enhances detection accuracy of entities specific to your use cases in audio processing."
        >
          Libraries
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowLibrariesWork />
        <ResourceTable
          title="Libraries"
          variant="container"
          query={query}
          columnDefinitions={libraryColumns()}
          getKey={(library) => library.arn}
          getName={(library) => library.name}
          getSearchTexts={(library) => [library.name, library.id, library.description ?? '']}
          emptyTitle="No libraries"
          emptyDescription="No resources to display."
          emptyAction={<Button onClick={() => setIsCreating(true)}>Create library</Button>}
          isSelectable
          defaultSorting={{ columnId: 'createdAt', isDescending: true }}
          renderActions={(selected) => (
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
                Delete library
              </Button>
              <Button variant="primary" onClick={() => setIsCreating(true)}>
                Create library
              </Button>
            </SpaceBetween>
          )}
        />
      </SpaceBetween>
      {isCreating && <CreateLibraryModal onDismiss={() => setIsCreating(false)} />}
      {deleting && <DeleteLibraryModal library={deleting} onDismiss={() => setDeleting(null)} />}
    </ContentLayout>
  );
}
