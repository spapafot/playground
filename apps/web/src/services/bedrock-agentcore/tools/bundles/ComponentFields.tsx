import type { AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles, { type TilesProps } from '@cloudscape-design/components/tiles';

import { JsonEditor } from '../../../../components/JsonEditor';
import { CollapsibleSection } from '../../components/CollapsibleSection';
import { SuggestField, type SuggestionsQuery } from '../../components/SuggestField';
import { gatewayArn } from '../../runtime/agents/inbound-auth';
import { useAgentRuntimes } from '../../runtime/runtime-queries';
import { useGateways } from '../tools-queries';
import {
  componentName,
  type ComponentRow,
  type ComponentType,
  CUSTOM_NAME_CONSTRAINT,
} from './bundle-form';

const TYPE_TILES: TilesProps.TilesDefinition[] = [
  {
    value: 'runtime',
    label: 'Runtime',
    description:
      'Specify component configurations for agents or tools hosted on AgentCore Runtime.',
  },
  {
    value: 'gateway',
    label: 'Gateway',
    description: 'Specify component configurations for MCP tools hosted in AgentCore Gateway.',
  },
  {
    value: 'custom',
    label: 'Custom',
    description:
      'Specify component configurations for agents or tools not hosted on AgentCore Runtime.',
  },
];

const DEFINITION_DESCRIPTIONS: Record<ComponentType, string> = {
  runtime: 'Define key-value pairs for the agent. Its code reads them.',
  gateway: 'Define key-value pairs for the gateway.',
  custom:
    'Define key-value pairs for your custom component configuration. This JSON is free-form - use any structure your application expects.',
};

interface ComponentFieldsProps {
  row: ComponentRow;
  /** From 1. */
  position: number;
  idError: string | null | undefined;
  configurationError: string | null | undefined;
  /** What "Reset" puts back. */
  initialConfiguration: string;
  isRemovable: boolean;
  onChange: (changes: Partial<ComponentRow>) => void;
  onRemove: () => void;
}

type IdentifierFieldProps = Pick<ComponentFieldsProps, 'row' | 'position' | 'onChange'> & {
  errorText: string | undefined;
};

function useRuntimeOptions(): SuggestionsQuery {
  const query = useAgentRuntimes();
  return {
    ...query,
    data: query.data?.map(({ arn, name }) => ({ value: arn, description: name })),
  };
}

function useGatewayOptions(): SuggestionsQuery {
  const query = useGateways();
  const options: AutosuggestProps.Option[] | undefined = query.data?.map(({ id, name }) => ({
    value: gatewayArn(id),
    description: name,
  }));
  return { ...query, data: options };
}

function RuntimeField({ row, errorText, onChange }: IdentifierFieldProps) {
  return (
    <SuggestField
      label="Agent"
      placeholder="Choose an agent or enter its ARN"
      value={row.id}
      query={useRuntimeOptions()}
      errorText={errorText}
      onChange={(id) => onChange({ id })}
    />
  );
}

function GatewayField({ row, errorText, onChange }: IdentifierFieldProps) {
  return (
    <SuggestField
      label="Gateway"
      placeholder="Choose a gateway or enter its ARN"
      value={row.id}
      query={useGatewayOptions()}
      errorText={errorText}
      onChange={(id) => onChange({ id })}
    />
  );
}

function CustomNameField({ row, position, errorText, onChange }: IdentifierFieldProps) {
  return (
    <FormField
      label="Custom configuration name"
      constraintText={CUSTOM_NAME_CONSTRAINT}
      errorText={errorText}
    >
      <Input
        value={row.id}
        ariaLabel={`Custom configuration name of component ${position}`}
        onChange={({ detail }) => onChange({ id: detail.value })}
      />
    </FormField>
  );
}

const IDENTIFIER_FIELDS = {
  runtime: RuntimeField,
  gateway: GatewayField,
  custom: CustomNameField,
};

/** "Component configuration <n>" of a configuration bundle: what it configures, and how. */
export function ComponentFields({
  row,
  position,
  idError,
  configurationError,
  initialConfiguration,
  isRemovable,
  onChange,
  onRemove,
}: ComponentFieldsProps) {
  const IdentifierField = IDENTIFIER_FIELDS[row.type];
  const name = componentName(row);
  return (
    <CollapsibleSection
      header={`Component configuration ${position}${name && `: ${name}`}`}
      description="Components in a configuration bundle specify definitions of targets inside of the gateway. You can define multiple components for this configuration bundle."
      hasError={Boolean(idError || configurationError)}
      actions={
        <Button
          formAction="none"
          iconName="remove"
          ariaLabel={`Remove component ${position}`}
          disabled={!isRemovable}
          onClick={onRemove}
        />
      }
    >
      <SpaceBetween size="l">
        <FormField label="Component type" stretch>
          <Tiles
            items={TYPE_TILES}
            value={row.type}
            columns={3}
            // The identifiers of one type are no use for another
            onChange={({ detail }) => onChange({ type: detail.value as ComponentType, id: '' })}
          />
        </FormField>
        <IdentifierField
          row={row}
          position={position}
          errorText={idError ?? undefined}
          onChange={onChange}
        />
        <FormField
          label="Definition"
          description={DEFINITION_DESCRIPTIONS[row.type]}
          errorText={configurationError ?? undefined}
          stretch
        >
          <SpaceBetween size="xs">
            <Box textAlign="right">
              <Button
                formAction="none"
                ariaLabel={`Reset the definition of component ${position}`}
                onClick={() => onChange({ configuration: initialConfiguration })}
              >
                Reset
              </Button>
            </Box>
            <JsonEditor
              ariaLabel={`Definition of component ${position}`}
              value={row.configuration}
              onChange={(configuration) => onChange({ configuration })}
              height={160}
              validate
            />
          </SpaceBetween>
        </FormField>
      </SpaceBetween>
    </CollapsibleSection>
  );
}
