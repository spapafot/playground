import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { isSameValue } from '../../../utils/changed-fields';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import {
  fromTagMap,
  MAX_TAG_COUNT,
  type TagDraft,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { secretsManagerApi } from '../secretsmanager-api';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import type { SecretRestrictions } from './secret-restrictions';
import { SecretModal } from './SecretModal';

// AWS and its services set these; the API keeps them as they are
const RESERVED_TAG_PREFIX = 'aws:';
const RESERVED_KEY_ERROR = `Tag keys can't start with "${RESERVED_TAG_PREFIX}".`;
const NO_TAGS_TEXT = 'No tags associated with the secret.';

function isReservedKey(key: string): boolean {
  return key.trim().toLowerCase().startsWith(RESERVED_TAG_PREFIX);
}

function validateSecretTags(tags: TagDraft[]): Array<string | null> {
  return validateTags(tags).map(
    (error, index) => error ?? (isReservedKey(tags[index]?.key ?? '') ? RESERVED_KEY_ERROR : null),
  );
}

interface EditTagsModalProps {
  secret: SecretDetail;
  onDismiss: () => void;
}

function EditTagsModal({ secret, onDismiss }: EditTagsModalProps) {
  const { notify } = useNotifications();
  // A refetch must not change what the save compares with
  const [loaded] = useState(secret.tags);
  const reservedCount = Object.keys(loaded).filter(isReservedKey).length;
  const [tags, setTags] = useState<TagDraft[]>(() =>
    fromTagMap(loaded).filter((tag) => !isReservedKey(tag.key)),
  );
  const [openedTags] = useState(() => toTagMap(tags));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateSecretTags(tags) : [];
  const saveTags = useSecretsManagerMutation(
    (userTags: Record<string, string>) =>
      secretsManagerApi.setTags(secret.name, { tags: userTags, loaded }),
    () => [secret.name],
  );

  function save(): void {
    setHasSubmitted(true);
    if (validateSecretTags(tags).some((error) => error !== null)) return;
    const userTags = toTagMap(tags);
    if (isSameValue(userTags, openedTags)) {
      onDismiss();
      return;
    }
    saveTags.mutate(userTags, {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags of secret ${secret.name} updated.` });
        onDismiss();
      },
    });
  }

  return (
    <SecretModal
      size="large"
      header="Edit tags"
      primaryLabel="Save"
      loading={saveTags.isPending}
      error={saveTags.error}
      onPrimary={save}
      onDismiss={onDismiss}
    >
      {reservedCount > 0 && (
        <Box variant="p" color="text-body-secondary">
          Tags whose key starts with {RESERVED_TAG_PREFIX} are reserved for AWS. They stay as they
          are.
        </Box>
      )}
      <TagsEditor
        tags={tags}
        onChange={setTags}
        keyErrors={keyErrors}
        maxTags={MAX_TAG_COUNT - reservedCount}
        empty={NO_TAGS_TEXT}
      />
    </SecretModal>
  );
}

interface SecretTagsTabProps {
  secret: SecretDetail;
  restrictions: SecretRestrictions;
}

export function SecretTagsTab({ secret, restrictions }: SecretTagsTabProps) {
  const [isEditing, setIsEditing] = useState(false);
  const reason = restrictions.deletionReason;

  return (
    <>
      <TagsTable
        tags={secret.tags}
        emptyDescription={NO_TAGS_TEXT}
        actions={
          <Button
            disabled={reason !== undefined}
            disabledReason={reason}
            onClick={() => setIsEditing(true)}
          >
            Edit tags
          </Button>
        }
      />
      {isEditing && <EditTagsModal secret={secret} onDismiss={() => setIsEditing(false)} />}
    </>
  );
}
