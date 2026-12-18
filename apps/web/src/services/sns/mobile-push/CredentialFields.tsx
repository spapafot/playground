import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import {
  AUTHENTICATION_METHODS,
  authenticationMethod,
  type CredentialKey,
  type CredentialValues,
  type PushService,
} from './credentials-model';

interface CredentialFieldsProps {
  service: PushService;
  values: CredentialValues;
  errors: Partial<Record<CredentialKey, string>>;
  onChange: (values: CredentialValues) => void;
}

/** The credentials a push service asks for. SNS never returns them, so they are always typed. */
export function CredentialFields({ service, values, errors, onChange }: CredentialFieldsProps) {
  const methods = AUTHENTICATION_METHODS[service];
  const fields = authenticationMethod(service, values.methodId)?.fields ?? [];

  function changeText(key: CredentialKey, text: string): void {
    onChange({ ...values, texts: { ...values.texts, [key]: text } });
  }

  return (
    <SpaceBetween size="l">
      {methods.length > 1 && (
        <FormField label="Authentication method">
          <RadioGroup
            value={values.methodId}
            items={methods.map(({ id, label }) => ({ value: id, label }))}
            onChange={({ detail }) => onChange({ methodId: detail.value, texts: {} })}
          />
        </FormField>
      )}
      {fields.map(({ key, label, description, isMultiline }) => (
        <FormField key={key} label={label} description={description} errorText={errors[key]}>
          {isMultiline ? (
            <Textarea
              value={values.texts[key] ?? ''}
              onChange={({ detail }) => changeText(key, detail.value)}
            />
          ) : (
            <Input
              value={values.texts[key] ?? ''}
              autoComplete={false}
              onChange={({ detail }) => changeText(key, detail.value)}
            />
          )}
        </FormField>
      ))}
    </SpaceBetween>
  );
}
