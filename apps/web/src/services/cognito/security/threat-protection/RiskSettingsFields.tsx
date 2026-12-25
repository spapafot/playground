import SpaceBetween from '@cloudscape-design/components/space-between';

import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { AdaptiveAuthenticationFields } from './AdaptiveAuthenticationFields';
import { CompromisedCredentialsFields } from './CompromisedCredentialsFields';
import { IpExceptionsFields } from './IpExceptionsFields';
import type { RiskSettingsFormValue } from './risk-settings-form';
import { SETTING_LABELS } from './threat-protection-format';
import type { RiskSettingsForm } from './use-risk-settings-form';

interface RiskSettingsFieldsProps {
  form: RiskSettingsForm;
  /** False until the first attempt to save. */
  showErrors: boolean;
}

/** The names of the settings that the next save puts back. */
function changedSettingNames({ changes }: RiskSettingsForm): string {
  const names = Object.keys(SETTING_LABELS) as (keyof typeof SETTING_LABELS)[];
  return names
    .filter((name) => changes?.[name] !== undefined)
    .map((name) => SETTING_LABELS[name])
    .join(', ');
}

/** The risk responses of a user pool, or of one app client. */
export function RiskSettingsFields({ form, showErrors }: RiskSettingsFieldsProps) {
  const { value, setValue } = form;
  const errors = showErrors ? form.errors : undefined;
  const change = (fields: Partial<RiskSettingsFormValue>) => setValue({ ...value, ...fields });
  return (
    <SpaceBetween size="l">
      <CompromisedCredentialsFields
        value={value.compromisedCredentials}
        eventsError={errors?.events}
        onChange={(compromisedCredentials) => change({ compromisedCredentials })}
      />
      <AdaptiveAuthenticationFields value={value} errors={errors} onChange={change} />
      <IpExceptionsFields value={value} errors={errors} onChange={change} />
      {form.hasChangedElsewhere && form.changes && (
        <ChangedElsewhereAlert setting="The risk responses">
          The form now shows the new settings with your changes on top. Save again to save yours (
          {changedSettingNames(form)}), or cancel to keep the new settings.
        </ChangedElsewhereAlert>
      )}
    </SpaceBetween>
  );
}
