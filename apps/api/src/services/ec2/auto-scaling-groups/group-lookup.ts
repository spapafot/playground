import {
  type AutoScalingClient,
  type AutoScalingGroup,
  DescribeAutoScalingGroupsCommand,
  DescribeWarmPoolCommand,
  type Instance,
  type WarmPoolConfiguration,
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

const UNREAD_INPUT_ERROR = 'MalformedInput';

/**
 * The emulator answers "Unknown" to a value it cannot read. The routes check every value but the
 * size of the numbers: the API reference names no maximum for most of them.
 */
export function withPlainInputError(error: Error): Error {
  if (error.name !== UNREAD_INPUT_ERROR) return error;
  return new AutoScalingRequestError(
    UNREAD_INPUT_ERROR,
    'Auto Scaling could not read one of the values. If you entered a very large number, enter a smaller one.',
  );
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

/** The group does not list the instances of its warm pool. No configuration: it has no pool. */
export async function describeWarmPool(
  client: AutoScalingClient,
  groupName: string,
): Promise<{ configuration?: WarmPoolConfiguration; instances: Instance[] }> {
  const instances: Instance[] = [];
  let configuration: WarmPoolConfiguration | undefined;
  let nextToken: string | undefined;
  do {
    const response = await client.send(
      new DescribeWarmPoolCommand({ AutoScalingGroupName: groupName, NextToken: nextToken }),
    );
    configuration = response.WarmPoolConfiguration;
    instances.push(...(response.Instances ?? []));
    nextToken = response.NextToken;
  } while (nextToken);
  return { configuration, instances };
}
