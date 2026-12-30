import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { cloudFrontKeys } from '../cloudfront-queries';
import type {
  Edit,
  LegacyLogging,
  LogDelivery,
  LogDeliveryInput,
  LogDeliverySettings,
} from '../cloudfront-types';

const distributionPath = (id: string) => `/cloudfront/distributions/${encodeURIComponent(id)}`;
const deliveryPath = (id: string, deliveryId: string) =>
  `${distributionPath(id)}/log-deliveries/${encodeURIComponent(deliveryId)}`;

/** Below the key of the distribution, so every change of that reads the destinations again too. */
export const logDeliveriesKey = (id: string) =>
  [...cloudFrontKeys.distribution(id), 'log-deliveries'] as const;

export function useLogDeliveries(id: string): UseQueryResult<LogDelivery[], ApiError> {
  return useQuery<LogDelivery[], ApiError>({
    queryKey: logDeliveriesKey(id),
    queryFn: async () =>
      (await request<{ logDeliveries: LogDelivery[] }>(`${distributionPath(id)}/log-deliveries`))
        .logDeliveries,
  });
}

export function createLogDelivery(id: string, input: LogDeliveryInput): Promise<unknown> {
  return request(`${distributionPath(id)}/log-deliveries`, { method: 'POST', body: input });
}

export function updateLogDelivery(
  id: string,
  deliveryId: string,
  edit: Edit<LogDeliverySettings>,
): Promise<void> {
  return request<void>(deliveryPath(id, deliveryId), { method: 'PUT', body: edit });
}

export function deleteLogDelivery(id: string, deliveryId: string): Promise<void> {
  return request<void>(deliveryPath(id, deliveryId), { method: 'DELETE' });
}

export function updateLegacyLogging(id: string, edit: Edit<LegacyLogging>): Promise<void> {
  return request<void>(`${distributionPath(id)}/legacy-logging`, { method: 'PUT', body: edit });
}
