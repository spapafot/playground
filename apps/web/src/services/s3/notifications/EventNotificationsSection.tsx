import type { TableProps } from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../config';
import { BucketConfigurationTable } from '../components/BucketConfigurationTable';
import { propertiesApi } from '../properties/properties-api';
import { EVENT_NOTIFICATIONS_DESCRIPTION } from '../properties/property-descriptions';
import { s3Paths } from '../s3-paths';
import {
  type BucketNotifications,
  type EventNotification,
  mapSection,
  type Section,
} from '../s3-types';
import { formatEventType } from './event-types';
import { formatDestinationType, getArnName } from './notification-destinations';

function formatFilters({ prefix, suffix }: EventNotification): string {
  return [prefix, suffix].filter(Boolean).join(', ') || EMPTY_VALUE;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<EventNotification>[] = [
  { id: 'name', header: 'Name', cell: (item) => item.name, isRowHeader: true },
  {
    id: 'events',
    header: 'Event types',
    cell: (item) => item.events.map((event) => <div key={event}>{formatEventType(event)}</div>),
  },
  { id: 'filters', header: 'Filters', cell: formatFilters },
  {
    id: 'destinationType',
    header: 'Destination type',
    cell: (item) => formatDestinationType(item.destinationType),
  },
  {
    id: 'destination',
    header: 'Destination',
    cell: (item) => getArnName(item.destinationArn),
  },
];

interface EventNotificationsSectionProps {
  bucketName: string;
  section: Section<BucketNotifications>;
}

export function EventNotificationsSection({ bucketName, section }: EventNotificationsSectionProps) {
  return (
    <BucketConfigurationTable
      bucketName={bucketName}
      title="Event notifications"
      description={EVENT_NOTIFICATIONS_DESCRIPTION}
      section={mapSection(section, ({ eventNotifications }) => eventNotifications)}
      itemLabel="event notification"
      getName={(item) => item.name}
      columnDefinitions={COLUMN_DEFINITIONS}
      createLabel="Create event notification"
      createPath={s3Paths.createConfiguration(bucketName, 'notification')}
      editPath={(name) => s3Paths.editConfiguration(bucketName, 'notification', name)}
      deleteItems={(names) => propertiesApi.deleteEventNotifications(bucketName, names)}
      empty={{
        title: 'No event notifications',
        description:
          'Choose Create event notification to be notified when a specific event occurs.',
      }}
    />
  );
}
