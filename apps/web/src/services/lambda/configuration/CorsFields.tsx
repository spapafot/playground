import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { FunctionUrlCors } from '../lambda-types';
import {
  CORS_METHODS,
  type CorsErrors,
  joinValues,
  MAX_CORS_AGE_SECONDS,
  splitValues,
} from './function-url-cors';

const METHOD_OPTIONS = CORS_METHODS.map((method) => ({ value: method, label: method }));
const VALUES_CONSTRAINT = 'Separate values with commas.';

type ListField = 'allowOrigins' | 'allowHeaders' | 'exposeHeaders';

interface CorsFieldsProps {
  value: FunctionUrlCors;
  errors: CorsErrors;
  onChange: (value: FunctionUrlCors) => void;
}

/** The CORS settings of a function URL; lists are typed with commas between the values. */
export function CorsFields({ value, errors, onChange }: CorsFieldsProps) {
  // The typed text is kept as it is, so a trailing comma survives until the next value
  const [texts, setTexts] = useState<Record<ListField, string>>({
    allowOrigins: joinValues(value.allowOrigins),
    allowHeaders: joinValues(value.allowHeaders),
    exposeHeaders: joinValues(value.exposeHeaders),
  });
  const [maxAgeText, setMaxAgeText] = useState(value.maxAge === null ? '' : String(value.maxAge));

  function changeList(field: ListField, text: string): void {
    setTexts((current) => ({ ...current, [field]: text }));
    onChange({ ...value, [field]: splitValues(text) });
  }

  function changeMaxAge(text: string): void {
    setMaxAgeText(text);
    const seconds = Number(text);
    const isWholeNumber = text.trim() !== '' && Number.isInteger(seconds);
    // Text that is no whole number is kept out of range, so validation reports it
    onChange({ ...value, maxAge: text.trim() === '' ? null : isWholeNumber ? seconds : -1 });
  }

  return (
    <SpaceBetween size="l">
      <FormField
        label="Allow origin"
        description="The origins that can call your function URL, for example https://www.example.com. Use * for any origin."
        constraintText={VALUES_CONSTRAINT}
        errorText={errors.allowOrigins}
      >
        <Input
          value={texts.allowOrigins}
          ariaLabel="Allow origin"
          onChange={({ detail }) => changeList('allowOrigins', detail.value)}
        />
      </FormField>
      <FormField
        label="Expose headers"
        description="The response headers that browsers show to the calling page."
        constraintText={VALUES_CONSTRAINT}
      >
        <Input
          value={texts.exposeHeaders}
          ariaLabel="Expose headers"
          onChange={({ detail }) => changeList('exposeHeaders', detail.value)}
        />
      </FormField>
      <FormField
        label="Allow headers"
        description="The request headers that the calling page can send."
        constraintText={VALUES_CONSTRAINT}
      >
        <Input
          value={texts.allowHeaders}
          ariaLabel="Allow headers"
          onChange={({ detail }) => changeList('allowHeaders', detail.value)}
        />
      </FormField>
      <FormField
        label="Allow methods"
        description="The HTTP methods that the calling page can use."
      >
        <Multiselect
          selectedOptions={METHOD_OPTIONS.filter((option) =>
            value.allowMethods.includes(option.value),
          )}
          options={METHOD_OPTIONS}
          placeholder="Choose methods"
          ariaLabel="Allow methods"
          onChange={({ detail }) =>
            onChange({
              ...value,
              allowMethods: detail.selectedOptions.map((option) => option.value ?? ''),
            })
          }
        />
      </FormField>
      <FormField
        label="Max age - optional"
        description="How long browsers can cache the result of a preflight request, in seconds."
        constraintText={`0 to ${MAX_CORS_AGE_SECONDS} seconds.`}
        errorText={errors.maxAge}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={maxAgeText}
          ariaLabel="Max age"
          onChange={({ detail }) => changeMaxAge(detail.value)}
        />
      </FormField>
      <Checkbox
        checked={value.allowCredentials}
        description="Allow cookies and other credentials in requests to your function URL."
        onChange={({ detail }) => onChange({ ...value, allowCredentials: detail.checked })}
      >
        Allow credentials
      </Checkbox>
    </SpaceBetween>
  );
}
