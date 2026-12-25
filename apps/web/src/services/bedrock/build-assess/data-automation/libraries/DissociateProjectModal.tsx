import Box from '@cloudscape-design/components/box';

import { saveFailure } from '../../../../../api/use-loaded-state';
import { FormModal } from '../../../../../components/FormModal';
import { useNotifications } from '../../../../../shell/notifications';
import { useSetProjectLibrary } from './library-queries';

interface DissociateProjectModalProps {
  project: { arn: string; name: string };
  library: { arn: string; name: string };
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DissociateProjectModal({
  project,
  library,
  onDismiss,
}: DissociateProjectModalProps) {
  const { notify } = useNotifications();
  const setProjectLibrary = useSetProjectLibrary();

  function confirm(): void {
    setProjectLibrary.mutate(
      { projectArn: project.arn, libraryArn: null, loaded: library.arn },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Library ${library.name} dissociated from project ${project.name}.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Dissociate project"
      saveLabel="Dissociate project"
      saving={setProjectLibrary.isPending}
      error={saveFailure(setProjectLibrary.error, 'Failed to dissociate project')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      <Box>
        Take the library <b>{library.name}</b> out of the project <b>{project.name}</b>? The library
        and its custom vocabulary lists stay.
      </Box>
    </FormModal>
  );
}
