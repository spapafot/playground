import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { isReservedTagKey, type TagDraft } from '../../../utils/tags';
import { formatValue } from '../ec2-format';
import type { Ec2QueryArea } from '../ec2-query-keys';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { validateEc2Tags } from '../shared/ec2-tags';
import { useRefreshEc2Tags, useSetEc2Tags } from '../shared/tags-queries';

interface ManageTagsModalProps {
  /** Any EC2 resource ID: i-..., vol-..., sg-..., eipalloc-... */
  resourceId: string;
  /** The resource's current tags. */
  tags: readonly Ec2Tag[];
  /** Areas whose lists or details show these tags, refreshed after saving. */
  invalidates: readonly Ec2QueryArea[];
  onDismiss: () => void;
}

/**
 * "Manage tags" for any EC2 resource, saved through PUT /api/ec2/tags/:resourceId. Mount it only
 * while it is open.
 */
export function ManageTagsModal({
  resourceId,
  tags,
  invalidates,
  onDismiss,
}: ManageTagsModalProps) {
  const { notify } = useNotifications();
  // A refetch while the dialog is open must not count as what the user saw
  const [loadedTags] = useState(() => tags.filter((tag) => !isReservedTagKey(tag.key)));
  const [reservedTags] = useState(() => tags.filter((tag) => isReservedTagKey(tag.key)));
  const saveTags = useSetEc2Tags(resourceId, invalidates, loadedTags);
  const refreshTags = useRefreshEc2Tags(resourceId, invalidates);
  const [drafts, setDrafts] = useState<TagDraft[]>(() => loadedTags.map((tag) => ({ ...tag })));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateEc2Tags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (errors.some((error) => error !== null)) return;
    const desired = drafts.map((tag) => ({ key: tag.key.trim(), value: tag.value }));
    saveTags.mutate(desired, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Tags saved successfully.' });
        onDismiss();
      },
    });
  }

  function dismiss(): void {
    // The tags may have changed elsewhere or in part, so the next opening needs the current ones
    if (saveTags.isError) void refreshTags();
    onDismiss();
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saveLabel="Save"
      saving={saveTags.isPending}
      error={dialogFailure(saveTags.error, 'Failed to save tags')}
      onSave={save}
      onDismiss={dismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          A tag is a label that you assign to an AWS resource. Each tag consists of a key and an
          optional value. You can use tags to search and filter your resources.
        </Box>
        {reservedTags.length > 0 && (
          <FormField
            label="Tags of AWS services"
            description="AWS sets the tags whose key starts with aws:, so you cannot change or remove them."
            stretch
          >
            <KeyValuePairs
              columns={2}
              items={reservedTags.map(({ key, value }) => ({
                label: key,
                value: formatValue(value),
              }))}
            />
          </FormField>
        )}
        <TagsEditor
          tags={drafts}
          keyErrors={hasSubmitted ? errors : {}}
          empty="No tags associated with the resource."
          onChange={setDrafts}
        />
      </SpaceBetween>
    </FormModal>
  );
}
