import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { hasErrors } from '../tools/tools-format';
import {
  EMPTY_POLICY_FORM,
  type PolicyFormValues,
  toCreatePolicyInput,
  validatePolicyForm,
} from './policy-form';
import { POLICY_LIMITATION } from './policy-format';
import { policyPaths } from './policy-paths';
import { useCreatePolicy } from './policy-queries';
import { PolicyFormFields } from './PolicyFormFields';

/** Built without a capture. */
export function CreatePolicyPage() {
  const { policyEngineId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createPolicy = useCreatePolicy(policyEngineId);
  const [values, setValues] = useState<PolicyFormValues>(EMPTY_POLICY_FORM);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validatePolicyForm(values);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    createPolicy.mutate(toCreatePolicyInput(values), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Policy ${name} is being created.` });
        navigate(policyPaths.policy(policyEngineId, id));
      },
      onError: (error) => reportError(error, 'Failed to create policy'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={POLICY_LIMITATION}>
            Create policy
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create policy"
            isSubmitting={createPolicy.isPending}
            onCancel={() => navigate(policyPaths.engine(policyEngineId))}
          />
        }
      >
        <PolicyFormFields
          values={values}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          errors={hasSubmitted ? errors : null}
        />
      </Form>
    </form>
  );
}
