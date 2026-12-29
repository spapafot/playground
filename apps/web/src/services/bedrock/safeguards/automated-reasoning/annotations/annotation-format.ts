import type { PolicyDefinition } from '../../safeguards-types';
import type { PolicyAnnotation } from './annotations-api';

const TYPE_LABELS: Record<string, string> = {
  addType: 'Add custom variable type',
  updateType: 'Update custom variable type',
  deleteType: 'Delete custom variable type',
  addVariable: 'Add variable',
  updateVariable: 'Update variable',
  deleteVariable: 'Delete variable',
  addRule: 'Add rule',
  updateRule: 'Update rule',
  deleteRule: 'Delete rule',
  addRuleFromNaturalLanguage: 'Add rule from natural language',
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

export interface AnnotationField {
  label: string;
  value: string;
}

/** What the card of an annotation shows; "rules" are those that it can name. */
export function annotationFields(
  annotation: PolicyAnnotation,
  rules: PolicyDefinition['rules'],
): AnnotationField[] {
  const { type, details } = annotation;
  const ruleIds = annotatedRules(annotation);
  const fields: AnnotationField[] = ruleIds.length
    ? [{ label: 'ID', value: ruleIds.join(', ') }]
    : [];
  const textMember = TEXT_MEMBERS[type];
  if (textMember !== undefined) {
    const label = textMember === 'feedback' ? 'Feedback' : 'Rule';
    return [...fields, { label, value: annotationText(annotation) }];
  }
  if (type === 'deleteRule') {
    const rule = rules.find(({ id }) => id === ruleIds[0]);
    if (rule) fields.push({ label: 'Rule', value: rule.alternateExpression ?? rule.expression });
    return fields;
  }
  if (typeof details.name === 'string') fields.push({ label: 'Name', value: details.name });
  const others = Object.entries(details).filter(([key]) => key !== 'name' && key !== 'ruleId');
  if (others.length > 0) {
    fields.push({ label: 'Details', value: JSON.stringify(Object.fromEntries(others)) });
  }
  return fields;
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
