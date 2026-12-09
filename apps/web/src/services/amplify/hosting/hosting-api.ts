import { request } from '../../../api/client';
import { appApiPath } from '../amplify-api';
import type { AmplifyApp } from '../amplify-types';
import type {
  AccessControl,
  AccessControlInput,
  BuildNotification,
  CacheConfigType,
  CreateDomainInput,
  CustomDomain,
  CustomRuleInput,
  Firewall,
  FirewallInput,
  NotificationInput,
  SubDomainInput,
  WebAclSummary,
} from './hosting-types';

function domainApiPath(appId: string, domainName: string): string {
  return appApiPath(appId, `/domains/${encodeURIComponent(domainName)}`);
}

/** The Hosting area's calls: access control, notifications, domains, headers, rules, firewall. */
export const hostingApi = {
  getAccessControl: async (appId: string): Promise<AccessControl> =>
    (await request<{ accessControl: AccessControl }>(appApiPath(appId, '/access'))).accessControl,
  updateAccessControl: async (appId: string, input: AccessControlInput): Promise<AccessControl> =>
    (
      await request<{ accessControl: AccessControl }>(appApiPath(appId, '/access'), {
        method: 'PUT',
        body: input,
      })
    ).accessControl,
  listNotifications: async (appId: string): Promise<BuildNotification[]> =>
    (await request<{ notifications: BuildNotification[] }>(appApiPath(appId, '/notifications')))
      .notifications,
  updateNotifications: async (
    appId: string,
    notifications: NotificationInput[],
  ): Promise<BuildNotification[]> =>
    (
      await request<{ notifications: BuildNotification[] }>(appApiPath(appId, '/notifications'), {
        method: 'PUT',
        body: { notifications },
      })
    ).notifications,
  listDomains: async (appId: string): Promise<CustomDomain[]> =>
    (await request<{ domains: CustomDomain[] }>(appApiPath(appId, '/domains'))).domains,
  createDomain: async (appId: string, input: CreateDomainInput): Promise<CustomDomain> =>
    (
      await request<{ domain: CustomDomain }>(appApiPath(appId, '/domains'), {
        method: 'POST',
        body: input,
      })
    ).domain,
  updateDomain: async (
    appId: string,
    domainName: string,
    subDomains: SubDomainInput[],
  ): Promise<CustomDomain> =>
    (
      await request<{ domain: CustomDomain }>(domainApiPath(appId, domainName), {
        method: 'PUT',
        body: { subDomains },
      })
    ).domain,
  deleteDomain: (appId: string, domainName: string): Promise<void> =>
    request<void>(domainApiPath(appId, domainName), { method: 'DELETE' }),
  getCustomHeaders: async (appId: string): Promise<string> =>
    (await request<{ customHeaders: string }>(appApiPath(appId, '/custom-headers'))).customHeaders,
  updateCustomHeaders: async (appId: string, customHeaders: string): Promise<string> =>
    (
      await request<{ customHeaders: string }>(appApiPath(appId, '/custom-headers'), {
        method: 'PUT',
        body: { customHeaders },
      })
    ).customHeaders,
  updateCache: async (appId: string, cacheConfigType: CacheConfigType): Promise<AmplifyApp> =>
    (
      await request<{ app: AmplifyApp }>(appApiPath(appId, '/cache'), {
        method: 'PUT',
        body: { cacheConfigType },
      })
    ).app,
  updateCustomRules: async (appId: string, customRules: CustomRuleInput[]): Promise<AmplifyApp> =>
    (
      await request<{ app: AmplifyApp }>(appApiPath(appId, '/custom-rules'), {
        method: 'PUT',
        body: { customRules },
      })
    ).app,
  getFirewall: async (appId: string): Promise<Firewall> =>
    (await request<{ firewall: Firewall }>(appApiPath(appId, '/firewall'))).firewall,
  /** POST adds a firewall; PUT saves the one the app has. */
  saveFirewall: async (appId: string, input: FirewallInput, isNew: boolean): Promise<Firewall> =>
    (
      await request<{ firewall: Firewall }>(appApiPath(appId, '/firewall'), {
        method: isNew ? 'POST' : 'PUT',
        body: input,
      })
    ).firewall,
  removeFirewall: (appId: string): Promise<void> =>
    request<void>(appApiPath(appId, '/firewall'), { method: 'DELETE' }),
  listWebAcls: async (appId: string): Promise<WebAclSummary[]> =>
    (await request<{ webAcls: WebAclSummary[] }>(appApiPath(appId, '/web-acls'))).webAcls,
};
