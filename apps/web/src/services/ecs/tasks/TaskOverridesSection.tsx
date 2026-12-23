import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import type { ContainerOverrideInput } from '../clusters/clusters-types';

export interface EnvironmentDraft {
  name: string;
  value: string;
}

export interface ContainerOverrideDraft {
  name: string;
  command: string;
  /**
   * The saved command. It is sent again while the text is unchanged, because a part that holds a
   * comma would be split when the text is read back.
   */
  savedCommand?: string[];
  environment: EnvironmentDraft[];
}

function formatCommand(command: readonly string[]): string {
  return command.join(',');
}

/** One draft per container of the task definition, with what is overridden already. */
export function toOverrideDrafts(
  containerNames: readonly string[],
  saved: readonly ContainerOverrideInput[] = [],
): ContainerOverrideDraft[] {
  return containerNames.map((name) => {
    const override = saved.find((candidate) => candidate.name === name);
    return {
      name,
      command: formatCommand(override?.command ?? []),
      savedCommand: override?.command,
      environment: override?.environment ?? [],
    };
  });
}

function toCommand({ command, savedCommand }: ContainerOverrideDraft): string[] {
  return savedCommand && command === formatCommand(savedCommand)
    ? savedCommand
    : parseCommand(command);
}

/** The console takes the command as comma-separated strings: "sh,-c,echo hello". */
export function parseCommand(command: string): string[] {
  return command.trim() ? command.split(',').map((part) => part.trim()) : [];
}

export function validateOverrides(drafts: readonly ContainerOverrideDraft[]): string[][] {
  return drafts.map((draft) =>
    draft.environment.map((variable, index) => {
      const name = variable.name.trim();
      if (!name) return 'Enter a variable name.';
      const isRepeated = draft.environment
        .slice(0, index)
        .some((other) => other.name.trim() === name);
      return isRepeated ? 'Variable names must be unique.' : '';
    }),
  );
}

export function toContainerOverrides(
  drafts: readonly ContainerOverrideDraft[],
): ContainerOverrideInput[] {
  return drafts
    .map((draft) => ({
      name: draft.name,
      command: toCommand(draft),
      environment: draft.environment.map((variable) => ({
        name: variable.name.trim(),
        value: variable.value,
      })),
    }))
    .filter((override) => override.command.length > 0 || override.environment.length > 0)
    .map((override) => ({
      name: override.name,
      command: override.command.length > 0 ? override.command : undefined,
      environment: override.environment.length > 0 ? override.environment : undefined,
    }));
}

interface TaskOverridesSectionProps {
  drafts: ContainerOverrideDraft[];
  errors: string[][];
  onChange: (drafts: ContainerOverrideDraft[]) => void;
}

/** "Task overrides - optional": the command and environment of each container. */
export function TaskOverridesSection({ drafts, errors, onChange }: TaskOverridesSectionProps) {
  function update(index: number, changes: Partial<ContainerOverrideDraft>): void {
    onChange(
      drafts.map((draft, draftIndex) => (draftIndex === index ? { ...draft, ...changes } : draft)),
    );
  }

  return (
    <ExpandableSection
      variant="container"
      headerText={
        <>
          Task overrides - <i>optional</i>
        </>
      }
      headerInfo={<InfoLink topic="Task overrides" />}
      headerDescription="Override the command and the environment variables of the containers for these tasks only."
    >
      {drafts.length === 0 ? (
        <Box color="text-body-secondary">Choose a task definition to override its containers.</Box>
      ) : (
        <SpaceBetween size="l">
          {drafts.map((draft, index) => (
            <SpaceBetween key={draft.name} size="s">
              <Header variant="h3">{draft.name}</Header>
              <FormField
                label="Command override"
                constraintText="Comma-separated, for example: sh,-c,echo hello"
              >
                <Input
                  ariaLabel={`Command override for ${draft.name}`}
                  value={draft.command}
                  onChange={({ detail }) => update(index, { command: detail.value })}
                />
              </FormField>
              <FormField label="Environment variable overrides" stretch>
                <AttributeEditor
                  items={draft.environment}
                  addButtonText="Add environment variable"
                  removeButtonText="Remove"
                  empty="No environment variable overrides."
                  definition={[
                    {
                      label: 'Key',
                      control: (variable, variableIndex) => (
                        <Input
                          ariaLabel={`Environment variable ${variableIndex + 1} key for ${draft.name}`}
                          value={variable.name}
                          onChange={({ detail }) =>
                            update(index, {
                              environment: draft.environment.map((item, itemIndex) =>
                                itemIndex === variableIndex
                                  ? { ...item, name: detail.value }
                                  : item,
                              ),
                            })
                          }
                        />
                      ),
                      errorText: (_variable, variableIndex) =>
                        errors[index]?.[variableIndex] || undefined,
                    },
                    {
                      label: 'Value',
                      control: (variable, variableIndex) => (
                        <Input
                          ariaLabel={`Environment variable ${variableIndex + 1} value for ${draft.name}`}
                          value={variable.value}
                          onChange={({ detail }) =>
                            update(index, {
                              environment: draft.environment.map((item, itemIndex) =>
                                itemIndex === variableIndex
                                  ? { ...item, value: detail.value }
                                  : item,
                              ),
                            })
                          }
                        />
                      ),
                    },
                  ]}
                  onAddButtonClick={() =>
                    update(index, { environment: [...draft.environment, { name: '', value: '' }] })
                  }
                  onRemoveButtonClick={({ detail }) =>
                    update(index, {
                      environment: draft.environment.filter(
                        (_item, itemIndex) => itemIndex !== detail.itemIndex,
                      ),
                    })
                  }
                />
              </FormField>
            </SpaceBetween>
          ))}
        </SpaceBetween>
      )}
    </ExpandableSection>
  );
}
