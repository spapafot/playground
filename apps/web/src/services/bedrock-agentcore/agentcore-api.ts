import { request } from '../../api/client';

export const AGENTCORE_API_PATH = '/bedrock-agentcore';
export const AGENTCORE_SERVICE_ID = 'bedrock-agentcore';
export const AGENTCORE_SERVICE_PRINCIPAL = 'bedrock-agentcore.amazonaws.com';

/** One tagged ECR image, as an agent runtime's container URI. */
export interface ContainerImage {
  repositoryName: string;
  tag: string;
  uri: string;
  pushedAt: string | null;
}

export async function listContainerImages(): Promise<ContainerImage[]> {
  return (await request<{ images: ContainerImage[] }>(`${AGENTCORE_API_PATH}/container-images`))
    .images;
}
