import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import { TagsContainer } from '../components/TagsContainer';
import {
  IDENTITY_NAME_CONSTRAINT,
  identityNameError,
  parseReturnUrls,
  returnUrlsError,
} from './identity-form';
import { identityPaths } from './identity-paths';
import { useCreateWorkloadIdentity } from './identity-queries';
import { ReturnUrlsField } from './ReturnUrlsField';

/** Built without a capture. */
export function CreateWorkloadIdentityPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createIdentity = useCreateWorkloadIdentity();
  const [name, setName] = useState('');
  const [returnUrls, setReturnUrls] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = { name: identityNameError(name), returnUrls: returnUrlsError(returnUrls) };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const hasTagErrors = validateTags(tags).some((error) => error !== null);
    if (errors.name || errors.returnUrls || hasTagErrors) return;
    createIdentity.mutate(
      { name, allowedReturnUrls: parseReturnUrls(returnUrls), tags: toTagMap(tags) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Workload identity ${name} created.` });
          navigate(identityPaths.workloadIdentity(name));
        },
        onError: (error) => reportError(error, 'Failed to create workload identity'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Give an agent that runs outside AgentCore an identity, so it can get tokens and API keys."
          >
            Create workload identity
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create workload identity"
            isSubmitting={createIdentity.isPending}
            onCancel={() => navigate(identityPaths.outboundAuth)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Workload identity details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={IDENTITY_NAME_CONSTRAINT}
                errorText={hasSubmitted ? errors.name : undefined}
              >
                <Input
                  value={name}
                  placeholder="Enter a name"
                  invalid={hasSubmitted && Boolean(errors.name)}
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <ReturnUrlsField
                value={returnUrls}
                onChange={setReturnUrls}
                errorText={hasSubmitted ? errors.returnUrls : undefined}
              />
            </SpaceBetween>
          </Container>
          <TagsContainer tags={tags} onChange={setTags} hasSubmitted={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
