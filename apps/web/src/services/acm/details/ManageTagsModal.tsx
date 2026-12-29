import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  MAX_TAG_COUNT,
  type TagDraft,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { useSetCertificateTags } from '../acm-queries';
import type { CertificateDetail } from '../acm-types';
import { tagLimitText } from '../tag-limit';

interface ManageTagsModalProps {
  certificate: CertificateDetail;
  onDismiss: () => void;
}

export function ManageTagsModal({ certificate, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const saveTags = useSetCertificateTags(certificate.id);
  // A refetch must not change what the save compares with
  const [loaded] = useState(certificate.tags);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(editableTags(loaded)));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTags(tags);
  const reservedCount = Object.keys(loaded).length - Object.keys(editableTags(loaded)).length;

  function save(): void {
    setHasSubmitted(true);
    if (errors.some(Boolean)) return;
    const edited = toTagMap(tags);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    saveTags.mutate(
      { tags: edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Tags of certificate ${certificate.id} updated.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Tags"
      size="large"
      saveLabel="Submit"
      saving={saveTags.isPending}
      error={dialogFailure(saveTags.error, 'Failed to update the tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {reservedCount > 0 && <ReservedTags tags={loaded} />}
        <TagsEditor
          tags={tags}
          keyErrors={hasSubmitted ? errors : []}
          maxTags={MAX_TAG_COUNT - reservedCount}
          additionalInfo={tagLimitText}
          onChange={setTags}
        />
      </SpaceBetween>
    </FormModal>
  );
}
