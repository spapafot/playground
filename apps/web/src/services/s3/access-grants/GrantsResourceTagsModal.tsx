import Box from '@cloudscape-design/components/box';
import Modal from '@cloudscape-design/components/modal';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { ManageTagsModal } from '../shared/ResourceTagsSection';
import { useGrantsResourceTags, useSetGrantsResourceTags } from './access-grants-queries';
import type { GrantsResourceKind } from './access-grants-types';

interface GrantsResourceTagsModalProps {
  kind: GrantsResourceKind;
  id: string;
  onDismiss: () => void;
}

/** "Manage tags" for one location or grant; the tags load when the dialog opens. */
export function GrantsResourceTagsModal({ kind, id, onDismiss }: GrantsResourceTagsModalProps) {
  const query = useGrantsResourceTags(kind, id);
  const setTags = useSetGrantsResourceTags(kind, id);

  if (query.data) {
    return <ManageTagsModal tags={query.data} mutation={setTags} onDismiss={onDismiss} />;
  }
  return (
    <Modal visible header="Manage tags" closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      {query.error ? (
        <Box color="text-status-error">{query.error.message}</Box>
      ) : (
        <StatusIndicator type="loading">Loading tags</StatusIndicator>
      )}
    </Modal>
  );
}
