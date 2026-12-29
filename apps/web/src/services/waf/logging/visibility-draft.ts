import { changedFields } from '../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { findMetricNameError } from '../waf-fields';
import type {
  SettingsEdit,
  VisibilityConfig,
  VisibilitySettings,
  WebAclDetail,
} from '../waf-types';

/** The place of the web ACL itself among its rules. No rule has an empty name. */
export const DEFAULT_ACTION = '';

/** What is kept of the requests, by the rule that decides about them. */
export type VisibilityDraft = Record<string, VisibilitySettings>;

export function ruleLabel(name: string): string {
  return name === DEFAULT_ACTION ? 'Default action' : name;
}

const toSettings = (config: VisibilityConfig | undefined): VisibilitySettings => ({
  sampledRequests: config?.SampledRequestsEnabled ?? false,
  cloudWatchMetrics: config?.CloudWatchMetricsEnabled ?? false,
  metricName: config?.MetricName ?? '',
});

export function toVisibilityDraft({ document }: WebAclDetail): VisibilityDraft {
  return Object.fromEntries([
    [DEFAULT_ACTION, toSettings(document.VisibilityConfig)],
    ...(document.Rules ?? []).map((rule) => [rule.Name, toSettings(rule.VisibilityConfig)]),
  ]);
}

/** Every rule with sampled requests on or off. */
export function withSampledRequests(
  draft: VisibilityDraft,
  sampledRequests: boolean,
): VisibilityDraft {
  return Object.fromEntries(
    Object.entries(draft).map(([name, settings]) => [name, { ...settings, sampledRequests }]),
  );
}

/** Each setting that the user changed, on top of the rules as they are now. */
export function reapplyVisibility(
  opened: VisibilityDraft,
  current: VisibilityDraft,
  reopened: VisibilityDraft,
): VisibilityDraft {
  return Object.fromEntries(
    Object.entries(reopened).map(([name, stored]) => {
      const [before, now] = [opened[name], current[name]];
      return [name, before && now ? reapplyFields(before, now, stored) : stored];
    }),
  );
}

/** Only the settings that the user changed. */
export function toVisibilityEdit(opened: VisibilityDraft, values: VisibilityDraft): SettingsEdit {
  const changes = Object.entries(values).flatMap(([name, settings]) => {
    const loaded = opened[name] ?? settings;
    const changed = changedFields(loaded, settings);
    const isChanged = Object.keys(changed).length > 0;
    return isChanged ? [{ name, changed, loaded }] : [];
  });
  const rules = changes.filter(({ name }) => name !== DEFAULT_ACTION);
  const defaultAction = changes.find(({ name }) => name === DEFAULT_ACTION);
  return {
    settings: {
      ...defaultAction?.changed,
      ruleVisibility: Object.fromEntries(rules.map(({ name, changed }) => [name, changed])),
    },
    loaded: {
      ...defaultAction?.loaded,
      ruleVisibility: Object.fromEntries(rules.map(({ name, loaded }) => [name, loaded])),
    },
  };
}

/** The errors of the metric names that the user changed, by the rule. */
export function findMetricNameErrors(
  opened: VisibilityDraft,
  values: VisibilityDraft,
): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(values).map(([name, { metricName }]) => [
      name,
      metricName === opened[name]?.metricName ? undefined : findMetricNameError(metricName),
    ]),
  );
}

/** What the settings say, to name the stored ones that a second save replaces. */
export function describeVisibility(draft: VisibilityDraft): FieldTexts {
  const texts = Object.entries(draft).flatMap(([name, settings]) => [
    [`Sampled requests of ${ruleLabel(name)}`, settings.sampledRequests ? 'Enabled' : 'Disabled'],
    [`Metrics of ${ruleLabel(name)}`, settings.cloudWatchMetrics ? 'Enabled' : 'Disabled'],
    [`Metric name of ${ruleLabel(name)}`, settings.metricName],
  ]);
  return Object.fromEntries(texts);
}
