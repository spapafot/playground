export const TOOL_FILTER_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

export interface ToolFilter {
  path: string;
  methods: string[];
}

export interface AgentCoreTarget {
  gatewayId: string;
  gatewayName: string;
  targetId: string;
  name: string;
  description: string | null;
  status: string;
  statusReasons: string[];
  restApiId: string;
  stage: string;
  toolFilters: ToolFilter[];
}

export interface AgentCoreGateway {
  id: string;
  name: string;
  status: string;
}

export interface CreateAgentCoreTargetInput {
  gatewayId: string;
  name: string;
  description?: string;
  restApiId: string;
  stage: string;
  toolFilters: ToolFilter[];
}
