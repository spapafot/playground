import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';

import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { CopyableValue } from '../../../components/CopyableValue';
import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges } from '../../../utils/edited-form';
import { EditableDescription } from '../components/EditableDescription';
import { usePanelNavigation, useUnsavedInput } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import { RuleHolderState } from '../panels/RuleHolderState';
import { wafApi } from '../waf-api';
import { SCOPE_LABELS } from '../waf-labels';
import { useWafSave, wafKeys } from '../waf-queries';
import type { RuleGroupDetail, RuleGroupSettings, WafKey } from '../waf-types';
import { DeleteRuleGroupDialog } from './DeleteRuleGroupDialog';
import {
  describeRuleGroupSettings,
  findRuleGroupSettingsErrors,
  hasRuleGroupErrors,
  toRuleGroupSettings,
  toRuleGroupSettingsDraft,
} from './rule-group-drafts';

function DetailsForm({ openedWith }: { openedWith: RuleGroupDetail }) {
  const { notify } = useNotifications();
  const { open } = usePanelNavigation();
  const form = useEditForm(
    wafKeys.detail('rule-groups', openedWith),
    openedWith,
    toRuleGroupSettingsDraft,
    { describe: describeRuleGroupSettings },
  );
  const { state: ruleGroup, opened, values, change } = form;
  const loaded = toRuleGroupSettings(ruleGroup);
  const save = useWafSave((settings: RuleGroupSettings) =>
    wafApi.changeRuleGroupSettings(openedWith, { ...settings, loaded }),
  );
  const [showErrors, setShowErrors] = useState(false);
  const isChanged = !isSameValue(opened, values);
  useUnsavedInput(isChanged);
  const errors = errorsOfChanges(findRuleGroupSettingsErrors(values), values, opened);
  const shownErrors = showErrors ? errors : {};

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (hasRuleGroupErrors(errors)) return;
    const { description, metricName } = values;
    save.mutate(
      { description: description.trim() || null, metricName },
      {
        onSuccess: () => {
          setShowErrors(false);
          form.continueAfterSave(values);
          notify({ type: 'success', content: `The details of ${ruleGroup.name} were saved.` });
        },
        onError: (error) => void form.reloadAfter(error),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <PanelBody
        error={saveFailure(save.error, 'Failed to save the details')}
        footer={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            isSubmitDisabled={!isChanged}
            onCancel={() => open()}
          />
        }
      >
        <Container header={<Header variant="h2">Rule group details</Header>}>
          <SpaceBetween size="m">
            <KeyValuePairs
              items={[
                {
                  label: 'Description',
                  value: (
                    <EditableDescription
                      value={values.description}
                      error={shownErrors.description}
                      onChange={(description) => change({ description })}
                    />
                  ),
                },
                {
                  label: 'Rule group ID',
                  value: <CopyableValue label="ID" value={ruleGroup.id} />,
                },
                { label: 'ARN', value: <CopyableValue label="ARN" value={ruleGroup.arn} /> },
                { label: 'Scope', value: SCOPE_LABELS[ruleGroup.scope] },
                {
                  label: 'Capacity',
                  value: `${ruleGroup.document.Capacity ?? 0} (can't be changed)`,
                },
              ]}
            />
            <FormField label="CloudWatch metric name" errorText={shownErrors.metricName}>
              <Input
                value={values.metricName}
                onChange={({ detail }) => change({ metricName: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </Container>
        {form.hasChanged && <ChangedFieldsAlert setting="The details" replaced={form.replaced} />}
      </PanelBody>
    </form>
  );
}

export function RuleGroupDetailsPanel({ ruleGroupKey }: { ruleGroupKey: WafKey }) {
  const { finishAndClose } = usePanelNavigation();
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <SpaceBetween size="s">
      <Button onClick={() => setIsDeleting(true)}>Delete</Button>
      <PanelBody back={{ text: ruleGroupKey.name }}>
        <RuleHolderState holder={{ kind: 'rule-groups', key: ruleGroupKey }} needsFreshState>
          {(ruleGroup) => <DetailsForm openedWith={ruleGroup} />}
        </RuleHolderState>
      </PanelBody>
      {isDeleting && (
        <DeleteRuleGroupDialog
          ruleGroup={ruleGroupKey}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={finishAndClose}
        />
      )}
    </SpaceBetween>
  );
}
