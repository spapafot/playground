import { ec2Paths } from '../ec2-paths';

/** Query parameters of "Associate Elastic IP address"; each one preselects the target. */
export const ASSOCIATE_SEARCH_PARAMS = {
  instanceId: 'instanceId',
  networkInterfaceId: 'networkInterfaceId',
} as const;

export interface AssociateTarget {
  instanceId?: string;
  networkInterfaceId?: string;
}

/** The Elastic IP pages that only this area links to. */
export const elasticIpPaths = {
  associatePattern: `${ec2Paths.elasticIpPattern}/associate`,
  associate: (allocationId: string, target: AssociateTarget = {}) => {
    const search = new URLSearchParams();
    if (target.instanceId) search.set(ASSOCIATE_SEARCH_PARAMS.instanceId, target.instanceId);
    if (target.networkInterfaceId) {
      search.set(ASSOCIATE_SEARCH_PARAMS.networkInterfaceId, target.networkInterfaceId);
    }
    const query = search.toString();
    const path = `${ec2Paths.elasticIp(allocationId)}/associate`;
    return query ? `${path}?${query}` : path;
  },
};
