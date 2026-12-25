import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import { useState } from 'react';

import { saveFailure } from '../../../../../api/use-loaded-state';
import { FormModal } from '../../../../../components/FormModal';
import { useNotifications } from '../../../../../shell/notifications';
import { useLibraries, useSetProjectLibrary } from './library-queries';

interface AssociateLibraryModalProps {
  project: { arn: string; name: string };
  onDismiss: () => void;
}

/** Built without a capture: gives a library to a project that has none. Mount it while open. */
export function AssociateLibraryModal({ project, onDismiss }: AssociateLibraryModalProps) {
  const { notify } = useNotifications();
  const { data: libraries = [], isPending, error } = useLibraries();
  const setProjectLibrary = useSetProjectLibrary();
  const [libraryArn, setLibraryArn] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const library = libraries.find((candidate) => candidate.arn === libraryArn);

  function save(): void {
    setHasSubmitted(true);
    if (!library) return;
    setProjectLibrary.mutate(
      { projectArn: project.arn, libraryArn: library.arn, loaded: null },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Library ${library.name} associated with project ${project.name}.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Associate a library"
      saveLabel="Associate library"
      saving={setProjectLibrary.isPending}
      error={saveFailure(setProjectLibrary.error, 'Failed to associate library')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Library"
        description="Audio and video jobs of this project use the custom vocabulary of the library."
        errorText={hasSubmitted && !library ? 'Choose a library.' : undefined}
      >
        <Select
          selectedOption={library ? { value: library.arn, label: library.name } : null}
          onChange={({ detail }) => setLibraryArn(detail.selectedOption.value ?? null)}
          options={libraries.map((candidate) => ({
            value: candidate.arn,
            label: candidate.name,
            description: candidate.description ?? undefined,
          }))}
          placeholder="Choose a library"
          statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
          loadingText="Loading libraries"
          errorText="The libraries could not be loaded."
          empty="No libraries"
          filteringType="auto"
        />
      </FormField>
    </FormModal>
  );
}
