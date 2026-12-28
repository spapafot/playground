import type { PolicyAnnotation } from './annotations-api';

const TYPE_LABELS: Record<string, string> = {
  addType: 'Add a type',
  updateType: 'Update a type',
  deleteType: 'Delete a type',
  addVariable: 'Add a variable',
  updateVariable: 'Update a variable',
  deleteVariable: 'Delete a variable',
  addRule: 'Add a rule',
  updateRule: 'Update a rule',
  deleteRule: 'Delete a rule',
  addRuleFromNaturalLanguage: 'Add a rule from natural language',
  updateFromRulesFeedback: 'Feedback on rules',
  updateFromScenarioFeedback: 'Feedback on a scenario',
  ingestContent: 'Ingest content',
};

/** The members that hold the text of a kind that is written in natural language. */
const TEXT_MEMBERS: Record<string, string> = {
  addRuleFromNaturalLanguage: 'naturalLanguage',
  updateFromRulesFeedback: 'feedback',
  updateFromScenarioFeedback: 'feedback',
};

/** The kinds that name an existing variable or type. */
const VARIABLE_CHANGES = new Set(['updateVariable', 'deleteVariable']);
const TYPE_CHANGES = new Set(['updateType', 'deleteType']);

export function annotationTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

/** The text of an annotation; the other kinds as JSON. */
export function annotationText({ type, details }: PolicyAnnotation): string {
  const text = details[TEXT_MEMBERS[type] ?? ''];
  return typeof text === 'string' ? text : JSON.stringify(details);
}

export function annotatedRules({ details }: PolicyAnnotation): string[] {
  const ids = [details.ruleIds, details.ruleId].flat();
  return ids.filter((id): id is string => typeof id === 'string');
}

/** How many annotations are about this rule (by its ID), variable or type (by its name). */
export function annotationCount(
  annotations: readonly PolicyAnnotation[],
  kind: 'rule' | 'variable' | 'type',
  name: string,
): number {
  if (kind === 'rule') {
    return annotations.filter((annotation) => annotatedRules(annotation).includes(name)).length;
  }
  const changes = kind === 'variable' ? VARIABLE_CHANGES : TYPE_CHANGES;
  return annotations.filter(({ type, details }) => changes.has(type) && details.name === name)
    .length;
}
