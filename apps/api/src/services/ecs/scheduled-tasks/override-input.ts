import type { RuleTarget, RuleTargetInput } from '../../eventbridge/rules/rule-target.js';
import type { ContainerOverrideInput } from '../ecs-common.js';

/** A container override as RunTask takes it. A rule made elsewhere can set more, such as cpu. */
type StoredOverride = ContainerOverrideInput & Record<string, unknown>;

interface StoredInput extends Record<string, unknown> {
  containerOverrides?: StoredOverride[];
}

function parseInput(input: RuleTarget['input']): StoredInput {
  if (input?.type !== 'constant') return {};
  const value: unknown = JSON.parse(input.text);
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as StoredInput)
    : {};
}

/** The overrides EventBridge hands to RunTask: they sit in the constant input of the target. */
export function readContainerOverrides(input: RuleTarget['input']): ContainerOverrideInput[] {
  return (parseInput(input).containerOverrides ?? []).map(({ name, command, environment }) => ({
    name,
    command,
    environment,
  }));
}

function hasSettings(override: StoredOverride): boolean {
  return Object.entries(override).some(([key, value]) => key !== 'name' && value !== undefined);
}

/**
 * The target input with the given commands and variables. Whatever else the input overrides stays,
 * except for containers the task definition doesn't have: RunTask would refuse those.
 */
export function toOverrideInput(
  current: RuleTarget['input'],
  overrides: ContainerOverrideInput[],
  containerNames: readonly string[],
): RuleTargetInput['input'] {
  const stored = parseInput(current);
  const containerOverrides = containerNames
    .map((name): StoredOverride => {
      const override = overrides.find((candidate) => candidate.name === name);
      return {
        ...stored.containerOverrides?.find((candidate) => candidate.name === name),
        name,
        command: override?.command,
        environment: override?.environment,
      };
    })
    .filter(hasSettings);
  const input: StoredInput = {
    ...stored,
    containerOverrides: containerOverrides.length > 0 ? containerOverrides : undefined,
  };
  if (Object.values(input).every((value) => value === undefined)) {
    return current?.type === 'constant' ? undefined : (current ?? undefined);
  }
  return { type: 'constant', text: JSON.stringify(input) };
}
