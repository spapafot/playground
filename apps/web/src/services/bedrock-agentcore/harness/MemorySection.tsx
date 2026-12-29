import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles, { type TilesProps } from '@cloudscape-design/components/tiles';
import Toggle from '@cloudscape-design/components/toggle';

import { CollapsibleSection } from '../components/CollapsibleSection';
import { useMemories } from '../identity-memory/identity-memory-queries';
import type { Memory } from '../identity-memory/identity-memory-types';
import './harness-form.css';
import type { HarnessFormErrors, HarnessFormValues } from './harness-form';
import { managedMemoryId, resourceId } from './harness-format';
import type { Harness, HarnessMemoryType } from './harness-types';

interface MemorySectionProps {
  values: HarnessFormValues;
  errors: HarnessFormErrors | null;
  onChange: (changes: Partial<HarnessFormValues>) => void;
  /** On the update form: the harness that the form changes. */
  storedHarness?: Harness;
}

function memoryTiles(managedId: string | null): TilesProps.TilesDefinition[] {
  return [
    managedId
      ? {
          value: 'MANAGED',
          label: 'Memory managed by Harness',
          description: `The harness keeps the memory ${managedId}, which the service made for it.`,
        }
      : {
          value: 'MANAGED',
          label: 'Create new Memory (managed by Harness)',
          description:
            'Enable automatic long-term memory provisioning in the Harness to persist and retrieve conversation history across sessions.',
        },
    {
      value: 'EXISTING',
      label: 'Use existing Memory resource',
      description:
        'Select an existing AgentCore Memory instance to persist and retrieve conversation history across sessions.',
    },
  ];
}

/**
 * The newest memory that the service made for a harness of this name and that no harness manages
 * any more. The service has no way to manage it again, but the harness can use it.
 */
function earlierMemory(memories: readonly Memory[], harness: Harness): Memory | undefined {
  return memories
    .filter(({ name, status }) => name === `harness_${harness.name}` && status !== 'DELETING')
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
}

function MemoryType({ values, errors, onChange, storedHarness }: MemorySectionProps) {
  const { data: memories, isPending, error } = useMemories();
  const managedId = managedMemoryId(storedHarness?.memory);
  const selected = memories?.find(({ arn }) => arn === values.memoryArn);
  const getsNewMemory = values.memoryType === 'MANAGED' && storedHarness && !managedId;
  const earlier = getsNewMemory ? earlierMemory(memories ?? [], storedHarness) : undefined;
  return (
    <SpaceBetween size="l">
      <FormField label="Memory type" stretch>
        <Tiles
          columns={2}
          value={values.memoryType}
          items={memoryTiles(managedId)}
          onChange={({ detail }) => onChange({ memoryType: detail.value as HarnessMemoryType })}
        />
      </FormField>
      {earlier && (
        <Alert
          type="info"
          header={`The memory ${earlier.id} is still there`}
          action={
            <Button
              formAction="none"
              onClick={() => onChange({ memoryType: 'EXISTING', memoryArn: earlier.arn })}
            >
              Use this memory
            </Button>
          }
        >
          The service made it for a harness of this name. A new managed memory starts empty. To go
          on with what is in this one, use it as an existing memory.
        </Alert>
      )}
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

/** "Memory - optional": what the harness remembers of its sessions. */
export function MemorySection(props: MemorySectionProps) {
  const { values, errors, onChange, storedHarness } = props;
  const managedId = managedMemoryId(storedHarness?.memory);
  const isEnabled = values.memoryType !== 'DISABLED';
  return (
    <CollapsibleSection
      header="Memory"
      isOptional
      startsOpen={false}
      count={isEnabled ? 1 : 0}
      description="Memory stores short-term events and long-term memory records (if configured), allowing Harness to remember conversations, improve task execution, and provide personalized responses across sessions."
      hasError={Boolean(errors?.memoryArn)}
    >
      <SpaceBetween size="m">
        <Toggle
          checked={isEnabled}
          onChange={({ detail }) => {
            const enabledType = values.memoryArn ? 'EXISTING' : 'MANAGED';
            onChange({ memoryType: detail.checked ? enabledType : 'DISABLED' });
          }}
        >
          Enable Memory
        </Toggle>
        {isEnabled && (
          <div className="harness-toggled-fields">
            <MemoryType {...props} />
          </div>
        )}
        {managedId && values.memoryType !== 'MANAGED' && (
          <Box color="text-body-secondary">
            {`The memory ${managedId} stays, with everything in it.`}
          </Box>
        )}
      </SpaceBetween>
    </CollapsibleSection>
  );
}
