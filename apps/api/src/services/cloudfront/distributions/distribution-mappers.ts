import type {
  Distribution,
  DistributionConfig,
  DistributionSummary,
} from '@aws-sdk/client-cloudfront';
import type { TagMap } from '../../shared/save-tags.js';
import { type BehaviorSettings, toBehavior } from '../behaviors/behavior-settings.js';
import {
  type ErrorResponseSettings,
  toErrorResponse,
} from '../error-responses/error-response-settings.js';
import {
  type OriginGroupSettings,
  type OriginSettings,
  toOrigin,
  toOriginGroup,
} from '../origins/origin-settings.js';
import { type LegacyLoggingSettings, toLegacyLogging } from '../logging/legacy-logging.js';
import { type GeoRestrictionSettings, toGeoRestriction } from '../security/geo-restriction.js';
import { type DistributionSettings, toSettings } from './distribution-settings.js';
import { NAME_TAG } from './distribution-tags.js';

export interface DistributionDto {
  id: string;
  arn: string;
  /** The value of the tag "Name", as in the console. */
  name: string | null;
  /** The emulator answers at "127.0.0.1:<port>", not at a cloudfront.net name. */
  domainName: string;
  description: string | null;
  /** "InProgress" or "Deployed". */
  status: string;
  isEnabled: boolean;
  aliases: string[];
  originDomainNames: string[];
  /** ISO 8601. */
  lastModifiedAt: string | null;
}

export interface DistributionDetailDto {
  id: string;
  arn: string;
  name: string | null;
  domainName: string;
  status: string;
  isEnabled: boolean;
  lastModifiedAt: string | null;
  settings: DistributionSettings;
  origins: OriginSettings[];
  originGroups: OriginGroupSettings[];
  /** In order of precedence, the default behavior last. */
  behaviors: BehaviorSettings[];
  errorResponses: ErrorResponseSettings[];
  /** An ARN of WAF, or null for no web ACL. */
  webAclArn: string | null;
  geoRestriction: GeoRestrictionSettings;
  legacyLogging: LegacyLoggingSettings;
  tags: TagMap;
}

export function toDistribution(distribution: DistributionSummary, tags: TagMap): DistributionDto {
  return {
    id: distribution.Id ?? '',
    arn: distribution.ARN ?? '',
    name: tags[NAME_TAG] || null,
    domainName: distribution.DomainName ?? '',
    description: distribution.Comment || null,
    status: distribution.Status ?? '',
    isEnabled: distribution.Enabled ?? false,
    aliases: distribution.Aliases?.Items ?? [],
    originDomainNames: (distribution.Origins?.Items ?? []).map((origin) => origin.DomainName ?? ''),
    lastModifiedAt: distribution.LastModifiedTime?.toISOString() ?? null,
  };
}

export function toBehaviors(config: DistributionConfig): BehaviorSettings[] {
  const last = config.DefaultCacheBehavior ? [toBehavior(config.DefaultCacheBehavior)] : [];
  return [...(config.CacheBehaviors?.Items ?? []).map(toBehavior), ...last];
}

export function toDistributionDetail(
  distribution: Distribution,
  config: DistributionConfig,
  tags: TagMap,
): DistributionDetailDto {
  return {
    id: distribution.Id ?? '',
    arn: distribution.ARN ?? '',
    name: tags[NAME_TAG] || null,
    domainName: distribution.DomainName ?? '',
    status: distribution.Status ?? '',
    isEnabled: config.Enabled ?? false,
    lastModifiedAt: distribution.LastModifiedTime?.toISOString() ?? null,
    settings: toSettings(config),
    origins: (config.Origins?.Items ?? []).map(toOrigin),
    originGroups: (config.OriginGroups?.Items ?? []).map(toOriginGroup),
    behaviors: toBehaviors(config),
    errorResponses: (config.CustomErrorResponses?.Items ?? []).map(toErrorResponse),
    webAclArn: config.WebACLId || null,
    geoRestriction: toGeoRestriction(config),
    legacyLogging: toLegacyLogging(config),
    tags,
  };
}
