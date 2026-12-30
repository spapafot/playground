import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { PolicyErrors } from './policy-form';
import {
  CORS_LABELS,
  CORS_METHODS,
  type CorsValues,
  type ListChoice,
  originsWarning,
} from './response-headers-policy-form';

const NONE_ITEM = { value: 'none', label: 'None' };
const CUSTOM_ITEM = { value: 'some', label: 'Customize' };

interface CorsFieldsProps {
  cors: CorsValues;
  errors: PolicyErrors;
  onChange: (changes: Partial<CorsValues>) => void;
}

/** All, none or those of a list, whose field is given as the children. */
function ListChoiceField({
  label,
  allLabel,
  hasNone = true,
  value,
  onChange,
  children,
}: {
  label: string;
  allLabel: string;
  hasNone?: boolean;
  value: ListChoice;
  onChange: (choice: ListChoice) => void;
  children: ReactNode;
}) {
  return (
    <SpaceBetween size="xs">
      <FormField label={label}>
        <RadioGroup
          value={value}
          items={[...(hasNone ? [NONE_ITEM] : []), { value: 'all', label: allLabel }, CUSTOM_ITEM]}
          onChange={({ detail }) => onChange(detail.value as ListChoice)}
        />
      </FormField>
      {value === 'some' && children}
    </SpaceBetween>
  );
}

function LinesField({
  label,
  value,
  placeholder,
  error,
  warning,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  error?: string;
  warning?: string;
  onChange: (value: string) => void;
}) {
  return (
    <FormField
      label={label}
      description="Enter one in each line."
      errorText={error}
      warningText={warning}
    >
      <Textarea
        value={value}
        rows={3}
        placeholder={placeholder}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

export function CorsFields({ cors, errors, onChange }: CorsFieldsProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Cross-origin resource sharing (CORS)" />}
          description="The headers go to requests that have an Origin header."
        >
          Cross-origin resource sharing (CORS) - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Toggle checked={cors.isOn} onChange={({ detail }) => onChange({ isOn: detail.checked })}>
          Configure CORS
        </Toggle>
        {cors.isOn && (
          <SpaceBetween size="l">
            <ListChoiceField
              label={CORS_LABELS.origins}
              allLabel="All origins"
              hasNone={false}
              value={cors.origins}
              onChange={(origins) => onChange({ origins })}
            >
              <LinesField
                label="Origins"
                value={cors.originNames}
                placeholder="https://www.example.com"
                error={errors.originNames}
                warning={originsWarning(cors.originNames)}
                onChange={(originNames) => onChange({ originNames })}
              />
            </ListChoiceField>
            <ListChoiceField
              label={CORS_LABELS.headers}
              allLabel="All headers"
              value={cors.headers}
              onChange={(headers) => onChange({ headers })}
            >
              <LinesField
                label="Allowed headers"
                value={cors.headerNames}
                placeholder="Content-Type"
                error={errors.headerNames}
                onChange={(headerNames) => onChange({ headerNames })}
              />
            </ListChoiceField>
            <ListChoiceField
              label={CORS_LABELS.methods}
              allLabel="All HTTP methods"
              value={cors.methods}
              onChange={(methods) => onChange({ methods })}
            >
              <FormField label="Allowed methods" errorText={errors.methodNames}>
                <SpaceBetween direction="horizontal" size="m">
                  {CORS_METHODS.map((method) => (
                    <Checkbox
                      key={method}
                      checked={cors.methodNames.includes(method)}
                      onChange={({ detail }) =>
                        onChange({
                          methodNames: detail.checked
                            ? [...cors.methodNames, method]
                            : cors.methodNames.filter((name) => name !== method),
                        })
                      }
                    >
                      {method}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
            </ListChoiceField>
            <ListChoiceField
              label={CORS_LABELS.exposed}
              allLabel="All headers"
              value={cors.exposed}
              onChange={(exposed) => onChange({ exposed })}
            >
              <LinesField
                label="Exposed headers"
                value={cors.exposedNames}
                placeholder="X-Request-Id"
                error={errors.exposedNames}
                onChange={(exposedNames) => onChange({ exposedNames })}
              />
            </ListChoiceField>
            <FormField
              label={`${CORS_LABELS.maxAge} (seconds)`}
              description="How long a browser keeps the answer to a preflight request."
              errorText={errors.corsMaxAge}
            >
              <Input
                value={cors.maxAge}
                inputMode="numeric"
                onChange={({ detail }) => onChange({ maxAge: detail.value })}
              />
            </FormField>
            <Checkbox
              checked={cors.allowsCredentials}
              description="Browsers accept it only when you name the origins, headers and methods, and not with all of them."
              onChange={({ detail }) => onChange({ allowsCredentials: detail.checked })}
            >
              {CORS_LABELS.credentials}
            </Checkbox>
            <Checkbox
              checked={cors.overridesOrigin}
              description="Send these headers also when the origin sends its own."
              onChange={({ detail }) => onChange({ overridesOrigin: detail.checked })}
            >
              Origin override
            </Checkbox>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}
