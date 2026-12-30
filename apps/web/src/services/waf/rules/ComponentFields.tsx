import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FieldGroup } from '../components/FieldGroup';
import { TextListEditor } from '../components/TextListEditor';
import { ValueSelect } from '../components/ValueSelect';
import type { StatementDraft, StatementErrors } from './statement-draft';
import {
  BODY_OVERSIZE_OPTIONS,
  INVALID_JSON_OPTIONS,
  OPTIONAL_FALLBACK_OPTIONS,
  OVERSIZE_OPTIONS,
  PATTERN_SCOPE_OPTIONS,
} from './statement-options';

interface ComponentFieldsProps {
  draft: StatementDraft;
  errors: StatementErrors;
  onChange: (changes: Partial<StatementDraft>) => void;
}

type PatternKind = 'Headers' | 'Cookies' | 'JsonBody';

const PATTERN_TEXTS: Readonly<
  Record<PatternKind, { label: string; all: string; included: string; item: string }>
> = {
  Headers: {
    label: 'Header match scope',
    all: 'All headers',
    included: 'Only the named headers',
    item: 'Header name',
  },
  Cookies: {
    label: 'Cookie match scope',
    all: 'All cookies',
    included: 'Only the named cookies',
    item: 'Cookie name',
  },
  JsonBody: {
    label: 'Content to inspect',
    all: 'Full JSON content',
    included: 'Only included elements',
    item: 'Element',
  },
};

const EXCLUDED_LABELS: Readonly<Record<'Headers' | 'Cookies', string>> = {
  Headers: 'All except the named headers',
  Cookies: 'All except the named cookies',
};

function PatternFields({
  kind,
  draft,
  errors,
  onChange,
}: ComponentFieldsProps & { kind: PatternKind }) {
  const { label, all, included, item } = PATTERN_TEXTS[kind];
  const excluded = kind === 'JsonBody' ? [] : [{ value: 'Excluded', label: EXCLUDED_LABELS[kind] }];
  return (
    <SpaceBetween size="m">
      <FormField label={label}>
        <RadioGroup
          value={draft.pattern}
          items={[
            { value: 'All', label: all },
            { value: 'Included', label: included },
            ...excluded,
          ]}
          onChange={({ detail }) => onChange({ pattern: detail.value })}
        />
      </FormField>
      {draft.pattern !== 'All' && (
        <FieldGroup label={`${item}s`} errorText={errors.patternNames}>
          <TextListEditor
            values={draft.patternNames}
            itemLabel={item}
            emptyText="None"
            addLabel="Add"
            placeholder={kind === 'JsonBody' ? '/user/name' : undefined}
            onChange={(patternNames) => onChange({ patternNames })}
          />
        </FieldGroup>
      )}
      <ValueSelect
        label="Part to inspect"
        value={draft.patternScope}
        options={PATTERN_SCOPE_OPTIONS}
        onChange={(patternScope) => onChange({ patternScope })}
      />
    </SpaceBetween>
  );
}

function OversizeField({ draft, onChange }: Omit<ComponentFieldsProps, 'errors'>) {
  return (
    <ValueSelect
      label="Oversize handling"
      description="What a request counts as when this part of it is larger than AWS WAF can inspect."
      value={draft.oversizeHandling}
      options={draft.inspect === 'Body' ? BODY_OVERSIZE_OPTIONS : OVERSIZE_OPTIONS}
      onChange={(oversizeHandling) => onChange({ oversizeHandling })}
    />
  );
}

/** The settings of the request component that a statement inspects. Many have none. */
export function ComponentFields({ draft, errors, onChange }: ComponentFieldsProps) {
  switch (draft.inspect) {
    case 'SingleHeader':
    case 'SingleQueryArgument':
      return (
        <FormField
          label={draft.inspect === 'SingleHeader' ? 'Header field name' : 'Query argument name'}
          errorText={errors.componentName}
        >
          <Input
            value={draft.componentName}
            onChange={({ detail }) => onChange({ componentName: detail.value })}
          />
        </FormField>
      );
    case 'Headers':
    case 'Cookies':
      return (
        <SpaceBetween size="m">
          <PatternFields kind={draft.inspect} draft={draft} errors={errors} onChange={onChange} />
          <OversizeField draft={draft} onChange={onChange} />
        </SpaceBetween>
      );
    case 'JsonBody':
      return (
        <SpaceBetween size="m">
          <PatternFields kind="JsonBody" draft={draft} errors={errors} onChange={onChange} />
          <ValueSelect
            label="Fallback for invalid JSON"
            value={draft.invalidJsonFallback}
            options={INVALID_JSON_OPTIONS}
            onChange={(invalidJsonFallback) => onChange({ invalidJsonFallback })}
          />
          <OversizeField draft={draft} onChange={onChange} />
        </SpaceBetween>
      );
    case 'Body':
    case 'HeaderOrder':
      return <OversizeField draft={draft} onChange={onChange} />;
    case 'JA3Fingerprint':
    case 'JA4Fingerprint':
    case 'UriFragment':
      return (
        <ValueSelect
          label="Fallback behavior"
          description="What a request counts as when it does not have this part."
          value={draft.componentFallback}
          options={OPTIONAL_FALLBACK_OPTIONS}
          onChange={(componentFallback) => onChange({ componentFallback })}
        />
      );
    default:
      return null;
  }
}
