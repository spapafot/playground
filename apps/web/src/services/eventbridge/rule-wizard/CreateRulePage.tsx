import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  BUS_QUERY_PARAMETER,
  DEFAULT_EVENT_BUS_NAME,
  eventbridgePaths,
} from '../eventbridge-paths';
import { useCreateRule } from '../eventbridge-queries';
import {
  buildCreateRuleInput,
  createDefaultValues,
  type RuleWizardValues,
} from './rule-wizard-model';
import { type RejectedName, RuleWizard } from './RuleWizard';
import { useSampleEventContext } from './sample-event-context';

const HTTP_CONFLICT = 409;

export function CreateRulePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRule = useCreateRule();
  const sampleEventContext = useSampleEventContext();
  const startEventBusName = searchParams.get(BUS_QUERY_PARAMETER) || DEFAULT_EVENT_BUS_NAME;
  const [initialValues] = useState(() =>
    createDefaultValues(startEventBusName, sampleEventContext),
  );
  const [rejectedName, setRejectedName] = useState<RejectedName | null>(null);

  function submit(values: RuleWizardValues): void {
    const input = buildCreateRuleInput(values);
    const { eventBusName } = values;
    createRule.mutate(
      { eventBusName, input },
      {
        onSuccess: ({ targetError }) => {
          if (targetError) {
            notify({
              type: 'error',
              content: `Rule ${input.name} was created, but its targets couldn't be added: ${targetError}`,
            });
          } else {
            notify({ type: 'success', content: `Rule ${input.name} was created successfully.` });
          }
          navigate(eventbridgePaths.rule(eventBusName, input.name));
        },
        onError: (error) => {
          if (error.status === HTTP_CONFLICT) {
            setRejectedName({ name: input.name, message: error.message });
            return;
          }
          reportError(error, 'Failed to create rule');
        },
      },
    );
  }

  return (
    <RuleWizard
      mode="create"
      initialValues={initialValues}
      accountId={sampleEventContext.accountId}
      isSubmitting={createRule.isPending}
      rejectedName={rejectedName}
      onSubmit={submit}
      onCancel={() => navigate(eventbridgePaths.rulesOf(startEventBusName))}
    />
  );
}
