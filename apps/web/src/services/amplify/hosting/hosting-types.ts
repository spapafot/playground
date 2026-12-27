import type { CustomRule } from '../amplify-types';

/** The API's Hosting DTOs (apps/api/src/services/amplify/hosting). */

export interface BranchAccess {
  branchName: string;
  /** "Restricted - password required" when true, "Publicly viewable" when false. */
  restricted: boolean;
  /** Whether credentials are stored, so the branch can stay restricted without a new password. */
  hasCredentials: boolean;
}

export interface AccessControl {
  /** "Manage access for all branches": the app-wide password protects every branch. */
  allBranches: boolean;
  appHasCredentials: boolean;
  branches: BranchAccess[];
}

export interface AccessSettingInput {
  restricted: boolean;
  username?: string;
  password?: string;
}

export interface BranchAccessInput extends AccessSettingInput {
  branchName: string;
}

export type AccessControlInput = (
  | { allBranches: true; setting: AccessSettingInput }
  | {
      allBranches: false;
      /** Only the rows that the user changed. */
      branches: BranchAccessInput[];
    }
) & {
  /** What the form was opened with. The API refuses to replace a newer state. */
  loaded: AccessControl;
};

/** The notification scope and branch option for every branch of the app. */
export const ALL_BRANCHES_LABEL = 'All branches';

export type NotificationStatus = 'Pending confirmation' | 'Confirmed';

export interface BuildNotification {
  /** Null for "All branches". */
  branch: string | null;
  email: string;
  status: NotificationStatus;
}

export interface NotificationInput {
  branch: string | null;
  email: string;
}

export interface NotificationsChange {
  notifications: NotificationInput[];
  /** The rows that the form was opened with: the API saves only the difference. */
  loaded: { notifications: NotificationInput[] };
}

export interface SubDomain {
  /** Empty for the root domain. */
  prefix: string;
  branchName: string;
  url: string;
  verified: boolean;
  dnsRecord: string | null;
  /** The target of a 301 or 302 rule whose source is this URL. */
  redirectsTo: string | null;
}

export interface CustomDomain {
  domainName: string;
  domainAssociationArn: string;
  domainStatus: string;
  updateStatus: string | null;
  statusReason: string | null;
  enableAutoSubDomain: boolean;
  subDomains: SubDomain[];
  certificateType: string | null;
  certificateVerificationDnsRecord: string | null;
}

export interface SubDomainInput {
  prefix: string;
  branchName: string;
}

export interface SubDomainsChange {
  subDomains: SubDomainInput[];
  /** The subdomains that the dialog was opened with. The API applies the difference. */
  loaded: { subDomains: SubDomainInput[] };
}

export interface CreateDomainInput {
  domainName: string;
  subDomains: SubDomainInput[];
  redirectRootToWww?: boolean;
}

export type FirewallListAction = 'ALLOW' | 'BLOCK';

export interface FirewallSettings {
  amplifyRecommended: boolean;
  restrictDefaultDomain: boolean;
  ipProtection: { action: FirewallListAction; addresses: string[] } | null;
  countryProtection: { action: FirewallListAction; countryCodes: string[] } | null;
}

export interface FirewallRule {
  name: string;
  priority: number;
  action: string | null;
  managedRuleGroup: string | null;
  /** The switch whose rule has this name; null for a rule that somebody else added. */
  protection: keyof FirewallSettings | null;
  /** A switch's rule that somebody changed in AWS WAF, so it no longer stands for the switch. */
  isChanged: boolean;
  /** Changes with the statement and the action of the rule. */
  fingerprint: string;
}

/** The app's own web ACL, which stayed in AWS WAF when the app stopped using it. */
export interface KeptWebAcl {
  name: string;
  settings: FirewallSettings;
  rules: FirewallRule[];
  isUsedByOtherApps: boolean;
}

export interface Firewall {
  /** Null when no web ACL is associated with the app ("Not enabled"). */
  webAcl: {
    name: string;
    id: string;
    arn: string;
    managedByPlayground: boolean;
    /** Only told for the web ACL that Playground manages. */
    isUsedByOtherApps: boolean;
  } | null;
  wafStatus: string | null;
  statusReason: string | null;
  settings: FirewallSettings;
  rules: FirewallRule[];
  /** "Create new" uses it again. */
  keptWebAcl: KeptWebAcl | null;
}

export interface SavedFirewall {
  firewall: Firewall;
  /** The names of the app's IP sets that it no longer needs and other rules still use. */
  keptIpSets: string[];
}

export interface WebAclSummary {
  name: string;
  id: string;
  arn: string;
  description: string | null;
}

export type FirewallInput = (
  | ({
      source: 'NEW';
      /** Only the switches that the user changed, once the app has its own web ACL. */
    } & Partial<FirewallSettings>)
  | { source: 'EXISTING'; webAclArn: string }
) & {
  /** What the form was opened with. The API refuses to replace a newer state. */
  loaded: {
    webAclArn: string | null;
    settings: FirewallSettings;
    /** The fingerprints of the switches' rules by rule name. */
    ownRules: Record<string, string>;
  };
};

export interface CustomRuleInput {
  source: string;
  target: string;
  /** Null only for a stored rule that has none. */
  status: string | null;
  condition?: string | null;
}

/** The whole list, as the rules are evaluated in order. The API refuses to replace newer ones. */
export interface CustomRulesChange {
  customRules: CustomRuleInput[];
  /** The rules that the editor was opened with. */
  loaded: { customRules: CustomRule[] };
}

export interface CustomHeaders {
  /** The text of customHttp.yml. */
  customHeaders: string;
  /** False for text that is no list of rules: Amplify stores it, and the site ignores it. */
  isReadable: boolean;
}

export interface CustomHeadersChange {
  customHeaders: string;
  /** The headers that the editor was opened with. */
  loaded: { customHeaders: string };
}

export type CacheConfigType = 'AMPLIFY_MANAGED' | 'AMPLIFY_MANAGED_NO_COOKIES';
