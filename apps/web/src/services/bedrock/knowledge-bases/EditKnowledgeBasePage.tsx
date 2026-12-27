import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { saveWithServiceRole } from '../../../components/save-with-service-role';
import {
  serviceRoleError,
  suggestRoleName,
  type ServiceRoleChoice,
} from '../../../components/service-role';
import { useNotifications } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { isMissingResource } from '../bedrock-errors';
import { BEDROCK_SERVICE_ID } from '../components/bedrock-service-ids';
import { ServiceRoleField } from '../components/ServiceRoleField';
import {
  knowledgeBaseNameConstraint,
  ROLE_NAME_PREFIX,
  validateDescription,
  validateResourceName,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useKnowledgeBase, useUpdateKnowledgeBase } from './knowledge-bases-queries';
import type { KnowledgeBase } from './knowledge-bases-types';
import { withCollectionHint } from './vector/open-search-store';

function EditKnowledgeBaseForm({ knowledgeBase }: { knowledgeBase: KnowledgeBase }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateKnowledgeBase = useUpdateKnowledgeBase();
  // Kept from the start: a background refetch must not make a change from elsewhere look like the
  // user's own
  const [opened] = useState({
    name: knowledgeBase.name,
    description: knowledgeBase.description ?? '',
    roleArn: knowledgeBase.roleArn ?? '',
  });
  const [name, setName] = useState(opened.name);
  const [description, setDescription] = useState(opened.description);
  const [role, setRole] = useState<ServiceRoleChoice>({
    mode: 'existing',
    roleArn: opened.roleArn,
  });
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isSameRole = role.mode === 'existing' && role.roleArn === opened.roleArn;
  // A stored value that the form would refuse must not block the other changes
  const errors = {
    name: name === opened.name ? null : validateResourceName(name),
    description: description === opened.description ? null : validateDescription(description),
    role: isSameRole ? null : serviceRoleError(role),
  };
  const shown = hasSubmitted ? errors : null;
  const detailsPath = knowledgeBasesPaths.knowledgeBase(knowledgeBase.id);

  const collectionArn = knowledgeBase.vectorStore?.collectionArn;

  const saving = useMutation<KnowledgeBase, ApiError>({
    mutationFn: () => {
      const save = (roleArn: string) =>
        updateKnowledgeBase.mutateAsync({
          knowledgeBaseId: knowledgeBase.id,
          input: changedFields(opened, { name, description, roleArn }),
        });
      return isSameRole
        ? save(opened.roleArn)
        : saveWithServiceRole(role, BEDROCK_SERVICE_ID, save, {
            details: collectionArn ? { collectionArn } : {},
          });
    },
  });

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((message) => message !== null)) return;
    if (isSameRole && name === opened.name && description === opened.description) {
      navigate(detailsPath);
      return;
    }
    saving.mutate(undefined, {
      onSuccess: (updated) => {
        notify({ type: 'success', content: `Knowledge Base ${updated.name} updated.` });
        navigate(detailsPath);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit Knowledge Base</Header>}
        errorText={withCollectionHint(saving.error?.message)}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={saving.isPending}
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
  const query = useKnowledgeBase(knowledgeBaseId);
  const { error, refetch } = query;
  const knowledgeBase = freshData(query);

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
  if (knowledgeBase) return <EditKnowledgeBaseForm knowledgeBase={knowledgeBase} />;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="Knowledge Base"
        onRetry={() => void refetch()}
      />
    );
  }
  return <LoadingState text="Loading Knowledge Base" />;
}
