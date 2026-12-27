import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useEditForm } from '../../../../api/use-edit-form';
import { saveFailure } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import { errorsOfChanges } from '../../../../utils/edited-form';
import { lightsailQueryKeys } from '../../lightsail-queries';
import { useSaveWafRuleGroup } from '../networking-queries';
import type { DistributionSummary } from '../networking-types';
import {
  describeWafSettings,
  INSPECTION_LEVEL_LABELS,
  PAYLOAD_TYPE_LABELS,
  toWafRuleGroupSettings,
  toWafSettingsDraft,
  WAF_ERROR_SOURCES,
  type WafInspectionLevel,
  type WafPayloadType,
  type WafRuleGroupInfo,
  type WafSettingsDraft,
  type WafSettingsErrors,
  wafSettingsErrors,
  type WafSettingsKind,
} from '../waf-rule-groups';

type TextField = {
  [Field in keyof WafSettingsDraft]: WafSettingsDraft[Field] extends string
    ? string extends WafSettingsDraft[Field]
      ? Field
      : never
    : never;
}[keyof WafSettingsDraft];

interface WafRuleGroupModalProps {
  distribution: DistributionSummary;
  group: WafRuleGroupInfo;
  settingsKind: WafSettingsKind;
  onDismiss: () => void;
}

/**
 * The settings of a WAF rule group that needs some, when it is turned on and to edit them later
 * (built without a capture).
 */
export function WafRuleGroupModal({
  distribution,
  group,
  settingsKind,
  onDismiss,
}: WafRuleGroupModalProps) {
  const findStored = ({ waf }: DistributionSummary) =>
    waf.ruleGroups.find(({ name }) => name === group.name);
  const [isEditing] = useState(() => findStored(distribution) !== undefined);
  const form = useEditForm(
    lightsailQueryKeys.distribution(distribution.name),
    distribution,
    (state) => toWafSettingsDraft(findStored(state)),
    // The settings describe one application, so they stay as the user sees them
    { reapply: (_opened, current) => current },
  );
  const { values: draft, change } = form;
  const [isSubmitted, setSubmitted] = useState(false);
  const saveRuleGroup = useSaveWafRuleGroup();
  const { notify } = useNotifications();
  const stored = findStored(form.state);
  // Disabling WAF deletes the rule groups, and none can be turned on until it is enabled again
  const isWafOff = !form.state.waf.isEnabled;
  const allErrors = wafSettingsErrors(settingsKind, draft);
  const draftErrors = isEditing
    ? errorsOfChanges(allErrors, draft, form.firstOpened, WAF_ERROR_SOURCES)
    : allErrors;
  const errors: WafSettingsErrors = isSubmitted ? draftErrors : {};

  function save(): void {
    setSubmitted(true);
    if (Object.keys(draftErrors).length > 0) return;
    if (isEditing && !form.hasChanged && isSameValue(form.opened, draft)) {
      onDismiss();
      return;
    }
    saveRuleGroup.mutate(
      {
        name: distribution.name,
        ruleGroup: group.name,
        settings: toWafRuleGroupSettings(settingsKind, draft),
        loaded: stored ?? null,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: isEditing
              ? `Saved the settings of ${group.label}.`
              : `Turned on ${group.label} for ${distribution.name}.`,
          });
          onDismiss();
        },
        onError: (error) => {
          form.reloadAfter(error);
        },
      },
    );
  }

  function renderText(field: TextField, label: string, description: string, placeholder: string) {
    return (
      <FormField label={label} description={description} errorText={errors[field]}>
        <Input
          ariaLabel={label}
          value={draft[field]}
          placeholder={placeholder}
          onChange={({ detail }) => change({ [field]: detail.value })}
        />
      </FormField>
    );
  }

  function renderPayloadType() {
    return (
      <FormField
        label="Payload type"
        description="How the page sends its form."
        errorText={errors.payloadType}
      >
        <RadioGroup
          ariaLabel="Payload type"
          value={draft.payloadType}
          onChange={({ detail }) => change({ payloadType: detail.value as WafPayloadType })}
          items={Object.entries(PAYLOAD_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
        />
      </FormField>
    );
  }

  function renderResponseInspection() {
    return (
      <SpaceBetween size="m">
        <Checkbox
          checked={draft.inspectsResponses}
          description="Also blocks viewers whose attempts fail too often."
          onChange={({ detail }) => change({ inspectsResponses: detail.checked })}
        >
          Inspect the responses of the application
        </Checkbox>
        {draft.inspectsResponses &&
          renderText(
            'successCodes',
            'Success codes',
            'HTTP status codes, such as 200.',
            '200, 302',
          )}
        {draft.inspectsResponses &&
          renderText(
            'failureCodes',
            'Failure codes',
            'HTTP status codes, such as 401.',
            '401, 403',
          )}
      </SpaceBetween>
    );
  }

  function renderFields() {
    switch (settingsKind) {
      case 'login':
        return (
          <SpaceBetween size="l">
            {renderText('loginPath', 'Login path', 'Where the login form is sent to.', '/login')}
            {renderPayloadType()}
            {renderText(
              'usernameField',
              'Username field',
              'The field of the payload with the username.',
              draft.payloadType === 'JSON' ? '/username' : 'username',
            )}
            {renderText(
              'passwordField',
              'Password field',
              'The field of the payload with the password.',
              draft.payloadType === 'JSON' ? '/password' : 'password',
            )}
            {renderResponseInspection()}
          </SpaceBetween>
        );
      case 'sign-up':
        return (
          <SpaceBetween size="l">
            {renderText(
              'registrationPagePath',
              'Registration page path',
              'The page with the sign-up form.',
              '/signup',
            )}
            {renderText(
              'creationPath',
              'Account creation path',
              'Where the sign-up form is sent to.',
              '/signup/submit',
            )}
            {renderPayloadType()}
            {renderResponseInspection()}
          </SpaceBetween>
        );
      case 'bots':
        return (
          <FormField label="Inspection level">
            <RadioGroup
              ariaLabel="Inspection level"
              value={draft.inspectionLevel}
              onChange={({ detail }) =>
                change({ inspectionLevel: detail.value as WafInspectionLevel })
              }
              items={[
                {
                  value: 'COMMON',
                  label: INSPECTION_LEVEL_LABELS.COMMON,
                  description: 'Finds bots that say who they are, such as search engines.',
                },
                {
                  value: 'TARGETED',
                  label: INSPECTION_LEVEL_LABELS.TARGETED,
                  description: 'Also finds bots that act like a person.',
                },
              ]}
            />
          </FormField>
        );
    }
  }

  return (
    <FormModal
      header={isEditing ? `Edit ${group.label}` : `Turn on ${group.label}`}
      saveLabel={isEditing ? 'Save' : 'Turn on'}
      saveDisabled={isWafOff}
      saving={saveRuleGroup.isPending}
      error={saveFailure(saveRuleGroup.error, 'Failed to save the rule group')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {renderFields()}
        {form.hasChanged && (
          <ChangedElsewhereAlert setting={group.label}>
            {stored
              ? `Saving again replaces the stored settings: ${describeWafSettings(settingsKind, stored)}.`
              : isWafOff
                ? 'WAF was disabled for the distribution, which deleted its rule groups. Enable WAF before you turn this one on.'
                : 'It was turned off, and saving again turns it on.'}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
