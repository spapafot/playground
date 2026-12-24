import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { WEBSOCKET_ACCESS_LOG_FORMATS } from '../http-logging/access-log-model';
import { EditAccessLogModal } from '../http-logging/EditAccessLogModal';
import { LogDestination } from '../http-logging/LogDestination';
import { CreateStageModal, DeployStageModal } from './StageModals';
import { WebSocketApiLayout } from './WebSocketApiLayout';
import {
  useDeleteWebSocketStage,
  useSaveWebSocketAccessLog,
  useWebSocketStages,
  webSocketKeys,
} from './websocket-queries';
import type { WebSocketStage } from './websocket-types';

/** The dialogs keep their stage name, so they outlive the row the refreshed list drops. */
type OpenModal =
  | { kind: 'create' }
  | { kind: 'deploy'; stageName: string }
  | { kind: 'accessLog'; stage: WebSocketStage }
  | { kind: 'delete'; stageName: string }
  | null;

/**
 * Built without a capture. The WebSocket URL is where clients connect from this machine; the
 * browser cannot open it, so the page has no connect action.
 */
export function WebSocketStagesPage() {
  const apiId = useParams().apiId ?? '';
  const stages = useWebSocketStages(apiId);
  const deleteStage = useDeleteWebSocketStage(apiId);
  const saveAccessLog = useSaveWebSocketAccessLog(apiId);
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <WebSocketApiLayout apiId={apiId}>
      {() => (
        <>
          <ResourceTable<WebSocketStage>
            title="Stages"
            description="Command-line clients such as wscat connect to a stage's WebSocket URL. The emulator refuses connections from web pages."
            query={stages}
            isSelectable
            getKey={(stage) => stage.name}
            getName={(stage) => stage.name}
            getSearchTexts={(stage) => [stage.name, stage.description ?? '']}
            columnDefinitions={[
              {
                id: 'name',
                header: 'Stage name',
                cell: (stage) => stage.name,
                isRowHeader: true,
              },
              {
                id: 'url',
                header: 'WebSocket URL',
                cell: (stage) =>
                  stage.url ? (
                    <CopyableValue label="WebSocket URL" value={stage.url} />
                  ) : (
                    EMPTY_VALUE
                  ),
              },
              {
                id: 'autoDeploy',
                header: 'Auto-deploy',
                cell: (stage) => (stage.autoDeploy ? 'Enabled' : 'Disabled'),
              },
              {
                id: 'deployment',
                header: 'Deployment',
                cell: (stage) => stage.deploymentId ?? 'Not deployed',
              },
              {
                id: 'accessLog',
                header: 'Access logging',
                cell: (stage) =>
                  stage.accessLog ? <LogDestination arn={stage.accessLog.destinationArn} /> : 'Off',
              },
              {
                id: 'lastUpdated',
                header: 'Last updated',
                cell: (stage) => formatDateTime(stage.lastUpdatedDate),
              },
            ]}
            emptyTitle="No stages"
            emptyDescription="Create a stage to give clients a WebSocket URL."
            renderActions={(selected) => (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() => selected && setModal({ kind: 'delete', stageName: selected.name })}
                >
                  Delete
                </Button>
                <Button
                  disabled={!selected || selected.autoDeploy}
                  disabledReason={
                    selected?.autoDeploy ? 'The stage deploys every change at once.' : undefined
                  }
                  onClick={() => selected && setModal({ kind: 'deploy', stageName: selected.name })}
                >
                  Deploy
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() => selected && setModal({ kind: 'accessLog', stage: selected })}
                >
                  Edit access logging
                </Button>
                <Button variant="primary" onClick={() => setModal({ kind: 'create' })}>
                  Create stage
                </Button>
              </SpaceBetween>
            )}
          />
          {modal?.kind === 'create' && (
            <CreateStageModal
              apiId={apiId}
              takenNames={(stages.data ?? []).map((stage) => stage.name)}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'deploy' && (
            <DeployStageModal
              apiId={apiId}
              stageName={modal.stageName}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'accessLog' && (
            <EditAccessLogModal
              stagesKey={webSocketKeys.stages(apiId)}
              stage={modal.stage}
              save={saveAccessLog}
              formats={WEBSOCKET_ACCESS_LOG_FORMATS}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'delete' && (
            <DeleteResourceModal
              resourceType="stage"
              name={modal.stageName}
              deletion={deleteStage}
              variables={modal.stageName}
              onDismiss={() => setModal(null)}
            >
              Clients can no longer connect to the stage's WebSocket URL.
            </DeleteResourceModal>
          )}
        </>
      )}
    </WebSocketApiLayout>
  );
}
