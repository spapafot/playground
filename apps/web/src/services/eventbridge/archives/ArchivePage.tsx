import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatByteCount, formatDateTime } from '../../../utils/format';
import { DetailPairs } from '../components/DetailPairs';
import { ResourcePage } from '../components/ResourcePage';
import { prettyPrintJson } from '../eventbridge-format';
import { eventbridgePaths } from '../eventbridge-paths';
import { formatRetention } from './archive-format';
import type { ArchiveDetail } from './archive-types';
import { ArchiveStatus } from './ArchiveStatus';
import { useArchive, useDeleteArchive } from './archives-queries';
import { ReplaysTable } from './ReplaysTable';

function detailItems(archive: ArchiveDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Name', value: <CopyableValue label="Name" value={archive.name} /> },
    { label: 'ARN', value: <CopyableValue label="ARN" value={archive.arn} /> },
    { label: 'Description', value: archive.description ?? EMPTY_VALUE },
    {
      label: 'Source',
      value: (
        <RouterLink href={eventbridgePaths.eventBus(archive.eventBusName)}>
          {archive.eventBusName}
        </RouterLink>
      ),
    },
    {
      label: 'Status',
      value: (
        <SpaceBetween size="xxs">
          <ArchiveStatus state={archive.state} />
          {archive.stateReason && <Box color="text-status-error">{archive.stateReason}</Box>}
        </SpaceBetween>
      ),
    },
    { label: 'Retention period', value: formatRetention(archive.retentionDays) },
    { label: 'Events', value: archive.eventCount },
    { label: 'Size', value: formatByteCount(archive.sizeInBytes) },
    { label: 'AWS KMS key', value: archive.kmsKeyIdentifier ?? 'AWS owned key' },
    { label: 'Creation time', value: formatDateTime(archive.createdAt) },
  ];
}

/** Built without a capture. */
export function ArchivePage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const query = useArchive(name);
  const deletion = useDeleteArchive();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <>
      <ResourcePage
        resourceType="archive"
        name={name}
        query={query}
        backHref={eventbridgePaths.archives}
        backText="Archives"
        renderActions={() => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
            <Button onClick={() => navigate(eventbridgePaths.editArchive(name))}>Edit</Button>
            <Button variant="primary" onClick={() => navigate(eventbridgePaths.startReplay(name))}>
              Start replay
            </Button>
          </SpaceBetween>
        )}
      >
        {(archive) => (
          <SpaceBetween size="l">
            <DetailPairs title="Archive details" items={detailItems(archive)} />
            <Container header={<Header variant="h2">Event pattern</Header>}>
              {archive.eventPattern ? (
                <JsonBlock
                  label="Event pattern"
                  text={prettyPrintJson(archive.eventPattern)}
                  showCopyButton
                />
              ) : (
                <Box color="text-status-inactive">Every event of the bus is archived.</Box>
              )}
            </Container>
            <ReplaysTable archiveName={name} />
          </SpaceBetween>
        )}
      </ResourcePage>
      {isDeleteOpen && (
        <DeleteResourceModal
          resourceType="archive"
          name={name}
          deletion={deletion}
          variables={name}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(eventbridgePaths.archives)}
        >
          Its events are lost.
        </DeleteResourceModal>
      )}
    </>
  );
}
