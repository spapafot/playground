import { GetAccessGrantCommand, GetAccessGrantsLocationCommand } from '@aws-sdk/client-s3-control';
import { getControlTags, setControlTags } from '../shared/control-tags.js';
import type { TagMap } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { TagsChange } from '../../shared/save-tags.js';

/** The two Access Grants resources below the instance that carry their own tags. */
export type GrantsResourceKind = 'locations' | 'grants';

async function getResourceArn(
  context: S3AreaContext,
  kind: GrantsResourceKind,
  id: string,
): Promise<string> {
  const AccountId = await context.accountId();
  if (kind === 'locations') {
    const location = await context
      .s3Control()
      .send(new GetAccessGrantsLocationCommand({ AccountId, AccessGrantsLocationId: id }));
    return location.AccessGrantsLocationArn ?? '';
  }
  const grant = await context
    .s3Control()
    .send(new GetAccessGrantCommand({ AccountId, AccessGrantId: id }));
  return grant.AccessGrantArn ?? '';
}

export async function getGrantsResourceTags(
  context: S3AreaContext,
  kind: GrantsResourceKind,
  id: string,
): Promise<TagMap> {
  return getControlTags(context, await getResourceArn(context, kind, id));
}

export async function setGrantsResourceTags(
  context: S3AreaContext,
  kind: GrantsResourceKind,
  id: string,
  change: TagsChange,
): Promise<void> {
  await setControlTags(context, await getResourceArn(context, kind, id), change);
}
