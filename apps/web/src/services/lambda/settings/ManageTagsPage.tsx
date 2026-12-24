import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { changedFields } from '../../../utils/changed-fields';
import { editableTags, fromTagMap, toTagMap, validateTags } from '../../../utils/tags';
import { EditFunctionForm, type UnchangedInput } from '../components/EditFunctionForm';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import {
  useFunctionTags,
  useSetFunctionTags,
  type SaveTagsInput,
  type TagMap,
} from './function-tags-api';

function TagsForm({ functionName, tags }: { functionName: string; tags: TagMap }) {
  const mutation = useSetFunctionTags(functionName);
  const loaded = editableTags(tags);
  const [drafts, setDrafts] = useState(fromTagMap(loaded));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const keyErrors = validateTags(drafts);

  function getInput(): SaveTagsInput | UnchangedInput | undefined {
    setIsSubmitted(true);
    if (keyErrors.some((error) => error !== null)) return undefined;
    const changes = changedFields({ tags: loaded }, { tags: toTagMap(drafts) });
    return changes.tags ? { tags: changes.tags, loaded } : {};
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Manage tags"
      backPath={lambdaPaths.function(functionName, 'configure', 'tags')}
      mutation={mutation}
      getInput={getInput}
    >
      <Container
        header={
          <Header
            variant="h2"
            description="Use tags to organize your functions and to control access to them."
          >
            Tags
          </Header>
        }
      >
        <SpaceBetween size="l">
          <ReservedTags tags={tags} />
          <TagsEditor
            tags={drafts}
            onChange={setDrafts}
            keyErrors={isSubmitted ? keyErrors : undefined}
          />
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function ManageTagsPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunctionTags(functionName);
  return (
    <FormQueryState query={query} resourceLabel="tags">
      {(tags) => <TagsForm functionName={functionName} tags={tags} />}
    </FormQueryState>
  );
}
