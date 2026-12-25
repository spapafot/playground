import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import { alarmPaths } from '../alarm-paths';
import { alarmsQueryKeys, useMuteRule, useUpdateMuteRule } from '../alarms-queries';
import type { MuteRuleDetail } from '../alarms-types';
import {
  buildMuteRuleEdit,
  describeMuteRule,
  muteRuleValuesFrom,
  reapplyMuteRuleEdits,
} from './mute-rule-model';
import { MuteRuleForm } from './MuteRuleForm';

/** Edit a mute rule (built without a capture): the create form with the name kept. */
export function EditMuteRulePage() {
  const name = useParams().rule ?? '';
  const rule = useMuteRule(name);
  const openedWith = freshData(rule);

  if (openedWith) return <EditMuteRuleForm rule={openedWith} />;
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

  return <LoadingState text="Loading mute rule" />;
}

function EditMuteRuleForm({ rule }: { rule: MuteRuleDetail }) {
  const { name } = rule;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateMuteRule = useUpdateMuteRule(name);
  // Only what differs from the rule as it was opened is saved
  const { state, opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    alarmsQueryKeys.muteRule(name),
    rule,
    muteRuleValuesFrom,
    { reapply: reapplyMuteRuleEdits, describe: describeMuteRule },
  );

  function save(): void {
    const edit = buildMuteRuleEdit(values, opened, state);
    if (isSameValue(edit.settings, edit.loaded)) {
      navigate(alarmPaths.muteRule(name));
      return;
    }
    updateMuteRule.mutate(edit, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated mute rule ${name}.` });
        navigate(alarmPaths.muteRule(name));
      },
      onError: (error) => {
        if (reloadAfter(error)) return;
        reportError(error, `Failed to update mute rule ${name}`);
      },
    });
  }

  return (
    <MuteRuleForm
      values={values}
      opened={opened}
      onChange={change}
      existingRules={[]}
      isSubmitting={updateMuteRule.isPending}
      notice={hasChanged && <ChangedFieldsAlert setting="The mute rule" replaced={replaced} />}
      onSubmit={save}
      onCancel={() => navigate(alarmPaths.muteRule(name))}
    />
  );
}
