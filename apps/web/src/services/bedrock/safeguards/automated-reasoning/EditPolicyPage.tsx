import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../../api/fresh-data';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { changedFields } from '../../../../utils/changed-fields';
import { isMissingResource } from '../../bedrock-errors';
import { safeguardsPaths } from '../safeguards-paths';
import { usePolicy, useUpdatePolicy } from '../safeguards-queries';
import type { Policy } from '../safeguards-types';
import { validatePolicyDescription, validatePolicyName } from './policy-form';

function EditPolicyForm({ policy }: { policy: Policy }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updatePolicy = useUpdatePolicy(policy.id);
  // Kept from the start: a background refetch must not make a change from elsewhere look like the
  // user's own
  const [opened] = useState({ name: policy.name, description: policy.description ?? '' });
  const [name, setName] = useState(opened.name);
  const [description, setDescription] = useState(opened.description);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const detailsPath = safeguardsPaths.policy(policy.id);
  const changes = changedFields(opened, { name, description });
  // A stored value that the form would refuse must not block the other change
  const errors = {
    name: changes.name === undefined ? undefined : validatePolicyName(name),
    description: changes.description === undefined ? undefined : changedDescriptionError(),
  };

  function changedDescriptionError(): string | undefined {
    if (!description.trim()) return 'Enter a description. A policy keeps one once it has one.';
    return validatePolicyDescription(description);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (errors.name || errors.description) return;
    if (Object.keys(changes).length === 0) {
      navigate(detailsPath);
      return;
    }
    updatePolicy.mutate(
      { name: changes.name?.trim(), description: changes.description?.trim() },
      {
        onSuccess: (updated) => {
          notify({ type: 'success', content: `Policy ${updated.name} updated.` });
          navigate(detailsPath);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit policy</Header>}
        errorText={updatePolicy.error?.message}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updatePolicy.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Policy details</Header>}>
          <SpaceBetween size="l">
            <FormField
              stretch
              label="Name"
              constraintText="Valid characters are a-z, A-Z, 0-9, _ (underscore), - (hyphen) and space. The name can have up to 256 characters."
              errorText={hasSubmitted && errors.name}
            >
              <Input
                value={name}
                placeholder="My policy"
                onChange={({ detail }) => setName(detail.value)}
              />
            </FormField>
            <FormField
              stretch
              label={
                <>
                  Description - <i>optional</i>
                </>
              }
              constraintText="The description can have up to 1024 characters."
              errorText={hasSubmitted && errors.description}
            >
              <Textarea
                value={description}
                placeholder="For HR professionals about US Tax code."
                onChange={({ detail }) => setDescription(detail.value)}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture: the policy's name and description (UpdateAutomatedReasoningPolicy). */
export function EditPolicyPage() {
  const { policyId = '' } = useParams();
  const query = usePolicy(policyId);
  const { error, refetch } = query;
  const policy = freshData(query);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Policy not found"
        message={`No Automated Reasoning policy has the ID ${policyId}.`}
        backHref={safeguardsPaths.policies}
        backText="View policies"
      />
    );
  }
  if (policy) return <EditPolicyForm policy={policy} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading policy" />;
}
