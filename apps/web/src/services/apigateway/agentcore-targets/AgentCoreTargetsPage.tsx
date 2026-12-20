import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { apigatewayPaths } from '../apigateway-paths';
import { useAgentCoreTargets, useDeleteAgentCoreTarget } from './agentcore-targets-queries';
import type { AgentCoreTarget } from './agentcore-targets-types';

// Linked by path only, so this service does not import the AgentCore pages
const AGENTCORE_GATEWAYS_PATH = '/bedrock-agentcore/gateways';

const STATUS_TYPES: Record<string, StatusIndicatorProps.Type> = {
  READY: 'success',
  CREATING: 'in-progress',
  UPDATING: 'in-progress',
  SYNCHRONIZING: 'in-progress',
  DELETING: 'in-progress',
  FAILED: 'error',
  UPDATE_UNSUCCESSFUL: 'error',
  SYNCHRONIZE_UNSUCCESSFUL: 'error',
};

/** The dialog keeps its target, so it outlives the row the refreshed list drops. */
type DeleteTarget = { gatewayId: string; targetId: string; name: string } | null;

function formatStatus(status: string): string {
  const words = status.toLowerCase().replaceAll('_', ' ');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

export function formatToolFilters(target: AgentCoreTarget): string {
  return target.toolFilters
    .map((filter) => `${filter.methods.join(', ')} ${filter.path}`)
    .join('; ');
}

/** Built without a capture: AgentCore gateway targets that serve a REST API stage as tools. */
export function AgentCoreTargetsPage() {
  const navigate = useNavigate();
  const targets = useAgentCoreTargets();
  const deleteTarget = useDeleteAgentCoreTarget();
  const [toDelete, setToDelete] = useState<DeleteTarget>(null);

  return (
    <>
      <ResourceTable<AgentCoreTarget>
        title="AgentCore targets"
        variant="full-page"
        description="AgentCore gateways offer the methods of these REST API stages to agents as MCP tools."
        query={targets}
        isSelectable
        getKey={(target) => `${target.gatewayId}/${target.targetId}`}
        getName={(target) => target.name}
        getSearchTexts={(target) => [target.name, target.gatewayName, target.restApiId]}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Target name',
            cell: (target) => target.name,
            isRowHeader: true,
          },
          {
            id: 'gateway',
            header: 'Gateway',
            cell: (target) => (
              <RouterLink
                href={`${AGENTCORE_GATEWAYS_PATH}/${encodeURIComponent(target.gatewayId)}`}
              >
                {target.gatewayName}
              </RouterLink>
            ),
          },
          {
            id: 'restApi',
            header: 'REST API',
            cell: (target) => (
              <RouterLink href={apigatewayPaths.restResources(target.restApiId)}>
                {target.restApiId}
              </RouterLink>
            ),
          },
          { id: 'stage', header: 'Stage', cell: (target) => target.stage },
          { id: 'tools', header: 'Tool filters', cell: formatToolFilters },
          {
            id: 'status',
            header: 'Status',
            cell: (target) => (
              <StatusIndicator type={STATUS_TYPES[target.status] ?? 'info'}>
                {formatStatus(target.status)}
              </StatusIndicator>
            ),
          },
        ]}
        emptyTitle="No AgentCore targets"
        emptyDescription="Add a REST API stage to an AgentCore gateway."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() =>
                selected &&
                setToDelete({
                  gatewayId: selected.gatewayId,
                  targetId: selected.targetId,
                  name: selected.name,
                })
              }
            >
              Delete
            </Button>
            <Button
              variant="primary"
              onClick={() => navigate(apigatewayPaths.createAgentCoreTarget)}
            >
              Create target
            </Button>
          </SpaceBetween>
        )}
      />
      {toDelete && (
        <DeleteResourceModal
          resourceType="target"
          name={toDelete.name}
          deletion={deleteTarget}
          variables={{ gatewayId: toDelete.gatewayId, targetId: toDelete.targetId }}
          onDismiss={() => setToDelete(null)}
        >
          The gateway stops offering the stage&apos;s tools. The REST API is not changed.
        </DeleteResourceModal>
      )}
    </>
  );
}
