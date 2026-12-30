import {
  type CloudFrontClient,
  ListDistributionsByWebACLIdCommand,
} from '@aws-sdk/client-cloudfront';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { readConfig, saveDistribution } from '../distributions/distribution-store.js';
import { readAllItems } from '../read-all-items.js';

/** WAF's ARNs end in "<scope>/webacl/<name>/<id>". A distribution can also store another text. */
export function nameFromWebAclArn(arn: string): string {
  return arn.split('/').at(-2) ?? arn;
}

/** What the distribution stores for its web ACL: an ARN, or null for none. */
export async function readWebAclArn(
  client: CloudFrontClient,
  distributionId: string,
): Promise<string | null> {
  return (await readConfig(client, distributionId)).state.WebACLId || null;
}

/** Refused when the distribution has another web ACL than `expected` in the moment of the save. */
export async function saveWebAclArn(
  getClient: () => CloudFrontClient,
  distributionId: string,
  webAclArn: string | null,
  expected: string | null,
): Promise<void> {
  await saveDistribution(getClient, distributionId, (config) => {
    const current = config.WebACLId || null;
    if (current === webAclArn) return config;
    if (current !== expected) {
      throw changedSinceOpenedError(`The web ACL of distribution ${distributionId}`);
    }
    return { ...config, WebACLId: webAclArn ?? '' };
  });
}

/** The ARNs of the distributions that name this web ACL. */
export async function listDistributionArnsOf(
  client: CloudFrontClient,
  webAclArn: string,
): Promise<string[]> {
  const distributions = await readAllItems(
    async (Marker) =>
      (await client.send(new ListDistributionsByWebACLIdCommand({ WebACLId: webAclArn, Marker })))
        .DistributionList,
  );
  return distributions.map(({ ARN: arn = '' }) => arn);
}
