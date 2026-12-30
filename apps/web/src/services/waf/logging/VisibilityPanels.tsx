import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode, useState } from 'react';

import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { FieldGroup } from '../components/FieldGroup';
import { usePanelNavigation, useUnsavedInput } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import { wafApi } from '../waf-api';
import { useWafSave, wafKeys } from '../waf-queries';
import type { SettingsEdit, VisibilitySettings, WafKey, WebAclDetail } from '../waf-types';
import { WebAclState } from '../web-acls/WebAclState';
import {
  describeVisibility,
  findMetricNameErrors,
  reapplyVisibility,
  ruleLabel,
  toVisibilityDraft,
  toVisibilityEdit,
} from './visibility-draft';

interface RuleFieldsProps {
  /** The name of the rule, or "Default action". */
  label: string;
  settings: VisibilitySettings;
  metricNameError: string | undefined;
  onChange: (changes: Partial<VisibilitySettings>) => void;
}

interface VisibilityPanelProps {
  /** What the messages call the settings, for example "sampled requests". */
  subject: string;
  title: string;
  description: string;
  renderRule: (props: RuleFieldsProps) => ReactNode;
}

function VisibilityForm({
  openedWith,
  subject,
  title,
  description,
  renderRule,
}: VisibilityPanelProps & { openedWith: WebAclDetail }) {
  const { notify } = useNotifications();
  const { open, finish } = usePanelNavigation();
  const save = useWafSave((edit: SettingsEdit) => wafApi.changeWebAclSettings(openedWith, edit));
  const form = useEditForm(wafKeys.detail('web-acls', openedWith), openedWith, toVisibilityDraft, {
    reapply: reapplyVisibility,
    describe: describeVisibility,
  });
  const { opened, values, change, reloadAfter } = form;
  const [showErrors, setShowErrors] = useState(false);
  const isChanged = !isSameValue(opened, values);
  useUnsavedInput(isChanged);
  const errors = findMetricNameErrors(opened, values);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (Object.values(errors).some(Boolean)) return;
    save.mutate(toVisibilityEdit(opened, values), {
      onSuccess: () => {
        notify({ type: 'success', content: `The ${subject} of ${openedWith.name} were saved.` });
        finish();
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <form onSubmit={submit}>
      <PanelBody
        error={saveFailure(save.error, `Failed to save the ${subject}`)}
        footer={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            isSubmitDisabled={!isChanged}
            onCancel={() => open()}
          />
        }
      >
        <Container
          header={
            <Header variant="h2" description={description}>
              {title}
            </Header>
          }
        >
          <SpaceBetween size="m">
            {Object.entries(values).map(([name, settings]) => (
              <div key={name}>
                {renderRule({
                  label: ruleLabel(name),
                  settings,
                  metricNameError: showErrors ? errors[name] : undefined,
                  onChange: (changes) => change({ [name]: { ...settings, ...changes } }),
                })}
              </div>
            ))}
          </SpaceBetween>
        </Container>
        {form.hasChanged && (
          <ChangedFieldsAlert setting={`The ${subject}`} replaced={form.replaced} />
        )}
      </PanelBody>
    </form>
  );
}

function VisibilityPanel({ webAclKey, ...props }: VisibilityPanelProps & { webAclKey: WafKey }) {
  return (
    <WebAclState webAclKey={webAclKey} needsFreshState>
      {(webAcl) => <VisibilityForm {...props} openedWith={webAcl} />}
    </WebAclState>
  );
}

function SampledRequestsField({ label, settings, onChange }: RuleFieldsProps) {
  return (
    <Checkbox
      checked={settings.sampledRequests}
      onChange={({ detail }) => onChange({ sampledRequests: detail.checked })}
    >
      {label}
    </Checkbox>
  );
}

function MetricFields({ label, settings, metricNameError, onChange }: RuleFieldsProps) {
  return (
    <FieldGroup label={label}>
      <SpaceBetween size="xs">
        <Checkbox
          checked={settings.cloudWatchMetrics}
          onChange={({ detail }) => onChange({ cloudWatchMetrics: detail.checked })}
        >
          Enable CloudWatch metrics
        </Checkbox>
        <FormField label="Metric name" errorText={metricNameError}>
          <Input
            value={settings.metricName}
            onChange={({ detail }) => onChange({ metricName: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </FieldGroup>
  );
}

export function SampledRequestsPanel({ webAclKey }: { webAclKey: WafKey }) {
  return (
    <VisibilityPanel
      webAclKey={webAclKey}
      subject="sampled requests"
      title="Sampled requests"
      description="Choose the rules whose requests you want to see. The default action stands for the requests that no rule decides about."
      renderRule={(props) => <SampledRequestsField {...props} />}
    />
  );
}

export function MetricsPanel({ webAclKey }: { webAclKey: WafKey }) {
  return (
    <VisibilityPanel
      webAclKey={webAclKey}
      subject="CloudWatch metrics"
      title="CloudWatch metrics"
      description="After a new metric name, the counts until now stay under the old one, and the dashboard shows only those of the new one."
      renderRule={(props) => <MetricFields {...props} />}
    />
  );
}
