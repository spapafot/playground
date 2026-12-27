import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  describeSwitchedLimits,
  hasUsagePlanErrors,
  usagePlanChanges,
  type UsagePlanFormErrors,
  type UsagePlanFormValues,
  usagePlanToValues,
  validateUsagePlan,
} from './usage-plan-form-model';
import { UsagePlanFields } from './UsagePlanFields';
import { UsagePlanNotFound } from './UsagePlanNotFound';
import { usagePlanKeys, useUpdateUsagePlan, useUsagePlan } from './usage-plans-queries';
import type { UsagePlan } from './usage-plans-types';

/** `plan` is as it was when the form was opened. */
function EditUsagePlanForm({ plan }: { plan: UsagePlan }) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-usage-plans-edit-usage-plan-form');
  const update = useUpdateUsagePlan(plan.id);
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(usagePlanKeys.detail(plan.id), plan);
  const [values, setValues] = useState<UsagePlanFormValues>(() => usagePlanToValues(plan));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateUsagePlan(values);
  const shownErrors: UsagePlanFormErrors = hasSubmitted ? errors : { apiStages: [], tags: [] };
  const planPath = apigatewayPaths.usagePlan(plan.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasUsagePlanErrors(errors)) return;
    const changes = usagePlanChanges(plan, values, stored);
    if (!changes) {
      navigate(planPath);
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated usage plan ${values.name.trim()}.`);
        navigate(planPath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) {
          flash.reportFailure(error, `Failed to update usage plan ${plan.name}`);
        }
      },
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
          {hasChanged && (
            <ChangedElsewhereAlert setting={`Usage plan ${plan.name}`}>
              {describeSwitchedLimits(plan, stored)} Saving again puts your changes in place of
              that.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: the plan's details, throttling and quota. */
export function EditUsagePlanPage() {
  const usagePlanId = useParams().usagePlanId ?? '';
  const query = useUsagePlan(usagePlanId);
  const { error, refetch } = query;
  const openedWith = freshData(query);
  // A later read that fails leaves the form and what the user typed
  if (openedWith) {
    return (
      <OpenedForm openedWith={openedWith}>{(plan) => <EditUsagePlanForm plan={plan} />}</OpenedForm>
    );
  }
  if (isNotFound(error)) return <UsagePlanNotFound usagePlanId={usagePlanId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="usage plan" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading usage plan" />;
}
