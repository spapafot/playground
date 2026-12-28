import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useId } from 'react';

import { useGateways } from '../../tools/tools-queries';
import {
  type ClaimDraft,
  countTokenLimits,
  gatewayArn,
  type InboundAuthErrors,
  type InboundAuthValues,
  NEW_CLAIM,
  OPERATORS_OF_TYPE,
  type TokenList,
} from './inbound-auth';

interface TokenLimitFieldsProps {
  values: InboundAuthValues;
  errors: InboundAuthErrors | null;
  onChange: (changes: Partial<InboundAuthValues>) => void;
}

interface ListTexts {
  list: TokenList;
  label: string;
  description: string;
  entryLabel: string;
  addLabel: string;
  placeholder: string;
}

const LISTS_BEFORE_CLAIMS: readonly ListTexts[] = [
  {
    list: 'allowedAudiences',
    label: 'Allowed audiences',
    description:
      'This is used to validate that the audiences specified for the OAuth token matches or are a subset of the audiences specified in the AgentCore Runtime.',
    entryLabel: 'Audiences',
    addLabel: 'Add audience',
    placeholder: 'E.g. Audience-1',
  },
  {
    list: 'allowedClients',
    label: 'Allowed clients',
    description:
      'This is used to validate that the public identifier of the client, as specified in the authorization token, is allowed to access the AgentCore Runtime.',
    entryLabel: 'Clients',
    addLabel: 'Add client',
    placeholder: 'E.g. Client-1',
  },
  {
    list: 'allowedScopes',
    label: 'Allowed scopes',
    description:
      'Allow access only if the token contains at least one of the required scopes configured here',
    entryLabel: 'Scopes',
    addLabel: 'Add scope',
    placeholder: 'E.g. Scope-1',
  },
];

const GATEWAY_LIST: ListTexts = {
  list: 'allowedGateways',
  label: 'Allowed gateways',
  description:
    'Allow only specific gateways access to this runtime. Specify the gateway using their ARN or Workload Identity.',
  entryLabel: 'Gateways',
  addLabel: 'Add gateway',
  placeholder: 'Enter a gateway ARN or a workload identity',
};

const VALUE_TYPE_LABELS: Record<string, string> = {
  STRING: 'String',
  STRING_ARRAY: 'String array',
};

const OPERATOR_LABELS: Record<string, string> = {
  EQUALS: 'Equals',
  CONTAINS: 'Contains',
  CONTAINS_ANY: 'Contains any of',
};

/** One limit of a token: a checkbox, and what it needs while it is checked. */
function TokenLimit({
  label,
  description,
  isOn,
  isLast,
  onToggle,
  children,
}: {
  label: string;
  description: string;
  isOn: boolean;
  /** The only limit that is on. Without one, every token of the provider would do. */
  isLast: boolean;
  onToggle: (isOn: boolean) => void;
  children: ReactNode;
}) {
  return (
    <SpaceBetween size="s">
      <Checkbox
        checked={isOn}
        disabled={isOn && isLast}
        description={description}
        onChange={({ detail }) => onToggle(detail.checked)}
      >
        {label}
      </Checkbox>
      {isOn && <div className="agent-token-limit">{children}</div>}
    </SpaceBetween>
  );
}

function GatewayInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { data: gateways = [], isPending, error } = useGateways();
  return (
    <Autosuggest
      value={value}
      placeholder={GATEWAY_LIST.placeholder}
      options={gateways.map(({ id, name }) => ({ value: gatewayArn(id), description: name }))}
      enteredTextLabel={(text) => `Use: "${text}"`}
      empty="No gateways"
      statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
      loadingText="Loading gateways"
      errorText="The gateways could not be loaded."
      onChange={({ detail }) => onChange(detail.value)}
    />
  );
}

function ListEntries({
  texts: { list, entryLabel, addLabel, placeholder },
  entries,
  errorText,
  onChange,
}: {
  texts: ListTexts;
  entries: string[];
  errorText: string | null | undefined;
  onChange: (entries: string[]) => void;
}) {
  function update(index: number, value: string): void {
    onChange(entries.map((entry, other) => (other === index ? value : entry)));
  }

  return (
    <FormField errorText={errorText} stretch>
      <AttributeEditor
        items={entries}
        addButtonText={addLabel}
        removeButtonText="Remove"
        isItemRemovable={() => entries.length > 1}
        definition={[
          {
            label: entryLabel,
            control: (entry, index) =>
              list === 'allowedGateways' ? (
                <GatewayInput value={entry} onChange={(value) => update(index, value)} />
              ) : (
                <Input
                  value={entry}
                  placeholder={placeholder}
                  onChange={({ detail }) => update(index, detail.value)}
                />
              ),
          },
        ]}
        onAddButtonClick={() => onChange([...entries, ''])}
        onRemoveButtonClick={({ detail }) =>
          onChange(entries.filter((_entry, index) => index !== detail.itemIndex))
        }
      />
    </FormField>
  );
}

function toOptions(values: readonly string[], current: string, labels: Record<string, string>) {
  // A stored claim can have a value that is newer than this form
  const all = values.includes(current) ? values : [...values, current];
  return all.map((value) => ({ value, label: labels[value] ?? value }));
}

function ClaimEntries({
  claims,
  errors,
  onChange,
}: {
  claims: ClaimDraft[];
  errors: InboundAuthErrors | null;
  onChange: (claims: ClaimDraft[]) => void;
}) {
  function update(index: number, changes: Partial<ClaimDraft>): void {
    onChange(claims.map((claim, other) => (other === index ? { ...claim, ...changes } : claim)));
  }

  return (
    <AttributeEditor
      items={claims}
      addButtonText="Add claim"
      removeButtonText="Remove"
      isItemRemovable={() => claims.length > 1}
      additionalInfo="Separate the values of Contains any of with commas."
      definition={[
        {
          label: 'Claim name',
          control: ({ name }, index) => (
            <Input
              value={name}
              placeholder="E.g. department"
              onChange={({ detail }) => update(index, { name: detail.value })}
            />
          ),
          errorText: (_claim, index) => errors?.claimNames[index],
        },
        {
          label: 'Value type',
          control: ({ valueType }, index) => (
            <Select
              selectedOption={{
                value: valueType,
                label: VALUE_TYPE_LABELS[valueType] ?? valueType,
              }}
              options={toOptions(Object.keys(OPERATORS_OF_TYPE), valueType, VALUE_TYPE_LABELS)}
              onChange={({ detail }) => {
                const type = detail.selectedOption.value ?? valueType;
                update(index, {
                  valueType: type,
                  operator: OPERATORS_OF_TYPE[type]?.[0] ?? 'EQUALS',
                });
              }}
            />
          ),
        },
        {
          label: 'Match operator',
          control: ({ valueType, operator }, index) => (
            <Select
              selectedOption={{ value: operator, label: OPERATOR_LABELS[operator] ?? operator }}
              options={toOptions(OPERATORS_OF_TYPE[valueType] ?? [], operator, OPERATOR_LABELS)}
              onChange={({ detail }) =>
                update(index, { operator: detail.selectedOption.value ?? operator })
              }
            />
          ),
        },
        {
          label: 'Match value',
          control: ({ valueText }, index) => (
            <Input
              value={valueText}
              placeholder="E.g. engineering"
              onChange={({ detail }) => update(index, { valueText: detail.value })}
            />
          ),
          errorText: (_claim, index) => errors?.claimValues[index],
        },
      ]}
      onAddButtonClick={() => onChange([...claims, NEW_CLAIM])}
      onRemoveButtonClick={({ detail }) =>
        onChange(claims.filter((_claim, index) => index !== detail.itemIndex))
      }
    />
  );
}

/**
 * "JWT Authorization Configuration". The capture shows the clients open. The fields of the other
 * limits are built without a capture, after the ones of the clients.
 */
export function TokenLimitFields({ values, errors, onChange }: TokenLimitFieldsProps) {
  const labelId = useId();
  const isLast = countTokenLimits(values) === 1;

  function listLimit(texts: ListTexts) {
    const { list, label, description } = texts;
    const entries = values[list];
    return (
      <TokenLimit
        key={list}
        label={label}
        description={description}
        isOn={entries !== null}
        isLast={isLast}
        onToggle={(isOn) => onChange({ [list]: isOn ? [''] : null })}
      >
        <ListEntries
          texts={texts}
          entries={entries ?? []}
          errorText={errors?.lists[list]}
          onChange={(next) => onChange({ [list]: next })}
        />
      </TokenLimit>
    );
  }

  return (
    // No form field, whose label would take the place of the names of the checkboxes
    <div role="group" aria-labelledby={labelId}>
      <SpaceBetween size="m">
        <Box fontWeight="bold" id={labelId}>
          JWT Authorization Configuration
        </Box>
        {LISTS_BEFORE_CLAIMS.map(listLimit)}
        <TokenLimit
          label="Custom claims"
          description="Allow access only if specific claims in the token match predefined string values"
          isOn={values.customClaims !== null}
          isLast={isLast}
          onToggle={(isOn) => onChange({ customClaims: isOn ? [NEW_CLAIM] : null })}
        >
          <ClaimEntries
            claims={values.customClaims ?? []}
            errors={errors}
            onChange={(customClaims) => onChange({ customClaims })}
          />
        </TokenLimit>
        {listLimit(GATEWAY_LIST)}
      </SpaceBetween>
    </div>
  );
}
