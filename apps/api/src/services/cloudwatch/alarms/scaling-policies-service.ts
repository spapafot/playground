import { type AutoScalingClient, paginateDescribePolicies } from '@aws-sdk/client-auto-scaling';

export const MAX_LISTED_SCALING_POLICIES = 1000;

/** An EC2 Auto Scaling policy an alarm can run as its action. */
export interface ScalingPolicyOption {
  name: string;
  arn: string;
  autoScalingGroupName: string;
  /** SimpleScaling, StepScaling, TargetTrackingScaling or PredictiveScaling. */
  policyType: string | null;
}

export function createScalingPoliciesService(getClient: () => AutoScalingClient) {
  /** Every group's policies; DescribePolicies without a group name lists them all. */
  async function listScalingPolicies(): Promise<ScalingPolicyOption[]> {
    const policies: ScalingPolicyOption[] = [];
    const pages = paginateDescribePolicies({ client: getClient(), stopOnSameToken: true }, {});
    for await (const page of pages) {
      for (const policy of page.ScalingPolicies ?? []) {
        if (!policy.PolicyARN) continue;
        policies.push({
          name: policy.PolicyName ?? policy.PolicyARN,
          arn: policy.PolicyARN,
          autoScalingGroupName: policy.AutoScalingGroupName ?? '',
          policyType: policy.PolicyType ?? null,
        });
      }
      if (policies.length >= MAX_LISTED_SCALING_POLICIES) break;
    }
    return policies.slice(0, MAX_LISTED_SCALING_POLICIES);
  }

  return { listScalingPolicies };
}

export type ScalingPoliciesService = ReturnType<typeof createScalingPoliciesService>;
