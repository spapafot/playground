import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { rdsKeys, useRdsMutation } from '../rds-queries';
import { operationsApi } from './operations-api';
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

// The source types and their categories never change while the emulator runs
const CATALOG_STALE_TIME_MS = 5 * 60 * 1000;

const SUBSCRIPTIONS = rdsKeys.area('event-subscriptions');
// Under the subscriptions prefix, so a change to subscriptions refreshes the pickers too
const SUBSCRIPTION_OPTIONS = [...SUBSCRIPTIONS, 'options'] as const;

/**
 * The area's keys. Events and recommendations sit under the prefixes the databases area
 * refreshes after a lifecycle action, so these lists follow.
 */
export const operationsKeys = {
  dashboard: rdsKeys.area('dashboard'),
  events: [...rdsKeys.area('events'), 'recent'] as const,
  subscriptions: SUBSCRIPTIONS,
  subscription: (name: string) => [...SUBSCRIPTIONS, 'by-name', name] as const,
  snsTopics: [...SUBSCRIPTION_OPTIONS, 'sns-topics'] as const,
  sourceTypes: [...SUBSCRIPTION_OPTIONS, 'source-types'] as const,
  sources: (sourceType: SubscriptionSourceType) =>
    [...SUBSCRIPTION_OPTIONS, 'sources', sourceType] as const,
  recommendations: [...rdsKeys.area('recommendations'), 'all'] as const,
  certificates: rdsKeys.area('certificates'),
};

export function useDashboard(): UseQueryResult<DashboardSummary, ApiError> {
  return useQuery<DashboardSummary, ApiError>({
    queryKey: operationsKeys.dashboard,
    queryFn: operationsApi.getDashboard,
  });
}

export function useRecentEvents(): UseQueryResult<OperationsEvent[], ApiError> {
  return useQuery<OperationsEvent[], ApiError>({
    queryKey: operationsKeys.events,
    queryFn: operationsApi.listEvents,
  });
}

export function useEventSubscriptions(): UseQueryResult<EventSubscription[], ApiError> {
  return useQuery<EventSubscription[], ApiError>({
    queryKey: operationsKeys.subscriptions,
    queryFn: operationsApi.listEventSubscriptions,
  });
}

export function useEventSubscription(name: string): UseQueryResult<EventSubscription, ApiError> {
  return useQuery<EventSubscription, ApiError>({
    queryKey: operationsKeys.subscription(name),
    queryFn: () => operationsApi.getEventSubscription(name),
  });
}

export function useSnsTopics(): UseQueryResult<SnsTopic[], ApiError> {
  return useQuery<SnsTopic[], ApiError>({
    queryKey: operationsKeys.snsTopics,
    queryFn: operationsApi.listSnsTopics,
  });
}

export function useSourceTypes(): UseQueryResult<SourceTypeCategories[], ApiError> {
  return useQuery<SourceTypeCategories[], ApiError>({
    queryKey: operationsKeys.sourceTypes,
    queryFn: operationsApi.listSourceTypes,
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

/** The resources a subscription can name; idle until a source type is chosen. */
export function useSubscriptionSources(
  sourceType: SubscriptionSourceType | null,
): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: operationsKeys.sources(sourceType ?? 'db-instance'),
    queryFn: () => operationsApi.listSources(sourceType ?? 'db-instance'),
    enabled: sourceType !== null,
  });
}

export function useCreateEventSubscription(): UseMutationResult<
  EventSubscription,
  ApiError,
  NewEventSubscriptionInput
> {
  return useRdsMutation(operationsApi.createEventSubscription, () => [
    operationsKeys.subscriptions,
    operationsKeys.dashboard,
  ]);
}

export function useModifyEventSubscription(): UseMutationResult<
  EventSubscription,
  ApiError,
  { name: string; input: ModifyEventSubscriptionInput }
> {
  return useRdsMutation(
    ({ name, input }) => operationsApi.modifyEventSubscription(name, input),
    () => [operationsKeys.subscriptions],
  );
}

export function useDeleteEventSubscription(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(
    operationsApi.deleteEventSubscription,
    () => [operationsKeys.subscriptions, operationsKeys.dashboard],
    (name) => [operationsKeys.subscription(name)],
  );
}

export function useAccountRecommendations(): UseQueryResult<AccountRecommendation[], ApiError> {
  return useQuery<AccountRecommendation[], ApiError>({
    queryKey: operationsKeys.recommendations,
    queryFn: operationsApi.listRecommendations,
  });
}

export function useCertificateAuthorities(): UseQueryResult<CertificateAuthority[], ApiError> {
  return useQuery<CertificateAuthority[], ApiError>({
    queryKey: operationsKeys.certificates,
    queryFn: operationsApi.listCertificates,
  });
}

/** Rotating a CA modifies the instance (and records its pending value until then). */
export function useRotateInstanceCertificate(): UseMutationResult<
  void,
  ApiError,
  { instanceId: string; certificateId: string; applyImmediately: boolean }
> {
  return useRdsMutation(
    ({ instanceId, certificateId, applyImmediately }) =>
      operationsApi.rotateInstanceCertificate(instanceId, certificateId, applyImmediately),
    () => [rdsKeys.dbInstances, rdsKeys.area('events')],
  );
}

/** The default CA also marks "(default)" in the create area's certificate picker. */
export function useSetDefaultCertificate(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(operationsApi.setDefaultCertificate, () => [
    operationsKeys.certificates,
    rdsKeys.area('pickers'),
  ]);
}

export function useRemoveDefaultCertificateOverride(): UseMutationResult<void, ApiError, void> {
  return useRdsMutation(operationsApi.removeDefaultCertificateOverride, () => [
    operationsKeys.certificates,
    rdsKeys.area('pickers'),
  ]);
}
