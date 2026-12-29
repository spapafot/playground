import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { PanelFormActions } from '../components/PanelFormActions';
import { usePanelNavigation, useUnsavedInput } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import { wafApi } from '../waf-api';
import { SCOPE_LABELS } from '../waf-labels';
import { useWafSave } from '../waf-queries';
import {
  EMPTY_RULE_GROUP_DRAFT,
  findNewRuleGroupErrors,
  hasRuleGroupErrors,
  type NewRuleGroupDraft,
  toRuleGroupInput,
} from './rule-group-drafts';

const NAME_CONSTRAINT =
  'The name must have 1-128 characters. Valid characters: A-Z, a-z, 0-9, hyphen (-), and underscore (_).';

/** The form for a new rule group. Its rules follow in the panel that opens after the save. */
export function CreateRuleGroupPanel() {
  const { notify } = useNotifications();
  const { open, finishCreation } = usePanelNavigation();
  const creation = useWafSave(wafApi.createRuleGroup);
  const [draft, setDraft] = useState(EMPTY_RULE_GROUP_DRAFT);
  const [showErrors, setShowErrors] = useState(false);
  useUnsavedInput(!isSameValue(draft, EMPTY_RULE_GROUP_DRAFT));
  const errors = findNewRuleGroupErrors(draft);
  const shownErrors = showErrors ? errors : {};
  const change = (changes: Partial<NewRuleGroupDraft>) => setDraft({ ...draft, ...changes });

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (hasRuleGroupErrors(errors)) return;
    creation.mutate(toRuleGroupInput(draft), {
      onSuccess: (ruleGroup) => {
        const { scope, name, id } = ruleGroup;
        notify({ type: 'success', content: `Rule group ${name} was created. Now add its rules.` });
        finishCreation({ key: { scope, name, id }, panel: 'rules' });
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <PanelBody
        error={dialogFailure(creation.error, 'Failed to create the rule group')}
        footer={
          <PanelFormActions
            submitLabel="Save"
            isSubmitting={creation.isPending}
            onCancel={() => open()}
          />
        }
      >
        <Container>
          <SpaceBetween size="l">
            <FormField
              label="Rule group name"
              constraintText={NAME_CONSTRAINT}
              errorText={shownErrors.name}
            >
              <Input
                value={draft.name}
                placeholder="Enter rule group name"
                ariaRequired
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
            <FormField label="Scope">
              <RadioGroup
                value={draft.scope}
                items={[
                  { value: 'REGIONAL', label: SCOPE_LABELS.REGIONAL },
                  { value: 'CLOUDFRONT', label: SCOPE_LABELS.CLOUDFRONT },
                ]}
                onChange={({ detail }) =>
                  change({ scope: detail.value === 'CLOUDFRONT' ? 'CLOUDFRONT' : 'REGIONAL' })
                }
              />
            </FormField>
            <FormField
              label="CloudWatch metric name"
              constraintText={NAME_CONSTRAINT}
              errorText={shownErrors.metricName}
            >
              <Input
                value={draft.metricName ?? draft.name}
                onChange={({ detail }) => change({ metricName: detail.value })}
              />
            </FormField>
            <FormField
              label={
                <>
                  Description - <i>optional</i>
                </>
              }
              constraintText="The description can have up to 256 characters."
              errorText={shownErrors.description}
            >
              <Textarea
                value={draft.description}
                onChange={({ detail }) => change({ description: detail.value })}
              />
            </FormField>
            <FormField
              label="Capacity"
              description="Set the capacity for your rule group. You can't modify the capacity after you create the rule group."
              constraintText="Capacity must be 1-5000. All rules that you add later have to fit in it."
              errorText={shownErrors.capacity}
            >
              <Input
                type="number"
                value={draft.capacity}
                onChange={({ detail }) => change({ capacity: detail.value })}
              />
            </FormField>
            <div>
              <Box variant="h3">Rules</Box>
              <Box color="text-body-secondary">You add the rules after the group was saved.</Box>
            </div>
          </SpaceBetween>
        </Container>
      </PanelBody>
    </form>
  );
}
