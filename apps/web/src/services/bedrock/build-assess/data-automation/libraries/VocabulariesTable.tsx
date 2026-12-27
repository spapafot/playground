import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../../components/EmptyState';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { buildAssessPaths } from '../../build-assess-paths';
import { DeleteVocabularyModal } from './DeleteVocabularyModal';
import { formatLanguage, isJobRunning } from './library-format';
import type { Library, VocabularySummary } from './library-types';

const RUNNING_JOB_REASON = 'An ingestion job of this library is running.';

/** "Custom vocabulary lists" of the library details page. */
export function VocabulariesTable({ library }: { library: Library }) {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const isRunning = library.ingestionJobs.some(isJobRunning);
  const selected = library.vocabularies.find(({ id }) => id === selectedId);

  return (
    <>
      <Table<VocabularySummary>
        variant="container"
        items={library.vocabularies}
        trackBy="id"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.id ?? null)}
        ariaLabels={{
          selectionGroupLabel: 'Custom vocabulary list selection',
          itemSelectionLabel: (_selection, { id }) => `Select ${id}`,
          tableLabel: 'Custom vocabulary lists',
        }}
        wrapLines
        header={
          <Header
            counter={`(${library.vocabularies.length})`}
            actions={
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
                  disabled={isRunning}
                  disabledReason={RUNNING_JOB_REASON}
                  onClick={() => navigate(buildAssessPaths.addVocabulary(library.arn))}
                >
                  Add custom vocabulary list
                </Button>
              </SpaceBetween>
            }
          >
            Custom vocabulary lists
          </Header>
        }
        empty={
          <EmptyState
            title="No custom vocabulary lists"
            description="The library is empty until an ingestion job adds a list."
          />
        }
        columnDefinitions={[
          {
            id: 'id',
            header: 'Entity ID',
            cell: ({ id }) => (
              <RouterLink href={buildAssessPaths.vocabulary(library.arn, id)}>{id}</RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'description',
            header: 'Description',
            cell: ({ description }) => description ?? EMPTY_VALUE,
          },
          { id: 'language', header: 'Language', cell: ({ language }) => formatLanguage(language) },
          { id: 'phraseCount', header: 'Phrases', cell: ({ phraseCount }) => phraseCount },
          {
            id: 'lastModifiedAt',
            header: 'Last modified',
            cell: ({ lastModifiedAt }) => formatDateTime(lastModifiedAt),
          },
        ]}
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
