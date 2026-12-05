import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ServiceRoleField } from '../components/ServiceRoleField';
import {
  resolveServiceRoleArn,
  serviceRoleError,
  suggestRoleName,
  type ServiceRoleChoice,
} from '../components/service-role';
import {
  knowledgeBaseNameConstraint,
  ROLE_NAME_PREFIX,
  validateDescription,
  validateResourceName,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useKnowledgeBase, useUpdateKnowledgeBase } from './knowledge-bases-queries';
import type { KnowledgeBase } from './knowledge-bases-types';
import { asApiError } from './submit-error';
import { isMissingResource } from '../bedrock-errors';

function EditKnowledgeBaseForm({ knowledgeBase }: { knowledgeBase: KnowledgeBase }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateKnowledgeBase = useUpdateKnowledgeBase();
  const [name, setName] = useState(knowledgeBase.name);
  const [description, setDescription] = useState(knowledgeBase.description ?? '');
  const [role, setRole] = useState<ServiceRoleChoice>({
    mode: 'existing',
    roleArn: knowledgeBase.roleArn,
  });
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = {
    name: validateResourceName(name),
    description: validateDescription(description),
    role: serviceRoleError(role),
  };
  const shown = hasSubmitted ? errors : null;
  const detailsPath = knowledgeBasesPaths.knowledgeBase(knowledgeBase.id);

  async function save(): Promise<void> {
    const roleArn = await resolveServiceRoleArn(role);
    if (role.mode === 'new') setRole({ mode: 'existing', roleArn });
    const updated = await updateKnowledgeBase.mutateAsync({
      knowledgeBaseId: knowledgeBase.id,
      input: { name, description, roleArn },
    });
    notify({ type: 'success', content: `Knowledge Base ${updated.name} updated.` });
    navigate(detailsPath);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((message) => message !== null)) return;
    setIsSubmitting(true);
    save()
      .catch((error: unknown) => reportError(asApiError(error), 'Failed to update Knowledge Base'))
      .finally(() => setIsSubmitting(false));
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit Knowledge Base</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={isSubmitting}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <Container header={<Header variant="h2">KB details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="KB name"
              constraintText={knowledgeBaseNameConstraint(name)}
              errorText={shown?.name}
            >
              <Input
                value={name}
                placeholder="Enter name"
                invalid={Boolean(shown?.name)}
                onChange={({ detail }) => setName(detail.value)}
              />
            </FormField>
            <FormField
              label={
                <>
                  KB description - <i>optional</i>
                </>
              }
              constraintText="The description can have up to 200 characters."
              errorText={shown?.description}
            >
              <Textarea
                value={description}
                ariaLabel="KB description"
                placeholder="Enter description"
                onChange={({ detail }) => setDescription(detail.value)}
              />
            </FormField>
            <FormField
              label="IAM permissions"
              description="Choose the service role Amazon Bedrock assumes to read your data sources."
            >
              <ServiceRoleField
                value={role}
                onChange={setRole}
                defaultRoleName={defaultRoleName}
                errorText={shown?.role}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Edit Knowledge Base, built without a capture: UpdateKnowledgeBase's name, description, role. */
export function EditKnowledgeBasePage() {
  const { knowledgeBaseId = '' } = useParams();
  const { data: knowledgeBase, error, isPending, refetch } = useKnowledgeBase(knowledgeBaseId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Knowledge Base not found"
        message={`No Knowledge Base has the ID ${knowledgeBaseId}.`}
        backHref={knowledgeBasesPaths.list}
        backText="View Knowledge Bases (KB)"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="Knowledge Base"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending || !knowledgeBase) return <LoadingState text="Loading Knowledge Base" />;
  return <EditKnowledgeBaseForm knowledgeBase={knowledgeBase} />;
}
