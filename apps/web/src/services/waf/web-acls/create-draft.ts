import {
  type ActionDraft,
  type ActionErrors,
  findActionErrors,
  hasActionErrors,
  newActionDraft,
  toAction,
} from '../rules/action-draft';
import { newManagedGroupRule } from '../rules/new-rule';
import {
  findDescriptionError,
  findMetricNameError,
  findNameError,
  findReservedMetricNameError,
} from '../waf-fields';
import type { CreateWebAclInput, ManagedRuleGroup, ResourceCandidate, Scope } from '../waf-types';

export interface CreateDraft {
  scope: Scope;
  resources: ResourceCandidate[];
  managedGroups: ManagedRuleGroup[];
  name: string;
  description: string;
  defaultAction: ActionDraft;
  cloudWatchMetrics: boolean;
  /** Null while it is the same as the name. */
  metricName: string | null;
  sampledRequests: boolean;
}

export const EMPTY_CREATE_DRAFT: CreateDraft = {
  scope: 'REGIONAL',
  resources: [],
  managedGroups: [],
  name: '',
  description: '',
  defaultAction: newActionDraft('Allow'),
  cloudWatchMetrics: true,
  metricName: null,
  sampledRequests: true,
};

export interface CreateErrors {
  name?: string;
  description?: string;
  defaultAction: ActionErrors;
  metricName?: string;
}

export function findCreateErrors(draft: CreateDraft): CreateErrors {
  const { name, description, defaultAction, metricName } = draft;
  return {
    name: findNameError(name),
    description: findDescriptionError(description),
    defaultAction: findActionErrors(defaultAction),
    metricName:
      metricName === null ? findReservedMetricNameError(name) : findMetricNameError(metricName),
  };
}

export function hasCreateErrors(errors: CreateErrors): boolean {
  const { name, description, metricName, defaultAction } = errors;
  return Boolean(name ?? description ?? metricName) || hasActionErrors(defaultAction);
}

export function toCreateInput(draft: CreateDraft): CreateWebAclInput {
  const { scope, name, description, cloudWatchMetrics, sampledRequests } = draft;
  return {
    scope,
    name,
    description: description.trim() || null,
    defaultAction: toAction(draft.defaultAction),
    cloudWatchMetrics,
    sampledRequests,
    metricName: draft.metricName ?? name,
    rules: draft.managedGroups.map((group) => newManagedGroupRule(group.vendorName, group.name)),
    resources: draft.resources.map(({ arn, webAcl }) => ({ arn, webAclArn: webAcl?.arn ?? null })),
  };
}
