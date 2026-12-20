import { request } from '../../../api/client';
import type {
  AgentCoreGateway,
  AgentCoreTarget,
  CreateAgentCoreTargetInput,
} from './agentcore-targets-types';

const TARGETS_PATH = '/apigateway/agentcore-targets';

export const agentCoreTargetsApi = {
  list: async (): Promise<AgentCoreTarget[]> =>
    (await request<{ targets: AgentCoreTarget[] }>(TARGETS_PATH)).targets,
  listGateways: async (): Promise<AgentCoreGateway[]> =>
    (await request<{ gateways: AgentCoreGateway[] }>(`${TARGETS_PATH}/gateways`)).gateways,
  create: async (input: CreateAgentCoreTargetInput): Promise<AgentCoreTarget> =>
    (await request<{ target: AgentCoreTarget }>(TARGETS_PATH, { method: 'POST', body: input }))
      .target,
  remove: ({ gatewayId, targetId }: { gatewayId: string; targetId: string }): Promise<void> =>
    request<void>(
      `${TARGETS_PATH}/${encodeURIComponent(gatewayId)}/${encodeURIComponent(targetId)}`,
      { method: 'DELETE' },
    ),
};
