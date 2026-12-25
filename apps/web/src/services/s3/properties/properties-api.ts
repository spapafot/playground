import { request } from '../../../api/client';
import { bucketApiPath } from '../s3-api';
import type {
  AccessLogging,
  ArchiveConfiguration,
  BucketEncryption,
  DefaultRetention,
  EventNotification,
  EventNotificationInput,
  StaticWebsite,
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

  /** Changes the given settings and keeps the others. */
  changeEncryption: (bucketName: string, changes: Partial<BucketEncryption>) =>
    put(bucketName, 'encryption', changes),

  /** Null turns logging off. */
  putAccessLogging: (
    bucketName: string,
    logging: AccessLogging | null,
    loaded: AccessLogging | null,
  ) => put(bucketName, 'access-logging', { logging, loaded }),

  /** Enables Object Lock when it is off; it can't be turned off again. */
  putObjectLock: (
    bucketName: string,
    defaultRetention: DefaultRetention | null,
    loaded: DefaultRetention | null,
  ) => put(bucketName, 'object-lock', { defaultRetention, loaded }),

  putWebsite: (bucketName: string, website: StaticWebsiteInput, loaded: StaticWebsite | null) =>
    put(bucketName, 'website', { ...website, loaded }),

  deleteWebsite: (bucketName: string, loaded: StaticWebsite | null): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/website`, { method: 'DELETE', body: { loaded } }),

  /** Loaded is the configuration as the page last read it, null for a new one. */
  putArchiveConfiguration: (
    bucketName: string,
    configuration: ArchiveConfiguration,
    loaded: ArchiveConfiguration | null,
  ) => put(bucketName, 'archive-configurations', { ...configuration, loaded }),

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
    loaded: EventNotification | null,
  ): Promise<void> =>
    request<void>(`${notificationsPath(bucketName)}/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: { ...input, loaded },
    }),

  deleteEventNotifications: (bucketName: string, names: string[]): Promise<void> =>
    request<void>(notificationsPath(bucketName), { method: 'DELETE', body: { names } }),
};
