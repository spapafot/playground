import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DetailPairs } from '../components/DetailPairs';
import { ResourceLink } from '../components/ResourceLink';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { isReplayCancellable } from './archive-state';
import type { ReplayDetail } from './archive-types';
import { ArchiveStatus } from './ArchiveStatus';
import { useCancelReplay, useReplay } from './archives-queries';
import { useCancelReplayAction } from './use-cancel-replay-action';

function ruleList(ruleArns: string[]) {
  if (ruleArns.length === 0) return 'All rules';
  return (
    <SpaceBetween size="xxs">
      {ruleArns.map((arn) => (
        <ResourceLink key={arn} arn={arn} />
      ))}
    </SpaceBetween>
  );
}

function detailItems(replay: ReplayDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Name', value: <CopyableValue label="Name" value={replay.name} /> },
    { label: 'ARN', value: <CopyableValue label="ARN" value={replay.arn} /> },
    { label: 'Description', value: replay.description ?? EMPTY_VALUE },
    {
      label: 'Status',
      value: (
        <SpaceBetween size="xxs">
          <ArchiveStatus state={replay.state} />
          {replay.stateReason && <Box color="text-status-error">{replay.stateReason}</Box>}
        </SpaceBetween>
      ),
    },
    {
      label: 'Source archive',
      value: (
        <RouterLink href={eventbridgePaths.archive(replay.archiveName)}>
          {replay.archiveName}
        </RouterLink>
      ),
    },
    {
      label: 'Destination',
      value: (
        <RouterLink href={eventbridgePaths.eventBus(replay.eventBusName)}>
          {replay.eventBusName}
        </RouterLink>
      ),
    },
    { label: 'Rules', value: ruleList(replay.ruleArns) },
    { label: 'Events from', value: formatDateTime(replay.eventsFrom) },
    { label: 'Events until', value: formatDateTime(replay.eventsUntil) },
    { label: 'Last replayed event', value: formatDateTime(replay.lastReplayedAt) },
    { label: 'Replay start time', value: formatDateTime(replay.startedAt) },
    { label: 'Replay end time', value: formatDateTime(replay.endedAt) },
  ];
}

/** Built without a capture. */
export function ReplayPage() {
  const { name = '' } = useParams();
  const query = useReplay(name);
  const cancel = useCancelReplayAction(useCancelReplay());

  return (
    <ResourcePage
      resourceType="replay"
      name={name}
      query={query}
      backHref={eventbridgePaths.replays}
      backText="Replays"
      renderActions={(replay) => (
        <Button
          disabled={!isReplayCancellable(replay.state)}
          loading={cancel.isPending}
          onClick={() => cancel.run(name)}
        >
          Cancel
        </Button>
      )}
    >
      {(replay) => <DetailPairs title="Replay details" items={detailItems(replay)} />}
    </ResourcePage>
  );
}
