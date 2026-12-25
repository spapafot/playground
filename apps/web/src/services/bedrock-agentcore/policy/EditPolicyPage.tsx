import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { ChangedAlert } from '../components/ChangedAlert';
import { updateFailure } from '../components/update-failure';
import { useRebasedForm } from '../components/use-rebased-form';
import { hasErrors } from '../tools/tools-format';
import {
  policyFormValues,
  rebasePolicyValues,
  toUpdatePolicyInput,
  validatePolicyChanges,
} from './policy-form';
import { POLICY_LIMITATION } from './policy-format';
import { policyPaths } from './policy-paths';
import { policyKeys, usePolicy, useUpdatePolicy } from './policy-queries';
import type { Policy } from './policy-types';
import { PolicyFormFields } from './PolicyFormFields';
import { PolicyNotFound } from './PolicyNotFound';

function EditPolicyForm({ policy }: { policy: Policy }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updatePolicy = useUpdatePolicy(policy.policyEngineId, policy.id);
  const { opened, values, change, replaced, reloadAfter } = useRebasedForm({
    queryKey: policyKeys.policy(policy.policyEngineId, policy.id),
    openedWith: policy,
    toValues: policyFormValues,
    rebase: rebasePolicyValues,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validatePolicyChanges(opened, values);
  const detailsPath = policyPaths.policy(policy.policyEngineId, policy.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    const input = toUpdatePolicyInput(opened, values);
    if (!input) {
      navigate(detailsPath);
      return;
    }
    updatePolicy.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Policy ${policy.name} updated.` });
        navigate(detailsPath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) notify(updateFailure(error, `policy ${policy.name}`));
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={POLICY_LIMITATION}>
            Edit {policy.name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updatePolicy.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <PolicyFormFields
            values={values}
            onChange={change}
            errors={hasSubmitted ? errors : null}
            isEdit
          />
          <ChangedAlert setting="The policy" replaced={replaced} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditPolicyPage() {
  const { policyEngineId = '', policyId = '' } = useParams();
  const query = usePolicy(policyEngineId, policyId);
  const policy = freshData(query);

  if (isNotFound(query.error)) {
    return <PolicyNotFound engineId={policyEngineId} policyId={policyId} />;
  }
  if (policy) return <EditPolicyForm policy={policy} />;
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="policy"
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text="Loading policy" />;
}
