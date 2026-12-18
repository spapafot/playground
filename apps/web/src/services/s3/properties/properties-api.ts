import { request } from '../../../api/client';
import { bucketApiPath } from '../s3-api';
import type {
  AccessLogging,
  ArchiveConfiguration,
  BucketEncryption,
  DefaultRetention,
  EventNotificationInput,
  StaticWebsiteInput,
} from '../s3-types';

function put(bucketName: string, segment: string, body: unknown): Promise<void> {
  return request<void>(`${bucketApiPath(bucketName)}/${segment}`, { method: 'PUT', body });
}

function notificationsPath(bucketName: string): string {
  return `${bucketApiPath(bucketName)}/event-notifications`;
}

export const propertiesApi = {
  putAbac: (bucketName: string, enabled: boolean) => put(bucketName, 'abac', { enabled }),

  putTransferAcceleration: (bucketName: string, enabled: boolean) =>
    put(bucketName, 'transfer-acceleration', { enabled }),

  putRequesterPays: (bucketName: string, enabled: boolean) =>
    put(bucketName, 'requester-pays', { enabled }),

  putEventBridge: (bucketName: string, enabled: boolean) =>
    put(bucketName, 'eventbridge', { enabled }),

  putEncryption: (bucketName: string, encryption: BucketEncryption) =>
    put(bucketName, 'encryption', encryption),

  /** Null turns logging off. */
  putAccessLogging: (bucketName: string, logging: AccessLogging | null) =>
    put(bucketName, 'access-logging', { logging }),

  /** Enables Object Lock when it is off; it can't be turned off again. */
  putObjectLock: (bucketName: string, defaultRetention: DefaultRetention | null) =>
    put(bucketName, 'object-lock', { defaultRetention }),

  putWebsite: (bucketName: string, website: StaticWebsiteInput) =>
    put(bucketName, 'website', website),

  deleteWebsite: (bucketName: string): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/website`, { method: 'DELETE' }),

  /** Creates the configuration or replaces the one with its name. */
  putArchiveConfiguration: (bucketName: string, configuration: ArchiveConfiguration) =>
    put(bucketName, 'archive-configurations', configuration),

  deleteArchiveConfigurations: (bucketName: string, names: string[]): Promise<void[]> =>
    Promise.all(
      names.map((name) =>
        request<void>(
          `${bucketApiPath(bucketName)}/archive-configurations/${encodeURIComponent(name)}`,
          { method: 'DELETE' },
        ),
      ),
    ),

  createEventNotification: (bucketName: string, input: EventNotificationInput): Promise<unknown> =>
    request<unknown>(notificationsPath(bucketName), { method: 'POST', body: input }),

  updateEventNotification: (
    bucketName: string,
    name: string,
    input: EventNotificationInput,
  ): Promise<void> =>
    request<void>(`${notificationsPath(bucketName)}/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: input,
    }),

  deleteEventNotifications: (bucketName: string, names: string[]): Promise<void> =>
    request<void>(notificationsPath(bucketName), { method: 'DELETE', body: { names } }),
};
