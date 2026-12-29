import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FieldGroup } from '../components/FieldGroup';
import { ValueSelect } from '../components/ValueSelect';
import { useIpSets, useRegexPatternSets } from '../waf-queries';
import type { Scope } from '../waf-types';
import { AddressSourceFields } from './AddressSourceFields';
import { ComponentFields } from './ComponentFields';
import { COUNTRY_OPTIONS, toCountryOption } from './countries';
import { RuleConfigurationSection } from './RuleConfigurationSection';
import { SetSelect } from './SetSelect';
import {
  type InspectKind,
  isSizeMatch,
  type MatchKind,
  type StatementDraft,
  type StatementErrors,
} from './statement-draft';
import {
  INSPECT_OPTIONS,
  LABEL_SCOPE_ITEMS,
  MATCH_OPTIONS,
  SENSITIVITY_OPTIONS,
} from './statement-options';
import { TransformationFields } from './TransformationFields';

interface StatementPartProps {
  draft: StatementDraft;
  errors: StatementErrors;
  scope: Scope;
  onChange: (changes: Partial<StatementDraft>) => void;
}

export function CountryField({ draft, errors, onChange }: Omit<StatementPartProps, 'scope'>) {
  return (
    <SpaceBetween size="m">
      <FormField label="Country" errorText={errors.countries}>
        <Multiselect
          selectedOptions={draft.countries.map(toCountryOption)}
          options={COUNTRY_OPTIONS}
          placeholder="Country"
          filteringType="auto"
          filteringAriaLabel="Search: Country"
          deselectAriaLabel={({ label }) => `Remove ${label}`}
          onChange={({ detail }) =>
            onChange({ countries: detail.selectedOptions.map(({ value = '' }) => value) })
          }
        />
      </FormField>
      <Alert type="info">
        Requests to a local load balancer or API come from 127.0.0.1, which counts as the United
        States. A country statement can only match that country in the emulator.
      </Alert>
    </SpaceBetween>
  );
}

export function IpSetField({ draft, errors, scope, onChange }: StatementPartProps) {
  return (
    <SetSelect
      label="IP address list"
      placeholder="Find IP address list"
      resourceLabel="IP sets"
      query={useIpSets()}
      scope={scope}
      arn={draft.ipSetArn}
      errorText={errors.ipSetArn}
      onChange={(ipSetArn) => onChange({ ipSetArn })}
    />
  );
}

function LabelFields({ draft, errors, onChange }: Omit<StatementPartProps, 'scope'>) {
  return (
    <SpaceBetween size="m">
      <FormField label="Match scope">
        <RadioGroup
          value={draft.labelScope}
          items={LABEL_SCOPE_ITEMS}
          onChange={({ detail }) => onChange({ labelScope: detail.value })}
        />
      </FormField>
      <FormField
        label="Match key"
        description="A label that a rule before this one adds, for example awswaf:managed:aws:core-rule-set:NoUserAgent_Header. A namespace ends with a colon."
        errorText={errors.labelKey}
      >
        <Input
          value={draft.labelKey}
          onChange={({ detail }) => onChange({ labelKey: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function RegexSetField({ draft, errors, scope, onChange }: StatementPartProps) {
  return (
    <SetSelect
      label="Regex pattern set"
      placeholder="Find regex pattern set"
      resourceLabel="regex pattern sets"
      query={useRegexPatternSets()}
      scope={scope}
      arn={draft.regexSetArn}
      errorText={errors.regexSetArn}
      onChange={(regexSetArn) => onChange({ regexSetArn })}
    />
  );
}

/** What the match type compares the component with. */
function MatchValueField({ draft, errors, scope, onChange }: StatementPartProps) {
  const { match } = draft;
  if (match === 'XSS') return null;
  if (match === 'REGEX_SET') {
    return <RegexSetField draft={draft} errors={errors} scope={scope} onChange={onChange} />;
  }
  if (match === 'SQLI') {
    return (
      <ValueSelect
        label="Sensitivity level"
        description="High finds more attacks and also more requests that are none."
        value={draft.sensitivity}
        options={SENSITIVITY_OPTIONS}
        onChange={(sensitivity) => onChange({ sensitivity })}
      />
    );
  }
  if (isSizeMatch(match)) {
    return (
      <FormField label="Size in bytes" errorText={errors.size}>
        <Input
          type="number"
          value={draft.size}
          onChange={({ detail }) => onChange({ size: detail.value })}
        />
      </FormField>
    );
  }
  return (
    <FormField
      label={match === 'REGEX' ? 'Regular expression' : 'String to match'}
      errorText={errors.matchText}
    >
      <Input
        value={draft.matchText}
        onChange={({ detail }) => onChange({ matchText: detail.value })}
      />
    </FormField>
  );
}

function StatementContent({ draft, errors, scope, onChange }: StatementPartProps) {
  switch (draft.inspect) {
    case 'geo':
      return <CountryField draft={draft} errors={errors} onChange={onChange} />;
    case 'ip':
      return <IpSetField draft={draft} errors={errors} scope={scope} onChange={onChange} />;
    case 'asn':
      return (
        <SpaceBetween size="m">
          <FormField
            label="ASN list"
            description="Numbers of autonomous systems, separated by commas."
            errorText={errors.asns}
          >
            <Input
              value={draft.asns}
              placeholder="64496, 64511"
              onChange={({ detail }) => onChange({ asns: detail.value })}
            />
          </FormField>
          <Alert type="info">
            The emulator knows no autonomous system for an address, so this statement matches
            nothing locally.
          </Alert>
        </SpaceBetween>
      );
    case 'label':
      return <LabelFields draft={draft} errors={errors} onChange={onChange} />;
    default:
      return (
        <SpaceBetween size="m">
          <ComponentFields draft={draft} errors={errors} onChange={onChange} />
          <ValueSelect
            label="Match type"
            value={draft.match}
            options={MATCH_OPTIONS}
            onChange={(match) => onChange({ match: match as MatchKind })}
          />
          <MatchValueField draft={draft} errors={errors} scope={scope} onChange={onChange} />
          <TransformationFields
            transformations={draft.transformations}
            onChange={(transformations) => onChange({ transformations })}
          />
        </SpaceBetween>
      );
  }
}

interface NegateFieldProps {
  isNegated: boolean;
  onChange: (isNegated: boolean) => void;
}

export function NegateField({ isNegated, onChange }: NegateFieldProps) {
  return (
    <FieldGroup
      label="Negate statement (NOT)"
      description="Select this to match requests that don't satisfy the statement criteria."
    >
      <Checkbox checked={isNegated} onChange={({ detail }) => onChange(detail.checked)}>
        Negate statement results
      </Checkbox>
    </FieldGroup>
  );
}

const hasAddressSource = (inspect: InspectKind) => ['geo', 'ip', 'asn'].includes(inspect);

interface StatementFieldsProps extends StatementPartProps {
  /** One of several statements can be negated on its own. */
  canBeNegated: boolean;
}

/** One statement: what it inspects, and what it compares that with. */
export function StatementFields({
  draft,
  errors,
  scope,
  onChange,
  canBeNegated,
}: StatementFieldsProps) {
  return (
    <SpaceBetween size="m">
      <ValueSelect
        label="Inspect"
        value={draft.inspect}
        options={INSPECT_OPTIONS}
        onChange={(inspect) => onChange({ inspect: inspect as InspectKind })}
      />
      <Container>
        <SpaceBetween size="m">
          <Box variant="h3">Statement</Box>
          <StatementContent draft={draft} errors={errors} scope={scope} onChange={onChange} />
          {(canBeNegated || hasAddressSource(draft.inspect)) && (
            <RuleConfigurationSection hasError={errors.addressHeader !== undefined}>
              {canBeNegated && (
                <NegateField
                  isNegated={draft.isNegated}
                  onChange={(isNegated) => onChange({ isNegated })}
                />
              )}
              {hasAddressSource(draft.inspect) && (
                <AddressSourceFields
                  draft={draft}
                  headerError={errors.addressHeader}
                  onChange={onChange}
                />
              )}
            </RuleConfigurationSection>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
