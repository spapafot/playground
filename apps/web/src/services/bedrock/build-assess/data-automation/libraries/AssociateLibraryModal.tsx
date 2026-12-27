import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ChangedElsewhereAlert } from '../../../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../../../components/FormModal';
import { useLibraries } from './library-queries';
import { useProjectLibrary } from './use-project-library';

interface AssociateLibraryModalProps {
  project: { arn: string; name: string };
  onDismiss: () => void;
}

/** Built without a capture: gives a library to a project that has none. Mount it while open. */
export function AssociateLibraryModal({ project, onDismiss }: AssociateLibraryModalProps) {
  const { data: libraries = [], isPending, error } = useLibraries();
  const projectLibrary = useProjectLibrary({
    projectArn: project.arn,
    openedWith: null,
    failureHeader: 'Failed to associate library',
    onDone: onDismiss,
  });
  const [libraryArn, setLibraryArn] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const library = libraries.find((candidate) => candidate.arn === libraryArn);

  function save(): void {
    setHasSubmitted(true);
    if (!library) return;
    projectLibrary.save(
      library,
      `Library ${library.name} associated with project ${project.name}.`,
    );
  }

  return (
    <FormModal
      header="Associate a library"
      saveLabel="Associate library"
      saving={projectLibrary.isSaving}
      saveDisabled={projectLibrary.isClickPaused}
      error={projectLibrary.failure}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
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
        {projectLibrary.hasChanged && (
          <ChangedElsewhereAlert setting={`The library of project ${project.name}`}>
            {projectLibrary.stored
              ? `The project uses the library ${projectLibrary.stored.name} now. Associating again replaces it.`
              : 'The project has no library now. You can associate one again.'}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
