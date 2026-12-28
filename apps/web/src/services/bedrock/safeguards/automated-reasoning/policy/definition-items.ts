import type { PolicyDefinition, QualityReport } from '../../safeguards-types';

export type DefinitionType = PolicyDefinition['types'][number];
export type DefinitionVariable = PolicyDefinition['variables'][number];
export type DefinitionRule = PolicyDefinition['rules'][number];

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const RULE_ID_CHARACTERS = `${LETTERS}0123456789`;
const RULE_ID_LENGTH = 12;

const MAX_NAME_LENGTH = 64;
export const MAX_ITEM_DESCRIPTION_LENGTH = 1024;
export const MAX_EXPRESSION_LENGTH = 2048;

/** How many users of a variable or a type a text names. */
const MAX_USERS_NAMED = 3;

/** What Bedrock takes as the name of a variable, a type or a value of a type. */
const NAME_PATTERN = /^\p{L}[\p{L}\p{M}0-9_]*( [\p{L}\p{M}0-9_]+)*$/u;

/** The types that every policy has: the value to store, its label and other stored spellings. */
const BUILT_IN_TYPES = [
  { value: 'BOOL', label: 'Boolean', spellings: ['BOOL', 'BOOLEAN'] },
  { value: 'INT', label: 'Integer', spellings: ['INT', 'INTEGER'] },
  { value: 'REAL', label: 'Number', spellings: ['REAL', 'NUMBER'] },
];

export const BUILT_IN_TYPE_OPTIONS = BUILT_IN_TYPES.map(({ value, label }) => ({ value, label }));

/** "Boolean" for BOOL or bool; the name of a custom type stays as it is. */
export function variableTypeLabel(type: string, customTypes: readonly DefinitionType[]): string {
  if (customTypes.some(({ name }) => name === type)) return type;
  const builtIn = BUILT_IN_TYPES.find(({ spellings }) => spellings.includes(type.toUpperCase()));
  return builtIn?.label ?? type;
}

/** The rule in plain words, or its formal logic when it has none. */
export function ruleText({ expression, alternateExpression }: DefinitionRule): string {
  return alternateExpression || expression;
}

/** Bedrock wants 12 characters, A-Z and 0-9, with a letter first. */
export function newRuleId(): string {
  const randomNumbers = crypto.getRandomValues(new Uint32Array(RULE_ID_LENGTH));
  return Array.from(randomNumbers, (number, position) => {
    const characters = position === 0 ? LETTERS : RULE_ID_CHARACTERS;
    return characters.charAt(number % characters.length);
  }).join('');
}

/** Checks the name of a variable, a type or a value. The other names are those of its kind. */
export function nameError(name: string, otherNames: readonly string[]): string | undefined {
  if (!name) return 'Enter a name.';
  if (!NAME_PATTERN.test(name)) {
    return 'Start with a letter, then use letters, numbers, underscores and single spaces.';
  }
  if (name.length > MAX_NAME_LENGTH) return `Use up to ${MAX_NAME_LENGTH} characters.`;
  return otherNames.includes(name) ? `${name} is already in use.` : undefined;
}

export function descriptionError(description: string): string | undefined {
  return description.length > MAX_ITEM_DESCRIPTION_LENGTH
    ? `Use up to ${MAX_ITEM_DESCRIPTION_LENGTH.toLocaleString('en-US')} characters.`
    : undefined;
}

function putItem<Item>(
  items: readonly Item[],
  isReplaced: (item: Item) => boolean,
  item: Item,
): Item[] {
  return items.some(isReplaced)
    ? items.map((current) => (isReplaced(current) ? item : current))
    : [...items, item];
}

/** The definition with this rule in place of the one with its ID, or added. */
export function withRule(definition: PolicyDefinition, rule: DefinitionRule): PolicyDefinition {
  return { ...definition, rules: putItem(definition.rules, ({ id }) => id === rule.id, rule) };
}

/** `openedName` is the name of the variable that this one replaces. */
export function withVariable(
  definition: PolicyDefinition,
  variable: DefinitionVariable,
  openedName: string | undefined,
): PolicyDefinition {
  return {
    ...definition,
    variables: putItem(definition.variables, ({ name }) => name === openedName, variable),
  };
}

/** Variables of a type that gets another name follow it. */
export function withType(
  definition: PolicyDefinition,
  type: DefinitionType,
  openedName: string | undefined,
): PolicyDefinition {
  return {
    ...definition,
    types: putItem(definition.types, ({ name }) => name === openedName, type),
    variables: definition.variables.map((variable) =>
      variable.type === openedName ? { ...variable, type: type.name } : variable,
    ),
  };
}

export type DefinitionItemKind = 'rule' | 'variable' | 'type';

/** `name` is the ID of a rule. */
export function withoutItem(
  definition: PolicyDefinition,
  kind: DefinitionItemKind,
  name: string,
): PolicyDefinition {
  const { rules, variables, types } = definition;
  if (kind === 'rule') return { ...definition, rules: rules.filter(({ id }) => id !== name) };
  if (kind === 'variable') {
    return { ...definition, variables: variables.filter((variable) => variable.name !== name) };
  }
  return { ...definition, types: types.filter((type) => type.name !== name) };
}

/** The IDs of the rules whose logic has this variable. */
export function rulesWithVariable({ rules }: PolicyDefinition, variableName: string): string[] {
  const escapedName = variableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wholeName = new RegExp(`(?<![\\p{L}\\p{M}0-9_])${escapedName}(?![\\p{L}\\p{M}0-9_])`, 'u');
  return rules.filter(({ expression }) => wholeName.test(expression)).map(({ id }) => id);
}

export function variablesOfType({ variables }: PolicyDefinition, typeName: string): string[] {
  return variables.filter(({ type }) => type === typeName).map(({ name }) => name);
}

/** "A", "A and B" or "A, B, C and 4 more". */
function nameText(names: readonly string[]): string {
  const shown = names.slice(0, MAX_USERS_NAMED);
  const hiddenCount = names.length - shown.length;
  const last = hiddenCount > 0 ? `${hiddenCount} more` : shown.pop();
  return shown.length > 0 ? `${shown.join(', ')} and ${last}` : String(last);
}

/** Why the item can't be deleted: Bedrock refuses a definition that names a missing part. */
export function deletionBlockedReason(
  definition: PolicyDefinition,
  kind: DefinitionItemKind,
  name: string,
): string | undefined {
  if (kind === 'rule') return undefined;
  const users =
    kind === 'variable' ? rulesWithVariable(definition, name) : variablesOfType(definition, name);
  if (users.length === 0) return undefined;
  const userLabel = kind === 'variable' ? 'rule' : 'variable';
  return `Used by the ${users.length === 1 ? userLabel : `${userLabel}s`} ${nameText(users)}.`;
}

/** What the quality report of a build says about one item. */
export function itemIssues(
  report: QualityReport | null | undefined,
  kind: DefinitionItemKind,
  name: string,
): string[] {
  if (!report) return [];
  if (kind === 'rule') return report.conflictingRules.includes(name) ? ['Conflicting rule'] : [];
  if (kind === 'variable') return report.unusedVariables.includes(name) ? ['Unused variable'] : [];
  // The report names every value of an unused type too
  if (report.unusedTypes.includes(name)) return ['Unused type'];
  const unusedValues = report.unusedTypeValues.filter(({ typeName }) => typeName === name);
  if (unusedValues.length === 0) return [];
  return [`Unused: ${unusedValues.map(({ valueName }) => valueName).join(', ')}`];
}
