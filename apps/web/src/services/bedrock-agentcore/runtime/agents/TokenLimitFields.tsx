import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useId } from 'react';

import { DEFAULT_REGION } from '../../../../config';
import { KindEntries } from '../../components/KindEntries';
import { useGateways } from '../../tools/tools-queries';
import {
  type ClaimDraft,
  countTokenLimits,
  gatewayArn,
  type GatewayEntry,
  type GatewayKind,
  type InboundAuthErrors,
  type InboundAuthValues,
  MAX_ALLOWED_GATEWAYS,
  NEW_CLAIM,
  NEW_GATEWAY,
  OPERATORS_OF_TYPE,
  type TextList,
} from './inbound-auth';

interface TokenLimitFieldsProps {
  values: InboundAuthValues;
  errors: InboundAuthErrors | null;
  onChange: (changes: Partial<InboundAuthValues>) => void;
}

interface ListTexts {
  list: TextList;
  label: string;
  description: string;
  entryLabel: string;
  addLabel: string;
  placeholder: string;
}

const TEXT_LIMITS: readonly ListTexts[] = [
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
    placeholder: 'E.g. Client-scope-1',
  },
];

const GATEWAY_KIND_LABELS: Record<GatewayKind, string> = {
  ARN: 'ARN',
  WORKLOAD_IDENTITY: 'Workload Identity',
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

function GatewayArnInput({
  value,
  ariaLabel,
  onChange,
}: {
  value: string;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  const { data: gateways = [], isPending, error } = useGateways();
  return (
    <Autosuggest
      value={value}
      ariaLabel={ariaLabel}
      placeholder={`E.g. arn:aws:bedrock-agentcore:${DEFAULT_REGION}:...`}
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

function GatewayEntries({
  entries,
  errorText,
  onChange,
}: {
  entries: GatewayEntry[];
  errorText: string | null | undefined;
  onChange: (entries: GatewayEntry[]) => void;
}) {
  return (
    <KindEntries
      entries={entries}
      onChange={onChange}
      kindLabels={GATEWAY_KIND_LABELS}
      newEntry={NEW_GATEWAY}
      noun="gateway"
      maxEntries={MAX_ALLOWED_GATEWAYS}
      remainingText={(remaining) => `Add up to ${remaining} more gateways`}
      errorText={errorText}
    >
      {({ kind, text }, index, onText) => {
        const ariaLabel = `Gateway ${index + 1}`;
        return kind === 'ARN' ? (
          <GatewayArnInput value={text} ariaLabel={ariaLabel} onChange={onText} />
        ) : (
          <Input
            value={text}
            ariaLabel={ariaLabel}
            placeholder="Enter workload identity"
            onChange={({ detail }) => onText(detail.value)}
          />
        );
      }}
    </KindEntries>
  );
}

function ListEntries({
  texts: { entryLabel, addLabel, placeholder },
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
            control: (entry, index) => (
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
      additionalInfo={
        claims.some(({ operator }) => operator === 'CONTAINS_ANY') &&
        'Separate the values of Contains any of with commas.'
      }
      definition={[
        {
          label: 'Name',
          control: ({ name }, index) => (
            <Input
              value={name}
              placeholder="E.g. Client-name-1"
              onChange={({ detail }) => update(index, { name: detail.value })}
            />
          ),
          errorText: (_claim, index) => errors?.claimNames[index],
        },
        {
          label: 'String type',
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
          label: 'Operator',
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
          label: 'Value',
          control: ({ valueText }, index) => (
            <Input
              value={valueText}
              placeholder="E.g. string-1"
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

/** "JWT Authorization Configuration": what a token has to say. */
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
        {TEXT_LIMITS.map(listLimit)}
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
        <TokenLimit
          label="Allowed gateways"
          description="Allow only specific gateways access to this runtime. Specify the gateway using their ARN or Workload Identity."
          isOn={values.allowedGateways !== null}
          isLast={isLast}
          onToggle={(isOn) => onChange({ allowedGateways: isOn ? [NEW_GATEWAY] : null })}
        >
          <GatewayEntries
            entries={values.allowedGateways ?? []}
            errorText={errors?.lists.allowedGateways}
            onChange={(allowedGateways) => onChange({ allowedGateways })}
          />
        </TokenLimit>
      </SpaceBetween>
    </div>
  );
}
