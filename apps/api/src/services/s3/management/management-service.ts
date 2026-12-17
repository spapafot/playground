import { loadSection, type Section } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { type InventoryConfiguration, listInventoryConfigurations } from './inventory.js';
import { getLifecycleConfiguration, type LifecycleConfiguration } from './lifecycle.js';
import { getReplicationConfiguration, type ReplicationConfiguration } from './replication.js';

export interface BucketManagement {
  lifecycle: Section<LifecycleConfiguration>;
  replication: Section<ReplicationConfiguration>;
  inventory: Section<InventoryConfiguration[]>;
}

/** Everything on the Management tab. A bucket without rules answers with empty lists. */
export async function getBucketManagement(
  context: S3Context,
  bucket: string,
): Promise<BucketManagement> {
  const [lifecycle, replication, inventory] = await Promise.all([
    loadSection(() => getLifecycleConfiguration(context, bucket), {
      transitionMinimumSize: '',
      rules: [],
    }),
    loadSection(() => getReplicationConfiguration(context, bucket), { roleArn: '', rules: [] }),
    loadSection(() => listInventoryConfigurations(context, bucket), []),
  ]);
  return { lifecycle, replication, inventory };
}
