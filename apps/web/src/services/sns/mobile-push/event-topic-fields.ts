import type { EventTopics } from './mobile-push-types';

export const EVENT_TOPIC_FIELDS: { key: keyof EventTopics; label: string }[] = [
  { key: 'endpointCreated', label: 'Endpoint created' },
  { key: 'endpointUpdated', label: 'Endpoint updated' },
  { key: 'endpointDeleted', label: 'Endpoint deleted' },
];
