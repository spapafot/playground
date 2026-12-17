import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TagsEditor } from '../../../components/TagsEditor';
import { fromTagMap, type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import { MAX_OBJECT_TAGS, OBJECT_TAGS_DESCRIPTION } from '../object-tags';
import type { ObjectDetail } from '../s3-types';
import { FOLDER_NOTE } from './edit-notes';
import { EditModeField } from './EditModeField';
import { type EditMode, objectActionsApi, toActionTargets } from './object-actions-api';
import { ObjectActionForm, type ObjectActionLabels } from './ObjectActionForm';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';
import { SingleObjectLoader } from './SingleObjectLoader';

const LABELS: ObjectActionLabels = {
  title: 'Edit tags',
  submit: 'Save changes',
  success: 'Successfully edited tags.',
  succeeded: 'Successfully edited',
  failed: 'Failed to edit',
  error: 'Failed to edit tags',
};

interface TagsFormProps {
  selection: ObjectSelection;
  /** Set when a single object is edited. */
  object: ObjectDetail | null;
}

function TagsForm({ selection, object }: TagsFormProps) {
  const { bucketName, rows } = selection;
  const [mode, setMode] = useState<EditMode>(object ? 'replace' : 'add');
  const [tags, setTags] = useState<TagDraft[]>(() => (object ? fromTagMap(object.tags) : []));
  const [showErrors, setShowErrors] = useState(false);
  const tagErrors = validateTags(tags);

  function prepare() {
    setShowErrors(true);
    if (tagErrors.some((error) => error !== null)) return null;
    return () => objectActionsApi.editTags(bucketName, toActionTargets(rows), mode, toTagMap(tags));
  }

  return (
    <ObjectActionForm
      selection={selection}
      labels={LABELS}
      notes={[FOLDER_NOTE]}
      isSubmitDisabled={mode === 'add' && tags.length === 0}
      prepare={prepare}
    >
      <Container
        header={
          <Header variant="h2" description={OBJECT_TAGS_DESCRIPTION}>
            Tags
          </Header>
        }
      >
        <SpaceBetween size="l">
          {!object && <EditModeField subject="tags" value={mode} onChange={setMode} />}
          <TagsEditor
            tags={tags}
            onChange={setTags}
            keyErrors={showErrors ? tagErrors : undefined}
            maxTags={MAX_OBJECT_TAGS}
            addButtonText="Add tag"
            empty="No tags associated with this resource."
          />
        </SpaceBetween>
      </Container>
    </ObjectActionForm>
  );
}

export function EditObjectTagsPage() {
  return (
    <ObjectActionPage>
      {(selection) => (
        <SingleObjectLoader selection={selection}>
          {(object) => <TagsForm selection={selection} object={object} />}
        </SingleObjectLoader>
      )}
    </ObjectActionPage>
  );
}
