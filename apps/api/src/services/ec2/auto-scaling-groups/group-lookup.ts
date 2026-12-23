import {
  type AutoScalingClient,
  type AutoScalingGroup,
  DescribeAutoScalingGroupsCommand,
} from '@aws-sdk/client-auto-scaling';

const HTTP_BAD_REQUEST = 400;

/**
 * An error shaped like an SDK service error, so toApiError maps it by name: a name ending in
 * NotFound becomes a 404, AlreadyExistsFault a 409, ValidationError stays a 400.
 */
export class AutoScalingRequestError extends Error {
  readonly $metadata = { httpStatusCode: HTTP_BAD_REQUEST };

  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

export async function describeGroup(
  client: AutoScalingClient,
  name: string,
): Promise<AutoScalingGroup> {
  const response = await client.send(
    new DescribeAutoScalingGroupsCommand({ AutoScalingGroupNames: [name] }),
  );
  const group = response.AutoScalingGroups?.find((item) => item.AutoScalingGroupName === name);
  if (!group) {
    throw new AutoScalingRequestError(
      'AutoScalingGroupNotFound',
      `The Auto Scaling group ${name} does not exist.`,
    );
  }
  return group;
}
