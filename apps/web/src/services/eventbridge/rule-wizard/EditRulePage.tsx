import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths, STEP_QUERY_PARAMETER } from '../eventbridge-paths';
import { useRule, useUpdateRule } from '../eventbridge-queries';
import type { RuleDetail } from '../eventbridge-types';
import {
  buildRuleInput,
  type RuleWizardValues,
  STEP_INDEX,
  valuesFromRule,
} from './rule-wizard-model';
import { RuleWizard } from './RuleWizard';
import { useSampleEventContext } from './sample-event-context';

/** The step query parameter is 1-based, as the wizard shows it; anything else opens step 1. */
function toStepIndex(stepText: string | null): number {
  const stepNumber = Number(stepText);
  if (!Number.isInteger(stepNumber)) return STEP_INDEX.ruleDetail;
  return Math.min(Math.max(stepNumber - 1, STEP_INDEX.ruleDetail), STEP_INDEX.review);
}

function EditRuleWizard({
  rule,
  initialStepIndex,
}: {
  rule: RuleDetail;
  initialStepIndex: number;
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateRule = useUpdateRule(rule.eventBusName, rule.name);
  const sampleEventContext = useSampleEventContext();
  // Read once: a refetch after saving must not reset what the user is editing
  const [initialValues] = useState(() => valuesFromRule(rule, sampleEventContext));
  const rulePath = eventbridgePaths.rule(rule.eventBusName, rule.name);

  function submit(values: RuleWizardValues): void {
    updateRule.mutate(buildRuleInput(values), {
      onSuccess: () => {
        notify({ type: 'success', content: `Rule ${rule.name} was updated successfully.` });
        navigate(rulePath);
      },
      onError: (error) => reportError(error, 'Failed to update rule'),
    });
  }

  return (
    <RuleWizard
      mode="edit"
      initialValues={initialValues}
      initialStepIndex={initialStepIndex}
      accountId={sampleEventContext.accountId}
      isSubmitting={updateRule.isPending}
      onSubmit={submit}
      onCancel={() => navigate(rulePath)}
    />
  );
}

export function EditRulePage() {
  const { bus: eventBusName = '', rule: ruleName = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { data: rule, error, isPending, refetch } = useRule(eventBusName, ruleName);

  if (isPending) {
    return <LoadingState text="Loading rule" />;
  }
  if (error && isNotFound(error)) {
    return (
      <NotFoundState
        title="Rule not found"
        message={`Rule ${ruleName} doesn't exist on event bus ${eventBusName}.`}
        backHref={eventbridgePaths.rulesOf(eventBusName)}
        backText="Rules"
      />
    );
  }
  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="rule" onRetry={() => void refetch()} />;
  }
  return (
    <EditRuleWizard
      rule={rule}
      initialStepIndex={toStepIndex(searchParams.get(STEP_QUERY_PARAMETER))}
    />
  );
}
