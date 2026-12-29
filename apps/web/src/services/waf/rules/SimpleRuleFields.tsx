import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';

import { ADDRESS_EXAMPLES, ADDRESS_VERSION_LABELS } from '../sets/addresses';
import type { AddressVersion, Scope } from '../waf-types';
import { AddressSourceFields } from './AddressSourceFields';
import type { CombinedDraft, CombinedErrors } from './combined-draft';
import { NEW_IP_SET_ARN, type NewAddresses, newIpSetName } from './new-addresses';
import { RuleConfigurationSection } from './RuleConfigurationSection';
import { NEW_STATEMENT, type StatementDraft } from './statement-draft';
import { CountryField, IpSetField, NegateField } from './StatementFields';

const VERSION_ITEMS = Object.entries(ADDRESS_VERSION_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface SimpleRuleFieldsProps {
  draft: CombinedDraft;
  errors: CombinedErrors | undefined;
  onChange: (draft: CombinedDraft) => void;
}

/** The short forms have one statement, and a checkbox for the NOT around it. */
function useOnlyStatement({ draft, errors, onChange }: SimpleRuleFieldsProps) {
  const [statement = NEW_STATEMENT] = draft.statements;
  return {
    statement,
    statementErrors: errors?.statements[0] ?? {},
    changeStatement: (changes: Partial<StatementDraft>) =>
      onChange({ ...draft, statements: [{ ...statement, ...changes }] }),
    isNegated: draft.combination === 'not',
    changeNegated: (isNegated: boolean) =>
      onChange({ ...draft, combination: isNegated ? 'not' : 'one' }),
  };
}

export function GeoRuleFields(props: SimpleRuleFieldsProps) {
  const { statement, statementErrors, changeStatement, isNegated, changeNegated } =
    useOnlyStatement(props);
  return (
    <Container>
      <SpaceBetween size="m">
        <Box variant="h3">Statement</Box>
        <CountryField draft={statement} errors={statementErrors} onChange={changeStatement} />
        <RuleConfigurationSection hasError={statementErrors.addressHeader !== undefined}>
          <NegateField isNegated={isNegated} onChange={changeNegated} />
          <AddressSourceFields
            draft={statement}
            headerError={statementErrors.addressHeader}
            onChange={changeStatement}
          />
        </RuleConfigurationSection>
      </SpaceBetween>
    </Container>
  );
}

interface NewAddressesFieldsProps {
  addresses: NewAddresses;
  error: string | undefined;
  ruleName: string;
  onChange: (addresses: NewAddresses) => void;
}

/** The addresses of the IP set that is created with the rule. */
export function NewAddressesFields({
  addresses,
  error,
  ruleName,
  onChange,
}: NewAddressesFieldsProps) {
  const { version, text } = addresses;
  const setName = ruleName.trim() ? ` ${newIpSetName(ruleName)}` : '';
  return (
    <SpaceBetween size="m">
      <FormField label="IP address version">
        <RadioGroup
          value={version}
          items={VERSION_ITEMS}
          onChange={({ detail }) =>
            onChange({ ...addresses, version: detail.value as AddressVersion })
          }
        />
      </FormField>
      <FormField
        label="IP addresses (CIDR format)"
        description={`They go into a new IP set${setName}, which is created with the rule.`}
        constraintText="Enter IP addresses separated by new lines in CIDR format."
        errorText={error}
      >
        <Textarea
          value={text}
          rows={6}
          placeholder={ADDRESS_EXAMPLES[version]}
          onChange={({ detail }) => onChange({ ...addresses, text: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

interface IpRuleFieldsProps extends SimpleRuleFieldsProps {
  scope: Scope;
  ruleName: string;
  addresses: NewAddresses;
  addressesError: string | undefined;
  onAddressesChange: (addresses: NewAddresses) => void;
}

export function IpRuleFields({
  scope,
  ruleName,
  addresses,
  addressesError,
  onAddressesChange,
  ...props
}: IpRuleFieldsProps) {
  const { statement, statementErrors, changeStatement, isNegated, changeNegated } =
    useOnlyStatement(props);
  const isExisting = statement.ipSetArn !== NEW_IP_SET_ARN;
  return (
    <Container>
      <SpaceBetween size="m">
        <Box variant="h3">Statement</Box>
        <Toggle
          checked={isExisting}
          onChange={({ detail }) =>
            changeStatement({ ipSetArn: detail.checked ? '' : NEW_IP_SET_ARN })
          }
        >
          Use existing IP set
        </Toggle>
        {isExisting ? (
          <IpSetField
            draft={statement}
            errors={statementErrors}
            scope={scope}
            onChange={changeStatement}
          />
        ) : (
          <NewAddressesFields
            addresses={addresses}
            error={addressesError}
            ruleName={ruleName}
            onChange={onAddressesChange}
          />
        )}
        <RuleConfigurationSection hasError={statementErrors.addressHeader !== undefined}>
          <NegateField isNegated={isNegated} onChange={changeNegated} />
          <AddressSourceFields
            draft={statement}
            headerError={statementErrors.addressHeader}
            onChange={changeStatement}
          />
        </RuleConfigurationSection>
      </SpaceBetween>
    </Container>
  );
}
