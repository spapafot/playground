import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { InfoLink } from '../../../components/InfoLink';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  editableTags,
  fromTagMap,
  MAX_TAG_COUNT,
  reservedTags,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { kinesisPaths } from '../kinesis-paths';
import { useSaveStreamTags } from '../kinesis-queries';
import type { DataStreamDetails } from '../kinesis-types';
import { EditPageFrame } from './EditPageFrame';
import { EditStreamPage } from './EditStreamPage';

function TagsForm({ stream }: { stream: DataStreamDetails }) {
  const { name, tags: loaded } = stream;
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const { reportFailure, reportSuccess } = useFormFlash('manage-stream-tags');
  const save = useSaveStreamTags(name);
  const [tags, setTags] = useState(() => fromTagMap(editableTags(loaded)));
  const [showErrors, setShowErrors] = useState(false);
  const errors = validateTags(tags);

  function submit(): void {
    setShowErrors(true);
    if (errors.some(Boolean)) {
      if (formRef.current) focusInvalidField(formRef.current);
      return;
    }
    save.mutate(
      { tags: toTagMap(tags), loaded: editableTags(loaded) },
      {
        onSuccess: () => {
          reportSuccess(`The tags of ${name} were saved.`);
          navigate(kinesisPaths.stream(name, 'configuration'));
        },
        onError: (error) => reportFailure(error, `Failed to save the tags of ${name}`),
      },
    );
  }

  return (
    <EditPageFrame
      streamName={name}
      title={`Manage tags for ${name}`}
      isSaving={save.isPending || save.isSuccess}
      formRef={formRef}
      onSubmit={submit}
    >
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Tags" />}>
            Tags
          </Header>
        }
      >
        <SpaceBetween size="l">
          <ReservedTags tags={loaded} />
          <TagsEditor
            tags={tags}
            keyErrors={showErrors ? errors : {}}
            maxTags={MAX_TAG_COUNT - Object.keys(reservedTags(loaded)).length}
            empty="No tags associated with this resource."
            onChange={setTags}
          />
        </SpaceBetween>
      </Container>
    </EditPageFrame>
  );
}

export function ManageTagsPage() {
  return <EditStreamPage>{(stream) => <TagsForm stream={stream} />}</EditStreamPage>;
}
