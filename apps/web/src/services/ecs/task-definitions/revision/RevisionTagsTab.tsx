import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { TagsEditor } from '../../../../components/TagsEditor';
import { TagsTable } from '../../../../components/TagsTable';
import { useNotifications } from '../../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import { useSetRevisionTags } from '../task-definitions-queries';

interface RevisionTagsTabProps {
  family: string;
  revision: number;
  tags: Record<string, string>;
}

function ManageTagsModal({
  family,
  revision,
  tags,
  onDismiss,
}: RevisionTagsTabProps & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const setTags = useSetRevisionTags(family, revision);
  const [drafts, setDrafts] = useState<TagDraft[]>(() => fromTagMap(tags));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (errors.some((error) => error !== null)) return;
    setTags.mutate(toTagMap(drafts), {
      onSuccess: () => {
        notify({ type: 'success', content: `Updated the tags of ${family}:${revision}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saveLabel="Save"
      saving={setTags.isPending}
      error={dialogFailure(setTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <TagsEditor
        tags={drafts}
        onChange={setDrafts}
        keyErrors={hasSubmitted ? errors : {}}
        addButtonText="Add tag"
      />
    </FormModal>
  );
}

/** The revision's tags with "Manage tags" (built without a capture). */
export function RevisionTagsTab({ family, revision, tags }: RevisionTagsTabProps) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription="This task definition revision does not have any tags."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          family={family}
          revision={revision}
          tags={tags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
