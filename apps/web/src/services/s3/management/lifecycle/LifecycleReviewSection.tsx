import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { LifecycleRuleInput } from '../management-types';
import {
  getCurrentVersionTimeline,
  getNoncurrentVersionTimeline,
  type TimelineEntry,
} from './lifecycle-summary';

function Timeline({ title, entries }: { title: string; entries: TimelineEntry[] }) {
  // The first entry is only the starting point
  const hasActions = entries.length > 1;
  return (
    <SpaceBetween size="s">
      <Header variant="h3">{title}</Header>
      {hasActions ? (
        entries.map(({ day, text }) => (
          <div key={`${day}-${text}`}>
            <Box fontWeight="bold">{`Day ${day}`}</Box>
            <div>{text}</div>
          </div>
        ))
      ) : (
        <Box color="text-body-secondary">No actions defined.</Box>
      )}
    </SpaceBetween>
  );
}

/** "Review transition and expiration actions": both timelines of the rule as it is entered. */
export function LifecycleReviewSection({ rule }: { rule: LifecycleRuleInput }) {
  return (
    <Container header={<Header variant="h2">Review transition and expiration actions</Header>}>
      <ColumnLayout columns={2} variant="text-grid">
        <Timeline title="Current version actions" entries={getCurrentVersionTimeline(rule)} />
        <Timeline
          title="Noncurrent versions actions"
          entries={getNoncurrentVersionTimeline(rule)}
        />
      </ColumnLayout>
    </Container>
  );
}
