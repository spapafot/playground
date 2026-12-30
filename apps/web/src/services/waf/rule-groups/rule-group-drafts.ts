import type { FieldTexts } from '../../../utils/edited-form';
import {
  findDescriptionError,
  findMetricNameError,
  findNameError,
  findReservedMetricNameError,
} from '../waf-fields';
import { MAX_CAPACITY } from '../waf-labels';
import type { CreateRuleGroupInput, RuleGroupDetail, RuleGroupSettings, Scope } from '../waf-types';

export interface NewRuleGroupDraft {
  name: string;
  scope: Scope;
  /** Null while it is the same as the name. */
  metricName: string | null;
  description: string;
  capacity: string;
}

export const EMPTY_RULE_GROUP_DRAFT: Readonly<NewRuleGroupDraft> = {
  name: '',
  scope: 'REGIONAL',
  metricName: null,
  description: '',
  capacity: '1',
};

export interface RuleGroupErrors {
  name?: string;
  metricName?: string;
  description?: string;
  capacity?: string;
}

export const hasRuleGroupErrors = (errors: RuleGroupErrors) => Object.values(errors).some(Boolean);

function findCapacityError(text: string): string | undefined {
  const capacity = Number(text);
  const isValid = Number.isInteger(capacity) && capacity >= 1 && capacity <= MAX_CAPACITY;
  return isValid ? undefined : `Enter a whole number from 1 to ${MAX_CAPACITY}.`;
}

export function findNewRuleGroupErrors(draft: NewRuleGroupDraft): RuleGroupErrors {
  return {
    name: findNameError(draft.name),
    metricName:
      draft.metricName === null
        ? findReservedMetricNameError(draft.name)
        : findMetricNameError(draft.metricName),
    description: findDescriptionError(draft.description),
    capacity: findCapacityError(draft.capacity),
  };
}

export function toRuleGroupInput(draft: NewRuleGroupDraft): CreateRuleGroupInput {
  const { name, scope, metricName, description, capacity } = draft;
  return {
    name,
    scope,
    metricName: metricName ?? name,
    description: description.trim() || null,
    capacity: Number(capacity),
    rules: [],
  };
}

/** The fields of the panel "Manage details". */
export interface RuleGroupSettingsDraft {
  description: string;
  metricName: string;
}

export function toRuleGroupSettings({ description, document }: RuleGroupDetail): RuleGroupSettings {
  return { description, metricName: document.VisibilityConfig?.MetricName ?? '' };
}

export function toRuleGroupSettingsDraft(ruleGroup: RuleGroupDetail): RuleGroupSettingsDraft {
  const { description, metricName } = toRuleGroupSettings(ruleGroup);
  return { description: description ?? '', metricName };
}

export function findRuleGroupSettingsErrors(draft: RuleGroupSettingsDraft): RuleGroupErrors {
  return {
    description: findDescriptionError(draft.description),
    metricName: findMetricNameError(draft.metricName),
  };
}

export function describeRuleGroupSettings(draft: RuleGroupSettingsDraft): FieldTexts {
  return { Description: draft.description, 'CloudWatch metric name': draft.metricName };
}
