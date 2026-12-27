import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { SecurityGroupMultiselect } from '../../../ec2/components/SecurityGroupMultiselect';
import type { OptionSetting } from '../groups-types';
import {
  joinList,
  offeredValues,
  type OptionFormErrors,
  type OptionFormValues,
  splitList,
} from './option-form';

interface OptionFieldsProps {
  values: OptionFormValues;
  change: (changes: Partial<OptionFormValues>) => void;
  errors: OptionFormErrors | null;
}

/** The port of an option and the security groups that open it. */
export function OptionPortFields({ values, change, errors }: OptionFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Port"
        controlId="option-port"
        description="The port on which the DB instances serve the option. It can't be the database port."
        errorText={errors?.port}
      >
        <Input
          controlId="option-port"
          type="number"
          inputMode="numeric"
          value={values.port}
          invalid={Boolean(errors?.port)}
          onChange={({ detail }) => change({ port: detail.value })}
        />
      </FormField>
      <FormField
        label="Security groups - optional"
        controlId="option-security-groups"
        description="The security groups that allow connections to the port."
      >
        <SecurityGroupMultiselect
          controlId="option-security-groups"
          selectedGroupIds={values.securityGroupIds}
          onChange={(securityGroupIds) => change({ securityGroupIds })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function constraintOf({ allowedValues, defaultValue, isModifiable }: OptionSetting): string {
  if (!isModifiable) return "RDS sets this value. It can't be changed.";
  return [
    `Default: ${defaultValue || 'none'}.`,
    ...(allowedValues ? [`Allowed values: ${allowedValues.split(',').join(', ')}.`] : []),
  ].join(' ');
}

interface SettingControlProps {
  setting: OptionSetting;
  value: string;
  isInvalid: boolean;
  onChange: (value: string) => void;
}

function SettingControl({ setting, value, isInvalid, onChange }: SettingControlProps) {
  const controlId = `option-setting-${setting.name}`;
  const offered = setting.isModifiable ? offeredValues(setting, value) : null;
  if (!offered) {
    return (
      <Input
        controlId={controlId}
        value={value}
        disabled={!setting.isModifiable}
        invalid={isInvalid}
        onChange={({ detail }) => onChange(detail.value)}
      />
    );
  }
  const options = offered.map((entry) => ({ value: entry, label: entry }));
  if (setting.isCollection) {
    const chosen = splitList(value);
    return (
      <Multiselect
        controlId={controlId}
        placeholder="Choose values"
        options={options}
        selectedOptions={options.filter((option) => chosen.includes(option.value))}
        invalid={isInvalid}
        deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
        onChange={({ detail }) =>
          onChange(
            joinList(
              detail.selectedOptions.map((option) => option.value ?? ''),
              offered,
            ),
          )
        }
      />
    );
  }
  return (
    <Select
      controlId={controlId}
      placeholder="Choose a value"
      options={options}
      selectedOption={options.find((option) => option.value === value) ?? null}
      invalid={isInvalid}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
    />
  );
}

interface OptionSettingsContainerProps extends OptionFieldsProps {
  settings: readonly OptionSetting[];
}

/** One field per setting. Those that RDS sets itself come last. */
export function OptionSettingsContainer({
  settings,
  values,
  change,
  errors,
}: OptionSettingsContainerProps) {
  if (settings.length === 0) return null;
  const ordered = [
    ...settings.filter((setting) => setting.isModifiable),
    ...settings.filter((setting) => !setting.isModifiable),
  ];
  return (
    <Container header={<Header variant="h2">Option settings</Header>}>
      <SpaceBetween size="l">
        {ordered.map((setting) => (
          <FormField
            key={setting.name}
            label={setting.name}
            controlId={`option-setting-${setting.name}`}
            description={setting.description}
            constraintText={constraintOf(setting)}
            errorText={errors?.settings[setting.name]}
          >
            <SettingControl
              setting={setting}
              value={values.settings[setting.name] ?? ''}
              isInvalid={Boolean(errors?.settings[setting.name])}
              onChange={(value) =>
                change({ settings: { ...values.settings, [setting.name]: value } })
              }
            />
          </FormField>
        ))}
      </SpaceBetween>
    </Container>
  );
}
