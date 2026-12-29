import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../../../components/ResourceTable';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { formatUtcOffset } from '../../build-assess-format';
import { buildAssessPaths } from '../../build-assess-paths';
import { DeleteVocabularyModal } from './DeleteVocabularyModal';
import { formatLanguage, isJobRunning } from './library-format';
import { useLibrary } from './library-queries';
import type { Library, VocabularySummary } from './library-types';

const RUNNING_JOB_REASON = 'An ingestion job of this library is running.';

/** "Description" is Playground's own: a list that is made with the API can have one. */
function vocabularyColumns(libraryArn: string): TableProps.ColumnDefinition<VocabularySummary>[] {
  return [
    {
      id: 'id',
      header: 'Vocabulary list name',
      cell: ({ id }) => (
        <RouterLink href={buildAssessPaths.vocabulary(libraryArn, id)}>{id}</RouterLink>
      ),
      sortingField: 'id',
      isRowHeader: true,
    },
    {
      id: 'language',
      header: 'Language',
      cell: ({ language }) => formatLanguage(language),
      sortingComparator: compareLanguages,
    },
    {
      id: 'phraseCount',
      header: 'Phrase count',
      cell: ({ phraseCount }) => phraseCount,
      sortingField: 'phraseCount',
    },
    {
      id: 'lastModifiedAt',
      header: `Last modified (UTC${formatUtcOffset()})`,
      cell: ({ lastModifiedAt }) => formatDateTime(lastModifiedAt),
      sortingField: 'lastModifiedAt',
    },
    {
      id: 'description',
      header: 'Description',
      cell: ({ description }) => description ?? EMPTY_VALUE,
    },
  ];
}

// The table knows its sorting column by the function, so it has to be the same on every render
function compareLanguages(first: VocabularySummary, second: VocabularySummary): number {
  return formatLanguage(first.language).localeCompare(formatLanguage(second.language));
}

/** "Custom vocabulary lists" of the library details page. */
export function VocabulariesTable({ library }: { library: Library }) {
  const navigate = useNavigate();
  const query = useLibrary(library.arn);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const isRunning = library.ingestionJobs.some(isJobRunning);

  return (
    <>
      <ResourceTable
        title="Custom vocabulary lists"
        resourceLabel="vocabulary lists"
        variant="container"
        description="Enhance speech recognition accuracy by adding specialized phrases. Each custom vocabulary is a language-specific list that improves transcription results."
        query={{ ...query, data: library.vocabularies }}
        columnDefinitions={vocabularyColumns(library.arn)}
        getKey={({ id }) => id}
        getName={({ id }) => id}
        getSearchTexts={({ id, language }) => [id, formatLanguage(language)]}
        emptyTitle="No custom vocabulary lists"
        emptyDescription="The library is empty until an ingestion job adds a list."
        isSelectable
        defaultSorting={{ columnId: 'lastModifiedAt', isDescending: true }}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected || isRunning}
              disabledReason={isRunning ? RUNNING_JOB_REASON : 'Choose a list first.'}
              onClick={() => setDeletingId(selected?.id ?? null)}
            >
              Delete custom vocabulary list
            </Button>
            <Button
              variant="primary"
              iconName="add-plus"
              disabled={isRunning}
              disabledReason={RUNNING_JOB_REASON}
              onClick={() => navigate(buildAssessPaths.addVocabulary(library.arn))}
            >
              Add custom vocabulary list
            </Button>
          </SpaceBetween>
        )}
      />
      {deletingId !== null && (
        <DeleteVocabularyModal
          library={library}
          vocabularyId={deletingId}
          onDismiss={() => setDeletingId(null)}
        />
      )}
    </>
  );
}
