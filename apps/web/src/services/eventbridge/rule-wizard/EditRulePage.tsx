import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { eventbridgePaths, STEP_QUERY_PARAMETER } from '../eventbridge-paths';
import { eventbridgeKeys, useRule, useUpdateRule } from '../eventbridge-queries';
import type { RuleDetail } from '../eventbridge-types';
import { targetNotes } from './rule-target-model';
import {
  buildRuleEdit,
  describeRule,
  reapplyRuleEdits,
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
  const form = useEditForm(
    eventbridgeKeys.rule(rule.eventBusName, rule.name),
    rule,
    (current) => valuesFromRule(current, sampleEventContext),
    { reapply: reapplyRuleEdits, describe: describeRule },
  );
  const { state, opened, firstOpened, values, hasChanged, replaced, reloadAfter } = form;
  const rulePath = eventbridgePaths.rule(rule.eventBusName, rule.name);

  function submit(submitted: RuleWizardValues): void {
    const edit = buildRuleEdit(submitted, opened, state);
    if (isSameValue(edit.input, edit.loaded)) {
      navigate(rulePath);
      return;
    }
    updateRule.mutate(edit, {
      onSuccess: () => {
        notify({ type: 'success', content: `Rule ${rule.name} was updated successfully.` });
        navigate(rulePath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to update rule');
      },
    });
  }

  return (
    <RuleWizard
      mode="edit"
      values={values}
      onChange={form.change}
      opened={opened}
      initialStepIndex={initialStepIndex}
      storedTags={state.tags}
      isSubmitting={updateRule.isPending}
      notice={
        hasChanged && (
          <ChangedFieldsAlert
            setting="The rule"
            replaced={replaced}
            notes={targetNotes(firstOpened.targets, opened.targets, values.targets)}
          />
        )
      }
      onSubmit={submit}
      onCancel={() => navigate(rulePath)}
    />
  );
}

export function EditRulePage() {
  const { bus: eventBusName = '', rule: ruleName = '' } = useParams();
  const [searchParams] = useSearchParams();
  const query = useRule(eventBusName, ruleName);
  const { error, refetch } = query;
  const rule = freshData(query);

  // First, so that a failed refresh doesn't take the form away
  if (rule) {
    return (
      <EditRuleWizard
        rule={rule}
        initialStepIndex={toStepIndex(searchParams.get(STEP_QUERY_PARAMETER))}
      />
    );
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
  return <LoadingState text="Loading rule" />;
}
