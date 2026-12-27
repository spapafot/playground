import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FormModal } from '../../../../../components/FormModal';
import { type LibraryName, useProjectLibrary } from './use-project-library';

interface DissociateProjectModalProps {
  project: { arn: string; name: string };
  library: LibraryName;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DissociateProjectModal({
  project,
  library,
  onDismiss,
}: DissociateProjectModalProps) {
  const { stored, hasChanged, isSaving, isClickPaused, failure, save } = useProjectLibrary({
    projectArn: project.arn,
    openedWith: library,
    failureHeader: 'Failed to dissociate project',
    onDone: onDismiss,
  });

  return (
    <FormModal
      header="Dissociate project"
      saveLabel={stored ? 'Dissociate project' : 'Close'}
      saving={isSaving}
      saveDisabled={isClickPaused}
      error={failure}
      onSave={() =>
        save(null, `Library ${stored?.name ?? ''} dissociated from project ${project.name}.`)
      }
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <Alert
            type="warning"
            header={`The library of project ${project.name} changed since you opened this dialog`}
          >
            Nothing was saved. The project used the library {library.name} and uses{' '}
            {stored ? `the library ${stored.name}` : 'no library'} now.
          </Alert>
        )}
        {stored && (
          <Box>
            Take the library <b>{stored.name}</b> out of the project <b>{project.name}</b>? The
            library and its custom vocabulary lists stay.
          </Box>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
