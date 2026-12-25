import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { EmptyState } from '../../components/EmptyState';
import { RouterLink } from '../../components/RouterLink';
import { ServiceIcon } from '../../components/ServiceIcon';
import { findServiceById } from '../../services/registry';
import type { ServiceDefinition } from '../../services/types';
import { useServicesMenu } from '../../shell/services-menu-state';
import { RecentlyVisitedHelp } from './ConsoleHomeHelp';
import { readRecentlyVisitedServiceIds } from './recently-visited';
import { WIDGET_CATALOG } from './widget-catalog';
import { WidgetFrame, type WidgetProps } from './WidgetFrame';

const LIST_COLUMNS = 2;
/** Two columns of four rows fit in the widget. */
const MAX_LISTED_SERVICES = 8;
const TITLE = WIDGET_CATALOG.recentlyVisited.title;

function readRecentlyVisitedServices(): ServiceDefinition[] {
  return readRecentlyVisitedServiceIds()
    .map(findServiceById)
    .filter((service) => service !== undefined)
    .slice(0, MAX_LISTED_SERVICES);
}

function RecentlyVisitedList({ services }: { services: ServiceDefinition[] }) {
  // The console fills the first column before the second one.
  const rows = Math.ceil(services.length / LIST_COLUMNS);

  return (
    <nav aria-label={TITLE}>
      <ul
        className="playground-recently-visited"
        style={{ gridTemplateRows: `repeat(${rows}, auto)` }}
      >
        {services.map((service) => (
          <li key={service.id}>
            <ServiceIcon icon={service.icon} />
            <RouterLink href={service.homePath}>{service.documentTitleName}</RouterLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function RecentlyVisitedWidget({ onRemove }: WidgetProps) {
  // Read once per mount: the list only changes while the user is on another page.
  const [services] = useState(readRecentlyVisitedServices);
  const { open: openServicesMenu } = useServicesMenu();

  return (
    <WidgetFrame
      title={TITLE}
      helpContent={<RecentlyVisitedHelp />}
      actions={<Button onClick={() => openServicesMenu('allServices')}>All services</Button>}
      onRemove={onRemove}
    >
      {services.length === 0 ? (
        <EmptyState
          title="No recently visited services"
          description="Services you open will be listed here."
        />
      ) : (
        <RecentlyVisitedList services={services} />
      )}
    </WidgetFrame>
  );
}
