import { request } from '../../../api/client';
import { encode, RDS_API_PATH } from '../rds-api';
import type {
  AccountRecommendation,
  CertificateAuthority,
  DashboardSummary,
  EventSubscription,
  ModifyEventSubscriptionInput,
  NewEventSubscriptionInput,
  OperationsEvent,
  SnsTopic,
  SourceTypeCategories,
  SubscriptionSourceType,
} from './operations-types';

const SUBSCRIPTIONS_PATH = `${RDS_API_PATH}/event-subscriptions`;
const OPTIONS_PATH = `${SUBSCRIPTIONS_PATH}/options`;
const CERTIFICATES_PATH = `${RDS_API_PATH}/certificates`;

/** The operations area's calls; see docs/screens/rds-operations.md "API". */
export const operationsApi = {
  getDashboard: async (): Promise<DashboardSummary> =>
    (await request<{ dashboard: DashboardSummary }>(`${RDS_API_PATH}/dashboard`)).dashboard,

  listEvents: async (): Promise<OperationsEvent[]> =>
    (await request<{ events: OperationsEvent[] }>(`${RDS_API_PATH}/events`)).events,

  listEventSubscriptions: async (): Promise<EventSubscription[]> =>
    (await request<{ subscriptions: EventSubscription[] }>(SUBSCRIPTIONS_PATH)).subscriptions,

  getEventSubscription: async (name: string): Promise<EventSubscription> =>
    (await request<{ subscription: EventSubscription }>(`${SUBSCRIPTIONS_PATH}/${encode(name)}`))
      .subscription,

  createEventSubscription: async (input: NewEventSubscriptionInput): Promise<EventSubscription> =>
    (
      await request<{ subscription: EventSubscription }>(SUBSCRIPTIONS_PATH, {
        method: 'POST',
        body: input,
      })
    ).subscription,

  modifyEventSubscription: async (
    name: string,
    input: ModifyEventSubscriptionInput,
  ): Promise<EventSubscription> =>
    (
      await request<{ subscription: EventSubscription }>(`${SUBSCRIPTIONS_PATH}/${encode(name)}`, {
        method: 'PATCH',
        body: input,
      })
    ).subscription,

  deleteEventSubscription: (name: string): Promise<void> =>
    request<void>(`${SUBSCRIPTIONS_PATH}/${encode(name)}`, { method: 'DELETE' }),

  listSnsTopics: async (): Promise<SnsTopic[]> =>
    (await request<{ topics: SnsTopic[] }>(`${OPTIONS_PATH}/sns-topics`)).topics,

  listSourceTypes: async (): Promise<SourceTypeCategories[]> =>
    (await request<{ sourceTypes: SourceTypeCategories[] }>(`${OPTIONS_PATH}/source-types`))
      .sourceTypes,

  listSources: async (sourceType: SubscriptionSourceType): Promise<string[]> =>
    (
      await request<{ sources: string[] }>(
        `${OPTIONS_PATH}/sources?sourceType=${encode(sourceType)}`,
      )
    ).sources,

  listRecommendations: async (): Promise<AccountRecommendation[]> =>
    (await request<{ recommendations: AccountRecommendation[] }>(`${RDS_API_PATH}/recommendations`))
      .recommendations,

  listCertificates: async (): Promise<CertificateAuthority[]> =>
    (await request<{ certificates: CertificateAuthority[] }>(CERTIFICATES_PATH)).certificates,

  setDefaultCertificate: (certificateId: string): Promise<void> =>
    request<void>(`${CERTIFICATES_PATH}/default`, { method: 'PUT', body: { certificateId } }),

  removeDefaultCertificateOverride: (): Promise<void> =>
    request<void>(`${CERTIFICATES_PATH}/default`, { method: 'DELETE' }),

  rotateInstanceCertificate: (
    instanceId: string,
    certificateId: string,
    applyImmediately: boolean,
  ): Promise<void> =>
    request<void>(`${CERTIFICATES_PATH}/db-instances/${encode(instanceId)}`, {
      method: 'POST',
      body: { certificateId, applyImmediately },
    }),
};
