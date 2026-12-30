import type { DistributionConfig } from '@aws-sdk/client-cloudfront';
import { z } from 'zod';
import type { Edit } from '../../shared/merge-edit.js';
import { mergeChanges, toItemList } from '../merge-changes.js';

const NO_RESTRICTION = 'none';

export const geoRestrictionFields = {
  /** CloudFront calls the allow list "whitelist" and the block list "blacklist". */
  type: z.enum([NO_RESTRICTION, 'whitelist', 'blacklist']),
  countries: z.array(z.string().regex(/^[A-Z]{2}$/, 'Use country codes such as GR')),
};

export type GeoRestrictionSettings = z.output<z.ZodObject<typeof geoRestrictionFields>>;

export function toGeoRestriction({ Restrictions }: DistributionConfig): GeoRestrictionSettings {
  const { RestrictionType: type = NO_RESTRICTION, Items: countries = [] } =
    Restrictions?.GeoRestriction ?? {};
  return { type, countries };
}

/** The countries mean nothing without the kind of their list, so both count as one setting. */
export function changeGeoRestriction(
  config: DistributionConfig,
  { edited, loaded }: Omit<Edit<GeoRestrictionSettings>, 'current'>,
): DistributionConfig {
  const { type, countries } = mergeChanges(
    'The geographic restriction of the distribution',
    { current: toGeoRestriction(config), edited, loaded },
    { groups: [['type', 'countries']] },
  );
  return {
    ...config,
    Restrictions: { GeoRestriction: { RestrictionType: type, ...toItemList(countries) } },
  };
}
