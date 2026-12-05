import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { safeguardsPaths } from '../safeguards-paths';
import { usePolicy, useUpdatePolicy } from '../safeguards-queries';
import type { Policy } from '../safeguards-types';
import { validatePolicyDescription, validatePolicyName } from './policy-form';
import { isMissingResource } from '../../bedrock-errors';

function EditPolicyForm({ policy }: { policy: Policy }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updatePolicy = useUpdatePolicy(policy.id);
  const [name, setName] = useState(policy.name);
  const [description, setDescription] = useState(policy.description ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const detailsPath = safeguardsPaths.policy(policy.id);
  const nameError = hasSubmitted ? validatePolicyName(name) : undefined;
  const descriptionError = hasSubmitted ? validatePolicyDescription(description) : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validatePolicyName(name) || validatePolicyDescription(description)) return;
    updatePolicy.mutate(
      { name: name.trim(), description: description.trim() || undefined },
      {
        onSuccess: (updated) => {
          notify({ type: 'success', content: `Policy ${updated.name} updated.` });
          navigate(detailsPath);
        },
        onError: (error) => reportError(error, 'Failed to update policy'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit policy</Header>}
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
              errorText={nameError}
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
              constraintText="The description can have up to 1024 characters. An empty description keeps the current one."
              errorText={descriptionError}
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
  const { data: policy, error, isPending, refetch } = usePolicy(policyId);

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
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading policy" />;
  return <EditPolicyForm policy={policy} />;
}
