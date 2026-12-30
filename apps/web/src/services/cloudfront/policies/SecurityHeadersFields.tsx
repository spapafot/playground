import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { PolicyFieldsProps } from './PolicyDetailsFields';
import {
  changeXssMode,
  FRAME_OPTIONS,
  REFERRER_POLICIES,
  type ResponseHeadersPolicyValues,
  storedHeaderWarnings,
  XSS_MODE_LABELS,
  type XssMode,
} from './response-headers-policy-form';

type SecurityHeaderField =
  | 'strictTransportSecurity'
  | 'contentTypeOptions'
  | 'frameOptions'
  | 'xssProtection'
  | 'referrerPolicy'
  | 'contentSecurityPolicy';

/** A header with its switch. Its own fields are the children. */
function SecurityHeader({
  name,
  header,
  onChange,
  children,
}: {
  name: string;
  header: { isOn: boolean; overridesOrigin: boolean };
  onChange: (changes: { isOn?: boolean; overridesOrigin?: boolean }) => void;
  children?: ReactNode;
}) {
  return (
    <SpaceBetween size="s">
      <Toggle checked={header.isOn} onChange={({ detail }) => onChange({ isOn: detail.checked })}>
        {name}
      </Toggle>
      {header.isOn && (
        <SpaceBetween size="s">
          {children}
          <Checkbox
            checked={header.overridesOrigin}
            ariaLabel={`Origin override for ${name}`}
            onChange={({ detail }) => onChange({ overridesOrigin: detail.checked })}
          >
            Origin override
          </Checkbox>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

function ValueSelect({
  label,
  value,
  options,
  hint,
  onChange,
}: {
  label: string;
  value: string;
  hint?: string;
  options: readonly { value: string; label?: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <FormField label={label} constraintText={hint}>
      <Select
        selectedOption={options.find((option) => option.value === value) ?? { value }}
        options={options}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? value)}
      />
    </FormField>
  );
}

export function SecurityHeadersFields({
  values,
  opened,
  errors,
  onChange,
}: PolicyFieldsProps<ResponseHeadersPolicyValues>) {
  const {
    strictTransportSecurity: transport,
    contentTypeOptions,
    frameOptions,
    xssProtection: xss,
    referrerPolicy,
    contentSecurityPolicy,
  } = values;
  function changeHeader<Field extends SecurityHeaderField>(field: Field) {
    return (changes: Partial<ResponseHeadersPolicyValues[Field]>) =>
      onChange({ [field]: { ...values[field], ...changes } });
  }
  const changeTransport = changeHeader('strictTransportSecurity');
  const changeXss = changeHeader('xssProtection');
  const warnings = storedHeaderWarnings(values, opened);

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Security headers" />}>
          Security headers - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SecurityHeader
          name="Strict-Transport-Security"
          header={transport}
          onChange={changeTransport}
        >
          <FormField label="Max age (seconds)" errorText={errors.transportMaxAge}>
            <Input
              value={transport.maxAge}
              inputMode="numeric"
              onChange={({ detail }) => changeTransport({ maxAge: detail.value })}
            />
          </FormField>
          <Checkbox
            checked={transport.includesSubdomains}
            onChange={({ detail }) => changeTransport({ includesSubdomains: detail.checked })}
          >
            includeSubDomains
          </Checkbox>
          <Checkbox
            checked={transport.isPreloaded}
            onChange={({ detail }) => changeTransport({ isPreloaded: detail.checked })}
          >
            preload
          </Checkbox>
        </SecurityHeader>
        <SecurityHeader
          name="X-Content-Type-Options"
          header={contentTypeOptions}
          onChange={changeHeader('contentTypeOptions')}
        />
        <SecurityHeader
          name="X-Frame-Options"
          header={frameOptions}
          onChange={changeHeader('frameOptions')}
        >
          <ValueSelect
            label="Frame option"
            value={frameOptions.option}
            options={FRAME_OPTIONS.map((value) => ({ value }))}
            onChange={(option) => changeHeader('frameOptions')({ option })}
          />
        </SecurityHeader>
        <SecurityHeader name="X-XSS-Protection" header={xss} onChange={changeXss}>
          <ValueSelect
            label="Protection"
            value={xss.mode}
            options={Object.entries(XSS_MODE_LABELS).map(([value, label]) => ({ value, label }))}
            // A policy of another client can have both, and the form changes neither by itself
            hint={
              xss.mode !== 'report' && xss.reportUri
                ? `The header also has the report URI ${xss.reportUri}. Another choice removes it.`
                : undefined
            }
            onChange={(mode) => changeXss(changeXssMode(xss, mode as XssMode))}
          />
          {xss.mode === 'report' && (
            <FormField
              label="Report URI"
              errorText={errors.reportUri}
              warningText={warnings.reportUri}
            >
              <Input
                value={xss.reportUri}
                placeholder="https://www.example.com/reports"
                onChange={({ detail }) => changeXss({ reportUri: detail.value })}
              />
            </FormField>
          )}
        </SecurityHeader>
        <SecurityHeader
          name="Referrer-Policy"
          header={referrerPolicy}
          onChange={changeHeader('referrerPolicy')}
        >
          <ValueSelect
            label="Policy"
            value={referrerPolicy.policy}
            options={REFERRER_POLICIES.map((value) => ({ value }))}
            onChange={(policy) => changeHeader('referrerPolicy')({ policy })}
          />
        </SecurityHeader>
        <SecurityHeader
          name="Content-Security-Policy"
          header={contentSecurityPolicy}
          onChange={changeHeader('contentSecurityPolicy')}
        >
          <FormField
            label="Content security policy"
            constraintText="When you change the policy, its line breaks become blanks."
            errorText={errors.contentPolicy}
            warningText={warnings.contentPolicy}
          >
            <Textarea
              value={contentSecurityPolicy.policy}
              rows={3}
              placeholder="default-src 'self'"
              onChange={({ detail }) =>
                changeHeader('contentSecurityPolicy')({ policy: detail.value })
              }
            />
          </FormField>
        </SecurityHeader>
      </SpaceBetween>
    </Container>
  );
}
