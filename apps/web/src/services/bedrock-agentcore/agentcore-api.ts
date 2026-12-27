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

export async function getResourceTags(arn: string): Promise<Record<string, string>> {
  const query = new URLSearchParams({ arn });
  return (
    await request<{ tags: Record<string, string> }>(
      `${AGENTCORE_API_PATH}/tags?${query.toString()}`,
    )
  ).tags;
}

export interface TagsChange {
  tags: Record<string, string>;
  /** The tags that the form was opened with. */
  loaded: Record<string, string>;
}

export function saveResourceTags(arn: string, change: TagsChange): Promise<void> {
  return request<void>(`${AGENTCORE_API_PATH}/tags`, { method: 'PUT', body: { arn, ...change } });
}

export async function listContainerImages(): Promise<ContainerImage[]> {
  return (await request<{ images: ContainerImage[] }>(`${AGENTCORE_API_PATH}/container-images`))
    .images;
}
