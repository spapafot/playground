import { cloudFrontKeys, DISTRIBUTION_CHANGE_KEYS } from '../cloudfront-queries';
import type { DistributionDetail } from '../cloudfront-types';
import { type SettingsFormRules, useSettingsForm } from '../forms/use-settings-form';

interface PartFormRules<
  Settings extends object,
  Values extends object,
  Errors extends object,
> extends Omit<
  SettingsFormRules<DistributionDetail, Settings, Values, Errors>,
  'state' | 'queryKey' | 'changedKeys' | 'settingsOf'
> {
  distribution: DistributionDetail;
  /** The stored part. Nothing for a new one. */
  findPart: (distribution: DistributionDetail) => Settings | undefined;
}

/** The form that creates or edits one part of a distribution, such as an origin. */
export function usePartForm<Settings extends object, Values extends object, Errors extends object>({
  distribution,
  findPart,
  ...rules
}: PartFormRules<Settings, Values, Errors>) {
  return useSettingsForm<DistributionDetail, Settings, Values, Errors>({
    ...rules,
    state: distribution,
    queryKey: cloudFrontKeys.distribution(distribution.id),
    settingsOf: findPart,
    changedKeys: DISTRIBUTION_CHANGE_KEYS,
  });
}
