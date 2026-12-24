import { ec2Paths } from '../ec2-paths';

const LISTENER_PATTERN = `${ec2Paths.loadBalancerPattern}/listeners/:listenerId`;

export const listenerPathPatterns = {
  addListener: `${ec2Paths.loadBalancerPattern}/listeners/add`,
  editListener: `${LISTENER_PATTERN}/edit`,
  addRule: `${LISTENER_PATTERN}/rules/add`,
  reprioritizeRules: `${LISTENER_PATTERN}/rules/priorities`,
  editRule: `${LISTENER_PATTERN}/rules/:ruleId/edit`,
} as const;

function listenerPath(loadBalancerName: string, listenerId: string): string {
  return `${ec2Paths.loadBalancer(loadBalancerName)}/listeners/${encodeURIComponent(listenerId)}`;
}

/** The form pages of the listeners and rules of one load balancer. */
export const listenerPaths = {
  addListener: (loadBalancerName: string) =>
    `${ec2Paths.loadBalancer(loadBalancerName)}/listeners/add`,
  editListener: (loadBalancerName: string, listenerId: string) =>
    `${listenerPath(loadBalancerName, listenerId)}/edit`,
  addRule: (loadBalancerName: string, listenerId: string) =>
    `${listenerPath(loadBalancerName, listenerId)}/rules/add`,
  reprioritizeRules: (loadBalancerName: string, listenerId: string) =>
    `${listenerPath(loadBalancerName, listenerId)}/rules/priorities`,
  editRule: (loadBalancerName: string, listenerId: string, ruleId: string) =>
    `${listenerPath(loadBalancerName, listenerId)}/rules/${encodeURIComponent(ruleId)}/edit`,
};
