import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isReservedTagKey, validateTags, type TagDraft } from '../../../utils/tags';
import { formatValue } from '../ec2-format';
import type { Ec2QueryArea } from '../ec2-query-keys';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { useSetEc2Tags } from '../shared/tags-queries';

/** EC2 accepts tag keys of up to 128 characters. */
const MAX_KEY_LENGTH = 128;

interface ManageTagsModalProps {
  /** Any EC2 resource ID: i-..., vol-..., sg-..., eipalloc-... */
  resourceId: string;
  /** The resource's current tags. */
  tags: readonly Ec2Tag[];
  /** Areas whose lists or details show these tags, refreshed after saving. */
  invalidates: readonly Ec2QueryArea[];
  onDismiss: () => void;
}

function validateEc2Tags(tags: TagDraft[]): Array<string | null> {
  return validateTags(tags).map((error, index) => {
    if (error) return error;
    const key = tags[index]?.key.trim() ?? '';
    return key.length > MAX_KEY_LENGTH ? `Keys can have up to ${MAX_KEY_LENGTH} characters.` : null;
  });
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
  const reportError = useReportError();
  // A refetch while the dialog is open must not count as what the user saw
  const [loadedTags] = useState(() => tags.filter((tag) => !isReservedTagKey(tag.key)));
  const [reservedTags] = useState(() => tags.filter((tag) => isReservedTagKey(tag.key)));
  const saveTags = useSetEc2Tags(resourceId, invalidates, loadedTags);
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
      onError: (error) => reportError(error, 'Failed to save tags'),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Manage tags"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={saveTags.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
