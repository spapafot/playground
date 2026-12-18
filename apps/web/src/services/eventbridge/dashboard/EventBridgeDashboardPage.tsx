import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { ResourceCount } from '../../../components/ResourceCount';
import { DEFAULT_REGION } from '../../../config';
import { DEFAULT_EVENT_BUS_NAME, eventbridgePaths } from '../eventbridge-paths';
import { useEventBuses, useRules } from '../eventbridge-queries';
import { usePipes } from '../pipes/pipes-queries';
import { useSchedules } from '../scheduler/scheduler-queries';

const RESOURCE_COLUMNS = 4;

const FEATURES = [
  {
    title: 'Event buses',
    text: 'A bus receives events, and its rules send the matching ones to up to five targets each.',
    action: 'Create rule',
    href: eventbridgePaths.createRule(),
  },
  {
    title: 'Pipes',
    text: 'A pipe moves records from one source to one target, with a filter and an enrichment between them.',
    action: 'Create pipe',
    href: eventbridgePaths.createPipe,
  },
  {
    title: 'Schedules',
    text: 'A schedule calls a target once or again and again, in the time zone of your choice.',
    action: 'Create schedule',
    href: eventbridgePaths.createScheduleIn(),
  },
];

/** Built without a capture. */
export function EventBridgeDashboardPage() {
  const navigate = useNavigate();
  const eventBuses = useEventBuses();
  const rules = useRules(DEFAULT_EVENT_BUS_NAME);
  const pipes = usePipes();
  const schedules = useSchedules();

  return (
    <ContentLayout header={<Header variant="h1">Dashboard</Header>}>
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Resources for {DEFAULT_REGION}</Header>}>
          <ColumnLayout columns={RESOURCE_COLUMNS} variant="text-grid">
            <ResourceCount
              label="Event buses"
              href={eventbridgePaths.eventBuses}
              count={eventBuses.data?.length}
            />
            <ResourceCount
              label="Rules on the default event bus"
              href={eventbridgePaths.rules}
              count={rules.data?.length}
            />
            <ResourceCount label="Pipes" href={eventbridgePaths.pipes} count={pipes.data?.length} />
            <ResourceCount
              label="Schedules"
              href={eventbridgePaths.schedules}
              count={schedules.data?.length}
            />
          </ColumnLayout>
        </Container>
        <Container header={<Header variant="h2">Get started</Header>}>
          <ColumnLayout columns={FEATURES.length} variant="text-grid">
            {FEATURES.map(({ title, text, action, href }) => (
              <div key={title}>
                <Box variant="h3">{title}</Box>
                <Box variant="p" padding={{ bottom: 's' }}>
                  {text}
                </Box>
                <Button onClick={() => navigate(href)}>{action}</Button>
              </div>
            ))}
          </ColumnLayout>
        </Container>
      </SpaceBetween>
    </ContentLayout>
  );
}
