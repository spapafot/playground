import { ListClustersCommand } from '@aws-sdk/client-ecs';
import type { EcsContext } from '../ecs-context.js';

/** Every cluster ARN, over all pages. Deleted (INACTIVE) clusters are not listed. */
export async function listClusterArns(context: EcsContext): Promise<string[]> {
  const arns: string[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.ecs().send(new ListClustersCommand({ nextToken }));
    arns.push(...(response.clusterArns ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return arns;
}

/** The dashboard count. */
export async function countClusters(context: EcsContext): Promise<number> {
  return (await listClusterArns(context)).length;
}
