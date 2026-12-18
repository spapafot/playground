import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../../../components/ResourceTable';
import { RouterLink } from '../../../../../components/RouterLink';
import { formatDateTime } from '../../../../../utils/format';
import { cloudwatchPaths } from '../../../cloudwatch-paths';
import { AnomalyDetectorModal } from '../../anomalies/AnomalyDetectorModal';
import { DetectorStatus, formatFrequency, formatVisibility } from '../../anomalies/anomaly-format';
import { useAnomalyDetectors, useDeleteAnomalyDetector } from './log-settings-queries';
import type { AnomalyDetector } from './log-settings-types';

type OpenModal = { kind: 'create' } | { kind: 'edit' | 'delete'; detector: AnomalyDetector } | null;

export function AnomalyDetectionTab({ logGroupName }: { logGroupName: string }) {
  const query = useAnomalyDetectors(logGroupName);
  const deletion = useDeleteAnomalyDetector();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const createButton = (
    <Button onClick={() => setOpenModal({ kind: 'create' })}>Create anomaly detector</Button>
  );

  return (
    <>
      <ResourceTable<AnomalyDetector>
        title="Anomaly detectors"
        variant="container"
        query={query}
        isSelectable
        description={
          <>
            Detectors learn the usual patterns of the log events and report anomalies on the{' '}
            <RouterLink href={cloudwatchPaths.logAnomalies}>Log Anomalies</RouterLink> page.
          </>
        }
        getKey={(detector) => detector.arn}
        getName={(detector) => detector.name}
        getSearchTexts={(detector) => [detector.name, detector.filterPattern]}
        emptyTitle="No anomaly detectors"
        emptyDescription="Create a detector to look for anomalies in this log group."
        emptyAction={createButton}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Detector name',
            cell: (detector) => detector.name,
            sortingField: 'name',
          },
          {
            id: 'status',
            header: 'Status',
            cell: (detector) => <DetectorStatus status={detector.status} />,
          },
          {
            id: 'frequency',
            header: 'Evaluation frequency',
            cell: (detector) => formatFrequency(detector.evaluationFrequency),
          },
          {
            id: 'pattern',
            header: 'Filter pattern',
            cell: (detector) => detector.filterPattern || '-',
          },
          {
            id: 'visibility',
            header: 'Anomaly visibility time',
            cell: (detector) => formatVisibility(detector.anomalyVisibilityTime),
          },
          {
            id: 'created',
            header: 'Creation time',
            cell: (detector) => formatDateTime(detector.creationTime),
          },
        ]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', detector: selected })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'edit', detector: selected })}
            >
              Edit
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {openModal?.kind === 'create' && (
        <AnomalyDetectorModal logGroupName={logGroupName} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'edit' && (
        <AnomalyDetectorModal
          logGroupName={logGroupName}
          detector={openModal.detector}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="anomaly detector"
          name={openModal.detector.name}
          deletion={deletion}
          variables={{
            arn: openModal.detector.arn,
            logGroupNames: openModal.detector.logGroupNames,
          }}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
