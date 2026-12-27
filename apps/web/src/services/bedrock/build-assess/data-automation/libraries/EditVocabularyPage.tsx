import Box from '@cloudscape-design/components/box';
import { hashKey } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../../../api/fresh-data';
import { saveFailure, useLoadedState } from '../../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../../components/ChangedElsewhereAlert';
import { LoadingState } from '../../../../../components/LoadingState';
import { NotFoundState } from '../../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../../shell/notifications';
import { refusedLocation } from '../../../components/refused-location';
import { isMissingResource } from '../../../bedrock-errors';
import { buildAssessPaths } from '../../build-assess-paths';
import { describePhrase, formatLanguage, isJobRunning } from './library-format';
import { libraryKeys, useLibrary, useUpdateVocabulary, useVocabulary } from './library-queries';
import type { Library, Vocabulary, VocabularyContent } from './library-types';
import { lastOutputUri, toVocabularyValues } from './vocabulary-form';
import { VocabularyForm } from './VocabularyForm';

/** Everything that the next save replaces. */
function StoredVocabulary({ description, language, phrases }: VocabularyContent) {
  return (
    <>
      <Box color="inherit">Description: {description ?? 'None'}</Box>
      <Box color="inherit">Language: {formatLanguage(language)}</Box>
      <Box color="inherit">Phrases: {phrases.map(describePhrase).join(', ') || 'None'}</Box>
    </>
  );
}

interface EditVocabularyFormProps {
  library: Library;
  vocabulary: Vocabulary;
  onEdit: () => void;
}

function EditVocabularyForm({ library, vocabulary, onEdit }: EditVocabularyFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateVocabulary = useUpdateVocabulary(library.arn, vocabulary.id);
  const loadedVocabulary = useLoadedState(
    libraryKeys.vocabulary(library.arn, vocabulary.id),
    vocabulary,
  );
  const [initialValues] = useState(() =>
    toVocabularyValues(vocabulary.id, vocabulary, lastOutputUri(library)),
  );
  const { description, language, phrases } = loadedVocabulary.state;
  const refused = refusedLocation(updateVocabulary.error, updateVocabulary.variables?.outputUri);
  const libraryPath = buildAssessPaths.library(library.arn);

  return (
    <VocabularyForm
      title="Edit custom vocabulary list"
      initialValues={initialValues}
      isStored
      submitLabel="Save updates"
      isSubmitting={updateVocabulary.isPending}
      isJobRunning={library.ingestionJobs.some(isJobRunning)}
      saveError={
        refused
          ? undefined
          : saveFailure(updateVocabulary.error, 'Failed to update custom vocabulary list')?.content
      }
      refusedLocation={refused}
      changedAlert={
        loadedVocabulary.hasChanged && (
          <ChangedElsewhereAlert setting="The custom vocabulary list">
            Saving again replaces the stored list with this form. Stored now:
            <StoredVocabulary description={description} language={language} phrases={phrases} />
          </ChangedElsewhereAlert>
        )
      }
      onEdit={onEdit}
      onSubmit={(id, input) =>
        updateVocabulary.mutate(
          { ...input, loaded: { description, language, phrases } },
          {
            onSuccess: () => {
              notify({
                type: 'success',
                content: `Ingestion job started. It updates the custom vocabulary list ${id}.`,
              });
              navigate(libraryPath);
            },
            onError: (error) => loadedVocabulary.reloadAfter(error),
          },
        )
      }
      onCancel={() => navigate(libraryPath)}
    />
  );
}

/**
 * An untouched form shows the newest list, so that the result of a job that ran while the page
 * opened comes in by itself. Once the user has typed, the form keeps what it was opened with.
 */
function EditVocabulary({ library, vocabulary }: { library: Library; vocabulary: Vocabulary }) {
  const [opened, setOpened] = useState(vocabulary);
  const [isEdited, setIsEdited] = useState(false);
  if (!isEdited && opened !== vocabulary) setOpened(vocabulary);

  return (
    <EditVocabularyForm
      key={hashKey([opened])}
      library={library}
      vocabulary={opened}
      onEdit={() => setIsEdited(true)}
    />
  );
}

export function EditVocabularyPage() {
  const { libraryArn = '', vocabularyId = '' } = useParams();
  const { data: library, error: libraryError, refetch: refetchLibrary } = useLibrary(libraryArn);
  const query = useVocabulary(libraryArn, vocabularyId);
  const vocabulary = freshData(query);
  const error = query.error ?? libraryError;
  const { refetch: refetchVocabulary } = query;
  const isRunning = library?.ingestionJobs.some(isJobRunning) ?? false;
  const wasRunning = useRef(false);

  useEffect(() => {
    if (wasRunning.current && !isRunning) void refetchVocabulary();
    wasRunning.current = isRunning;
  }, [isRunning, refetchVocabulary]);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Custom vocabulary list not found"
        message={`The library has no custom vocabulary list ${vocabularyId}, or no longer exists.`}
        backHref={buildAssessPaths.library(libraryArn)}
        backText="Go to the library"
      />
    );
  }
  if (library && vocabulary) return <EditVocabulary library={library} vocabulary={vocabulary} />;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="custom vocabulary list"
        onRetry={() => {
          void refetchVocabulary();
          void refetchLibrary();
        }}
      />
    );
  }
  return <LoadingState text="Loading custom vocabulary list" />;
}
