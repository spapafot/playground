import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import {
  buildUsagePlanSettings,
  hasUsagePlanErrors,
  type UsagePlanFormErrors,
  type UsagePlanFormValues,
  usagePlanToValues,
  validateUsagePlan,
} from './usage-plan-form-model';
import { UsagePlanFields } from './UsagePlanFields';
import { UsagePlanNotFound } from './UsagePlanNotFound';
import { useUpdateUsagePlan, useUsagePlan } from './usage-plans-queries';
import type { UsagePlan } from './usage-plans-types';

function EditUsagePlanForm({ plan }: { plan: UsagePlan }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const update = useUpdateUsagePlan(plan.id);
  const [values, setValues] = useState<UsagePlanFormValues>(() => usagePlanToValues(plan));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateUsagePlan(values);
  const shownErrors: UsagePlanFormErrors = hasSubmitted ? errors : { apiStages: [], tags: [] };
  const planPath = apigatewayPaths.usagePlan(plan.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasUsagePlanErrors(errors)) return;
    const input = buildUsagePlanSettings(values);
    update.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated usage plan ${input.name}.` });
        navigate(planPath);
      },
      onError: (error) => reportError(error, `Failed to update usage plan ${plan.name}`),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit usage plan {plan.name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={update.isPending}
            onCancel={() => navigate(planPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <UsagePlanFields
            values={values}
            errors={shownErrors}
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: the plan's details, throttling and quota. */
export function EditUsagePlanPage() {
  const usagePlanId = useParams().usagePlanId ?? '';
  const { data: plan, error, isPending, refetch } = useUsagePlan(usagePlanId);
  if (isNotFound(error)) return <UsagePlanNotFound usagePlanId={usagePlanId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="usage plan" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading usage plan" />;
  return <EditUsagePlanForm plan={plan} />;
}
