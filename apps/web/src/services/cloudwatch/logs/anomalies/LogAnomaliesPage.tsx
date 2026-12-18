import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../../components/ResourceTable';
import { RouterLink } from '../../../../components/RouterLink';
import { formatDateTime } from '../../../../utils/format';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import {
  useAnomalies,
  useAnomalyDetectors,
  useDeleteAnomalyDetector,
} from '../log-group/settings/log-settings-queries';
import type { Anomaly, AnomalyDetector } from '../log-group/settings/log-settings-types';
import { AnomalyDetectorModal } from './AnomalyDetectorModal';
import { DetectorStatus, formatFrequency } from './anomaly-format';

const ANOMALY_DETECTION_TAB = 'anomaly-detection';

type OpenModal = { kind: 'edit' | 'delete'; detector: AnomalyDetector } | null;

function LogGroupLinks({ names }: { names: string[] }) {
  if (names.length === 0) return <>-</>;
  return (
    <SpaceBetween direction="horizontal" size="xs">
      {names.map((name) => (
        <RouterLink key={name} href={cloudwatchPaths.logGroupTab(name, ANOMALY_DETECTION_TAB)}>
          {name}
        </RouterLink>
      ))}
    </SpaceBetween>
  );
}

/** Built without a capture: the anomalies of every detector, then the detectors themselves. */
export function LogAnomaliesPage() {
  const anomalies = useAnomalies();
  const detectors = useAnomalyDetectors();
  const deletion = useDeleteAnomalyDetector();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const detectorNames = new Map((detectors.data ?? []).map((item) => [item.arn, item.name]));

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="Anomalies that the anomaly detectors of your log groups found in their log events."
      >
        Log Anomalies
      </Header>
      <ResourceTable<Anomaly>
        title="Anomalies"
        variant="container"
        query={anomalies}
        getKey={(anomaly) => anomaly.id}
        getName={(anomaly) => anomaly.description || anomaly.pattern}
        getSearchTexts={(anomaly) => [
          anomaly.description,
          anomaly.pattern,
          ...anomaly.logGroupNames,
        ]}
        emptyTitle="No anomalies"
        emptyDescription="The anomaly detectors have not found any anomalies."
        columnDefinitions={[
          { id: 'priority', header: 'Priority', cell: (anomaly) => anomaly.priority ?? '-' },
          {
            id: 'description',
            header: 'Anomaly',
            cell: (anomaly) => anomaly.description || anomaly.pattern,
          },
          {
            id: 'logGroups',
            header: 'Log group',
            cell: (anomaly) => <LogGroupLinks names={anomaly.logGroupNames} />,
          },
          {
            id: 'detector',
            header: 'Anomaly detector',
            cell: (anomaly) => detectorNames.get(anomaly.detectorArn) ?? '-',
          },
          { id: 'state', header: 'State', cell: (anomaly) => anomaly.state },
          {
            id: 'firstSeen',
            header: 'First seen',
            cell: (anomaly) => formatDateTime(anomaly.firstSeen),
          },
          {
            id: 'lastSeen',
            header: 'Last seen',
            cell: (anomaly) => formatDateTime(anomaly.lastSeen),
          },
        ]}
      />
      <ResourceTable<AnomalyDetector>
        title="Anomaly detectors"
        variant="container"
        query={detectors}
        isSelectable
        description="Create a detector from the Anomaly detection tab of a log group."
        getKey={(detector) => detector.arn}
        getName={(detector) => detector.name}
        getSearchTexts={(detector) => [detector.name, ...detector.logGroupNames]}
        emptyTitle="No anomaly detectors"
        emptyDescription="Open a log group and create a detector from its Anomaly detection tab."
        columnDefinitions={[
          {
            id: 'name',
            header: 'Detector name',
            cell: (detector) => detector.name,
            sortingField: 'name',
          },
          {
            id: 'logGroups',
            header: 'Log group',
            cell: (detector) => <LogGroupLinks names={detector.logGroupNames} />,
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
          </SpaceBetween>
        )}
      />
      {openModal?.kind === 'edit' && (
        <AnomalyDetectorModal
          logGroupName={openModal.detector.logGroupNames[0] ?? ''}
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
    </SpaceBetween>
  );
}
