import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { NameAndDescriptionFields } from '../components/NameAndDescriptionFields';
import { TagsContainer } from '../components/TagsContainer';
import {
  DESCRIPTION_CONSTRAINT,
  descriptionError,
  NAME_CONSTRAINT,
  nameError,
  toCreatePolicyEngineInput,
} from './policy-form';
import { POLICY_LIMITATION } from './policy-format';
import { policyPaths } from './policy-paths';
import { useCreatePolicyEngine } from './policy-queries';

/** Built without a capture. */
export function CreatePolicyEnginePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createEngine = useCreatePolicyEngine();
  const [values, setValues] = useState({ name: '', description: '' });
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = {
    name: nameError(values.name),
    description: descriptionError(values.description),
  };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if ([errors.name, errors.description, ...validateTags(tags)].some(Boolean)) return;
    createEngine.mutate(toCreatePolicyEngineInput(values, tags), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Policy engine ${name} is being created.` });
        navigate(policyPaths.engine(id));
      },
      onError: (error) => reportError(error, 'Failed to create policy engine'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={POLICY_LIMITATION}>
            Create policy engine
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create policy engine"
            isSubmitting={createEngine.isPending}
            onCancel={() => navigate(policyPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Policy engine details</Header>}>
            <NameAndDescriptionFields
              values={values}
              onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
              errors={hasSubmitted ? errors : null}
              nameConstraint={NAME_CONSTRAINT}
              descriptionConstraint={DESCRIPTION_CONSTRAINT}
            />
          </Container>
          <TagsContainer tags={tags} onChange={setTags} hasSubmitted={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
