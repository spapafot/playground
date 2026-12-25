import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { ModelField } from '../components/ModelField';
import { ServiceRoleField } from '../components/ServiceRoleField';
import { useMemories } from '../identity-memory/identity-memory-queries';
import { useBrowsers, useGateways } from '../tools/tools-queries';
import { type HarnessFormErrors, type HarnessFormValues, NAME_CONSTRAINT } from './harness-form';
import { formatModel, formatToolResource, formatToolType, resourceId } from './harness-format';
import type { Harness, HarnessMemoryType, HarnessTool } from './harness-types';

interface HarnessFormFieldsProps {
  values: HarnessFormValues;
  /** The errors to show: null until the first submit. */
  errors: HarnessFormErrors | null;
  onChange: (changes: Partial<HarnessFormValues>) => void;
  /** On the edit form: the harness that the form changes. */
  storedHarness?: Harness;
  defaultRoleName: string;
}

function optionalLabel(label: string) {
  return (
    <>
      {label} - <i>optional</i>
    </>
  );
}

const MEMORY_OPTIONS: { value: HarnessMemoryType; label: string; description: string }[] = [
  {
    value: 'MANAGED',
    label: 'Managed memory',
    description: 'The service creates a memory for this harness.',
  },
  {
    value: 'EXISTING',
    label: 'Existing memory',
    description: 'The harness uses a memory of yours.',
  },
  { value: 'DISABLED', label: 'No memory', description: 'Sessions are not remembered.' },
];

/** The tools that can be added, then those of the harness that only another client can add. */
function useToolOptions(storedTools: readonly HarnessTool[]): {
  options: MultiselectProps.OptionGroup[];
  isLoading: boolean;
  hasError: boolean;
} {
  const browsers = useBrowsers();
  const gateways = useGateways();
  const options: MultiselectProps.OptionGroup[] = [
    {
      label: 'Browsers',
      options: [
        { value: 'agentcore_browser:', label: 'Browser', description: 'AWS built-in' },
        ...(browsers.data ?? [])
          .filter(({ builtIn }) => !builtIn)
          .map(({ id, name }) => ({
            value: `agentcore_browser:${id}`,
            label: name,
            description: id,
          })),
      ],
    },
    {
      label: 'Code interpreters',
      options: [
        {
          value: 'agentcore_code_interpreter:',
          label: 'Code interpreter',
          description: 'AWS built-in',
        },
      ],
    },
    {
      label: 'Gateways',
      options: (gateways.data ?? []).map(({ id, name }) => ({
        value: `agentcore_gateway:${id}`,
        label: name,
        description: id,
      })),
    },
  ];
  const offeredKeys = new Set(
    options.flatMap((group) => group.options.map(({ value }) => value ?? '')),
  );
  const others = storedTools.filter(({ key }) => !offeredKeys.has(key));
  return {
    options: [
      ...options,
      ...(others.length > 0
        ? [
            {
              label: 'Other tools of this harness',
              options: others.map((tool) => ({
                value: tool.key,
                label: tool.name ?? formatToolResource(tool),
                description: formatToolType(tool.type),
              })),
            },
          ]
        : []),
    ],
    isLoading: browsers.isPending || gateways.isPending,
    hasError: Boolean(browsers.error ?? gateways.error),
  };
}

function ToolsField({
  toolKeys,
  storedTools,
  onChange,
}: {
  toolKeys: string[];
  storedTools: readonly HarnessTool[];
  onChange: (toolKeys: string[]) => void;
}) {
  const { options, isLoading, hasError } = useToolOptions(storedTools);
  const known = options.flatMap((group) => group.options);
  return (
    <FormField
      label={optionalLabel('Tools')}
      description="What the agent can use to answer: browsers, the code interpreter and your gateways."
    >
      <Multiselect
        placeholder="Choose tools"
        selectedOptions={toolKeys.map(
          (key) => known.find(({ value }) => value === key) ?? { value: key, label: key },
        )}
        options={options}
        filteringType="auto"
        statusType={isLoading ? 'loading' : hasError ? 'error' : 'finished'}
        loadingText="Loading tools"
        errorText="The browsers and gateways could not be loaded."
        onChange={({ detail }) => onChange(detail.selectedOptions.map(({ value }) => value ?? ''))}
      />
    </FormField>
  );
}

function MemoryFields({
  values,
  errors,
  onChange,
}: Pick<HarnessFormFieldsProps, 'values' | 'errors' | 'onChange'>) {
  const { data: memories, isPending, error } = useMemories();
  const selected = memories?.find(({ arn }) => arn === values.memoryArn);
  return (
    <SpaceBetween size="l">
      <FormField label="Memory">
        <RadioGroup
          value={values.memoryType}
          items={MEMORY_OPTIONS}
          onChange={({ detail }) => onChange({ memoryType: detail.value as HarnessMemoryType })}
        />
      </FormField>
      {values.memoryType === 'EXISTING' && (
        <FormField label="Memory resource" errorText={errors?.memoryArn}>
          <Select
            placeholder="Choose a memory"
            selectedOption={
              values.memoryArn
                ? {
                    value: values.memoryArn,
                    label: selected?.name ?? resourceId(values.memoryArn),
                  }
                : null
            }
            options={(memories ?? []).map(({ arn, id, name }) => ({
              value: arn,
              label: name,
              description: id,
            }))}
            filteringType="auto"
            statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
            loadingText="Loading memories"
            errorText="The memories could not be loaded."
            empty="No memories"
            onChange={({ detail }) => onChange({ memoryArn: detail.selectedOption.value ?? '' })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

/** A model of another provider stays until the user picks one of Amazon Bedrock. */
function modelDescription(storedHarness: Harness | undefined): string | undefined {
  const model = storedHarness?.model;
  if (!model || model.provider === 'BEDROCK') return undefined;
  return `The harness uses ${formatModel(model)}. A model of Amazon Bedrock takes its place.`;
}

/** Built without a capture. The containers of the create and the edit form. */
export function HarnessFormFields({
  values,
  errors,
  onChange,
  storedHarness,
  defaultRoleName,
}: HarnessFormFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Harness details</Header>}>
        <SpaceBetween size="l">
          {!storedHarness && (
            <FormField
              label="Harness name"
              constraintText={NAME_CONSTRAINT}
              errorText={errors?.name}
            >
              <Input
                value={values.name}
                placeholder="Enter harness name"
                onChange={({ detail }) => onChange({ name: detail.value })}
              />
            </FormField>
          )}
          <ModelField
            value={values.modelId}
            onChange={(modelId) => onChange({ modelId })}
            errorText={errors?.modelId}
            description={modelDescription(storedHarness)}
          />
          <FormField
            label={optionalLabel('System prompt')}
            description="Tells the model what the agent is for and how it answers."
          >
            <Textarea
              value={values.systemPrompt}
              placeholder="Enter system prompt"
              rows={6}
              onChange={({ detail }) => onChange({ systemPrompt: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Tools and memory</Header>}>
        <SpaceBetween size="l">
          <ToolsField
            toolKeys={values.toolKeys}
            storedTools={storedHarness?.tools ?? []}
            onChange={(toolKeys) => onChange({ toolKeys })}
          />
          <MemoryFields values={values} errors={errors} onChange={onChange} />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The service role that the harness assumes to reach other AWS resources."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          onChange={(role) => onChange({ role })}
          defaultRoleName={defaultRoleName}
          errorText={errors?.role}
        />
      </Container>
      <Container
        header={
          <Header variant="h2" description="When the agent has to stop working on a request.">
            Limits
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Maximum iterations"
            description="How often the agent can call the model for one request."
            errorText={errors?.maxIterations}
          >
            <Input
              value={values.maxIterations}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ maxIterations: detail.value })}
            />
          </FormField>
          <FormField
            label={optionalLabel('Maximum tokens')}
            description="How many tokens the model can write in one iteration."
            errorText={errors?.maxTokens}
          >
            <Input
              value={values.maxTokens}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ maxTokens: detail.value })}
            />
          </FormField>
          <FormField label="Timeout" constraintText="In seconds." errorText={errors?.timeout}>
            <Input
              value={values.timeout}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ timeout: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
