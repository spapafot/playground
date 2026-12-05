import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import type { Ec2Tag } from '../shared/ec2-shared-types';

/** ELB accepts tag keys of up to 128 characters. */
const MAX_KEY_LENGTH = 128;

function validateElbTags(tags: TagDraft[]): Array<string | null> {
  return validateTags(tags).map((error, index) => {
    if (error) return error;
    const key = tags[index]?.key.trim() ?? '';
    return key.length > MAX_KEY_LENGTH ? `Keys can have up to ${MAX_KEY_LENGTH} characters.` : null;
  });
}

export function toTagDrafts(tags: readonly Ec2Tag[]): TagDraft[] {
  return tags.map((tag) => ({ key: tag.key, value: tag.value }));
}

export function fromTagDrafts(tags: readonly TagDraft[]): Ec2Tag[] {
  return tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }));
}

interface ElbTagsModalProps {
  tags: readonly Ec2Tag[];
  /** Replaces the whole tag set; the modal closes when it resolves. */
  onSave: (tags: Ec2Tag[]) => Promise<unknown>;
  onDismiss: () => void;
}

/** "Manage tags" for a load balancer, target group or trust store. Mount it only while open. */
export function ElbTagsModal({ tags, onSave, onDismiss }: ElbTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [drafts, setDrafts] = useState<TagDraft[]>(() => toTagDrafts(tags));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const errors = validateElbTags(drafts);

  async function save(): Promise<void> {
    setHasSubmitted(true);
    if (errors.some((error) => error !== null)) return;
    setSaving(true);
    try {
      await onSave(fromTagDrafts(drafts));
      notify({ type: 'success', content: 'Tags saved successfully.' });
      onDismiss();
    } catch (error) {
      reportError(error as ApiError, 'Failed to save tags');
    } finally {
      setSaving(false);
    }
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
            <Button variant="primary" loading={saving} onClick={() => void save()}>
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

interface ElbTagsTabProps {
  tags: UseQueryResult<Ec2Tag[], ApiError>;
  /** Saves the tag set; left out where tags are read-only. */
  onSave?: (tags: Ec2Tag[]) => Promise<unknown>;
  /** Shown under the table when tags are read-only. */
  readOnlyNote?: string;
}

/** The Tags tab: Key / Value table with "Manage tags". */
export function ElbTagsTab({ tags, onSave, readOnlyNote }: ElbTagsTabProps) {
  const [open, setOpen] = useState(false);
  if (tags.isPending) return <LoadingState text="Loading tags" />;
  if (tags.error) {
    return (
      <Alert type="error" header="Failed to load the tags">
        {tags.error.message}
      </Alert>
    );
  }
  return (
    <SpaceBetween size="s">
      <TagsTable
        tags={Object.fromEntries(tags.data.map((tag) => [tag.key, tag.value]))}
        actions={onSave && <Button onClick={() => setOpen(true)}>Manage tags</Button>}
      />
      {readOnlyNote && <Alert type="info">{readOnlyNote}</Alert>}
      {open && onSave && (
        <ElbTagsModal tags={tags.data} onSave={onSave} onDismiss={() => setOpen(false)} />
      )}
    </SpaceBetween>
  );
}
