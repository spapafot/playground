import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../../shell/notifications';
import { refusedLocation } from '../../../components/refused-location';
import { isMissingResource } from '../../../bedrock-errors';
import { buildAssessPaths } from '../../build-assess-paths';
import { isJobRunning } from './library-format';
import { useCreateVocabulary, useLibrary } from './library-queries';
import type { Library } from './library-types';
import { LibraryNotFound } from './LibraryNotFound';
import { lastOutputUri } from './vocabulary-form';
import { VocabularyForm } from './VocabularyForm';

function AddVocabularyForm({ library }: { library: Library }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createVocabulary = useCreateVocabulary(library.arn);
  const refused = refusedLocation(createVocabulary.error, createVocabulary.variables?.outputUri);
  const libraryPath = buildAssessPaths.library(library.arn);
  const [outputUri] = useState(() => lastOutputUri(library));

  return (
    <VocabularyForm
      outputUri={outputUri}
      isSubmitting={createVocabulary.isPending}
      isJobRunning={library.ingestionJobs.some(isJobRunning)}
      saveError={refused ? undefined : createVocabulary.error?.message}
      refusedLocation={refused}
      onSubmit={(id, input) =>
        createVocabulary.mutate(
          { id, ...input },
          {
            onSuccess: () => {
              notify({
                type: 'info',
                content: `Custom vocabulary update in progress. An ingestion job adds the list ${id}.`,
              });
              navigate(libraryPath);
            },
          },
        )
      }
      onCancel={() => navigate(libraryPath)}
    />
  );
}

export function AddVocabularyPage() {
  const { libraryArn = '' } = useParams();
  const { data: library, error, refetch } = useLibrary(libraryArn);
  if (isMissingResource(error)) return <LibraryNotFound arn={libraryArn} />;
  if (library) return <AddVocabularyForm library={library} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="library" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading library" />;
}
