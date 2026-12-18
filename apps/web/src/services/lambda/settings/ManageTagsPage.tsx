import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { TagsEditor } from '../../../components/TagsEditor';
import { fromTagMap, toTagMap } from '../../../utils/tags';
import { validateLambdaTags } from '../lambda-tags';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { QueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { useFunctionTags, useSetFunctionTags, type TagMap } from './function-tags-api';

function TagsForm({ functionName, tags }: { functionName: string; tags: TagMap }) {
  const mutation = useSetFunctionTags(functionName);
  const [drafts, setDrafts] = useState(fromTagMap(tags));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const keyErrors = validateLambdaTags(drafts);

  function getInput(): TagMap | undefined {
    setIsSubmitted(true);
    return keyErrors.every((error) => error === null) ? toTagMap(drafts) : undefined;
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
        <TagsEditor
          tags={drafts}
          onChange={setDrafts}
          keyErrors={isSubmitted ? keyErrors : undefined}
        />
      </Container>
    </EditFunctionForm>
  );
}

export function ManageTagsPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunctionTags(functionName);
  return (
    <QueryState query={query} resourceLabel="tags">
      {(tags) => <TagsForm functionName={functionName} tags={tags} />}
    </QueryState>
  );
}
