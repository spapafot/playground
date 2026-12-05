import { type EC2Client, paginateDescribeInstances } from '@aws-sdk/client-ec2';

const TERMINATED_STATE = 'terminated';

/**
 * The dashboard count: every instance that is not terminated. Terminated instances stay in
 * DescribeInstances for a while, as in AWS, so they are left out here instead of by a filter.
 */
export async function countActiveInstances(getClient: () => EC2Client): Promise<number> {
  let count = 0;
  for await (const page of paginateDescribeInstances({ client: getClient() }, {})) {
    for (const reservation of page.Reservations ?? []) {
      count += (reservation.Instances ?? []).filter(
        (instance) => instance.State?.Name !== TERMINATED_STATE,
      ).length;
    }
  }
  return count;
}
