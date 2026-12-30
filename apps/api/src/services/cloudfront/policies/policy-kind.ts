import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import type { ItemPage } from '../read-all-items.js';

/** Which headers, cookies or query strings a policy takes. */
export interface NameChoice {
  /** As CloudFront names it, such as "none", "whitelist", "allExcept" or "all". */
  behavior: string;
  names: string[];
}

export interface PolicyBase {
  name: string;
  description: string;
}

/** The members that every configuration of a policy has. */
export interface PolicyConfig {
  Name: string | undefined;
  Comment?: string | undefined;
}

export interface StoredPolicy<Config> {
  id: string;
  isManaged: boolean;
  lastModifiedAt: string | null;
  config: Config;
}

/** What CloudFront answers for one policy. */
export interface PolicyAnswer<Config> {
  Id: string | undefined;
  LastModifiedTime: Date | undefined;
  config: Config | undefined;
}

export type PolicyMember = 'CachePolicyId' | 'OriginRequestPolicyId' | 'ResponseHeadersPolicyId';

/** The calls and the settings that make the difference between the three kinds of policies. */
export interface PolicyKind<Config extends PolicyConfig, Settings extends PolicyBase> {
  /** Begins the messages, for example "The cache policy". */
  subject: string;
  /** The member of a behavior that names a policy of this kind. */
  member: PolicyMember;
  emptyConfig: Config;
  listPage: (
    client: CloudFrontClient,
    marker: string | undefined,
  ) => Promise<ItemPage<{ type: string | undefined; policy: PolicyAnswer<Config> }>>;
  read: (
    client: CloudFrontClient,
    id: string,
  ) => Promise<{ policy: PolicyAnswer<Config>; eTag: string | undefined }>;
  create: (client: CloudFrontClient, config: Config) => Promise<string | undefined>;
  update: (
    client: CloudFrontClient,
    id: string,
    eTag: string | undefined,
    config: Config,
  ) => Promise<unknown>;
  remove: (client: CloudFrontClient, id: string, eTag: string | undefined) => Promise<unknown>;
  toSettings: (config: Config) => Settings;
  /** Settings that make sense only together. */
  groups?: readonly (keyof Settings)[][];
  /** The configuration with these settings. What didn't change stays as CloudFront answered it. */
  applySettings: (stored: Config, settings: Settings) => Config;
}
