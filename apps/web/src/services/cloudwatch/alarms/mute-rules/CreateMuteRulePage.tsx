import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { alarmPaths } from '../alarm-paths';
import { useCreateMuteRule, useMuteRules } from '../alarms-queries';
import type { MuteRuleSummary } from '../alarms-types';
import {
  createMuteRuleValues,
  toCreateMuteRuleInput,
  type MuteRuleValues,
} from './mute-rule-model';
import { MuteRuleForm } from './MuteRuleForm';

const HTTP_CONFLICT = 409;

function takenRule(name: string): MuteRuleSummary {
  return {
    name,
    arn: '',
    status: null,
    muteType: null,
    expireDate: null,
    lastUpdatedTimestamp: null,
  };
}

/** Create mute rule (built without a capture, from the PutAlarmMuteRule settings). */
export function CreateMuteRulePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const muteRules = useMuteRules();
  const createMuteRule = useCreateMuteRule();
  const [values, setValues] = useState<MuteRuleValues>(createMuteRuleValues);
  const [refusedNames, setRefusedNames] = useState<string[]>([]);
  const existingRules = useMemo(
    () => [...(muteRules.data ?? []), ...refusedNames.map(takenRule)],
    [muteRules.data, refusedNames],
  );

  function create(): void {
    const input = toCreateMuteRuleInput(values);
    createMuteRule.mutate(input, {
      onSuccess: (rule) => {
        notify({ type: 'success', content: `Successfully created mute rule ${rule.name}.` });
        navigate(alarmPaths.muteRule(rule.name));
      },
      onError: (error: ApiError) => {
        // A rule created meanwhile: the name field says so on the next validation
        if (error.status === HTTP_CONFLICT) {
          setRefusedNames((current) => [...current, input.name]);
          return;
        }
        reportError(error, `Failed to create mute rule ${input.name}`);
      },
    });
  }

  return (
    <MuteRuleForm
      mode="create"
      values={values}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      existingRules={existingRules}
      isSubmitting={createMuteRule.isPending}
      onSubmit={create}
      onCancel={() => navigate(alarmPaths.muteRules)}
    />
  );
}
