import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  type AccessControlErrors,
  type AccessControlValues,
  OFFERED_ORIGIN_TYPES,
  ORIGIN_TYPE_LABELS,
} from './access-control-form';

const SIGN = 'sign';
const DO_NOT_SIGN = 'do-not-sign';

function originTypeOption(value: string) {
  return { value, label: ORIGIN_TYPE_LABELS[value] ?? value };
}

interface AccessControlFieldsProps {
  values: AccessControlValues;
  errors: AccessControlErrors;
  onChange: (changes: Partial<AccessControlValues>) => void;
  /** The origin that the control is for decides the type. */
  isOriginTypeFixed: boolean;
}

export function AccessControlFields({
  values,
  errors,
  onChange,
  isOriginTypeFixed,
}: AccessControlFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Name"
        description="The name must be unique. Valid characters: letters, numbers and most special characters. Use up to 64 characters."
        errorText={errors.name}
      >
        <Input
          value={values.name}
          placeholder="Enter name"
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <FormField
        label={
          <span>
            Description - <i>optional</i>
          </span>
        }
        description="The description can have up to 256 characters."
        errorText={errors.description}
      >
        <Input
          value={values.description}
          placeholder="Enter description"
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
      <FormField label="Signing behavior">
        <SpaceBetween size="xs">
          <RadioGroup
            value={values.signsRequests ? SIGN : DO_NOT_SIGN}
            items={[
              { value: DO_NOT_SIGN, label: 'Do not sign requests' },
              { value: SIGN, label: 'Sign requests (recommended)' },
            ]}
            onChange={({ detail }) => onChange({ signsRequests: detail.value === SIGN })}
          />
          {values.signsRequests && (
            <Checkbox
              checked={values.keepsAuthorization}
              description="Do not sign if incoming request has authorization header."
              onChange={({ detail }) => onChange({ keepsAuthorization: detail.checked })}
            >
              Do not override authorization header
            </Checkbox>
          )}
        </SpaceBetween>
      </FormField>
      <FormField
        label="Origin type"
        constraintText="The origin type must be the same type as origin domain."
      >
        <Select
          selectedOption={originTypeOption(values.originType)}
          options={OFFERED_ORIGIN_TYPES.map(originTypeOption)}
          disabled={isOriginTypeFixed}
          onChange={({ detail }) =>
            onChange({ originType: detail.selectedOption.value ?? values.originType })
          }
        />
      </FormField>
      <Checkbox
        checked={values.usesSigV4a}
        description="Enable SigV4a signing for origins that require asymmetric signing."
        onChange={({ detail }) => onChange({ usesSigV4a: detail.checked })}
      >
        Use SigV4a signing protocol
      </Checkbox>
    </SpaceBetween>
  );
}
