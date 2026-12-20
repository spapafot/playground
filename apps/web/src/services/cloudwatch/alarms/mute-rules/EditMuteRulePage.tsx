import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { alarmPaths } from '../alarm-paths';
import { useMuteRule, useUpdateMuteRule } from '../alarms-queries';
import { muteRuleValuesFrom, toMuteRuleSettings, type MuteRuleValues } from './mute-rule-model';
import { MuteRuleForm } from './MuteRuleForm';

/** Edit a mute rule (built without a capture): the create form with the name kept. */
export function EditMuteRulePage() {
  const name = useParams().rule ?? '';
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const rule = useMuteRule(name);
  const updateMuteRule = useUpdateMuteRule();

  if (rule.isPending) return <LoadingState text="Loading mute rule" />;
  if (rule.error) {
    return isNotFound(rule.error) ? (
      <NotFoundState
        title="Mute rule not found"
        message={`The mute rule ${name} does not exist.`}
        backHref={alarmPaths.muteRules}
        backText="View all mute rules"
      />
    ) : (
      <ResourceErrorAlert
        error={rule.error}
        resourceLabel="mute rule"
        onRetry={() => void rule.refetch()}
      />
    );
  }

  function save(values: MuteRuleValues): void {
    updateMuteRule.mutate(
      { name, settings: toMuteRuleSettings(values) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated mute rule ${name}.` });
          navigate(alarmPaths.muteRule(name));
        },
        onError: (error) => reportError(error, `Failed to update mute rule ${name}`),
      },
    );
  }

  return (
    <MuteRuleForm
      mode="edit"
      initialValues={muteRuleValuesFrom(rule.data)}
      existingRules={[]}
      isSubmitting={updateMuteRule.isPending}
      onSubmit={save}
      onCancel={() => navigate(alarmPaths.muteRule(name))}
    />
  );
}
