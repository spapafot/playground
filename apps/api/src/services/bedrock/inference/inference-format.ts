import type { Tag } from '@aws-sdk/client-bedrock';

export interface BedrockArnParts {
  region: string;
  accountId: string;
  /** The resource type before the first "/", for example foundation-model. */
  resourceType: string;
  /** Everything after the first "/"; model ids hold ":" themselves ("...-v1:0"). */
  resourceId: string;
}

// arn:partition:service:region:account:resource, where the resource can hold ":" too
const ARN_FIELDS_BEFORE_RESOURCE = 5;
const REGION_FIELD = 3;
const ACCOUNT_FIELD = 4;

/** Splits a Bedrock ARN; a value that is not an ARN comes back as the resource id. */
export function parseBedrockArn(arn: string): BedrockArnParts {
  const fields = arn.split(':');
  if (fields[0] !== 'arn' || fields.length <= ARN_FIELDS_BEFORE_RESOURCE) {
    return { region: '', accountId: '', resourceType: '', resourceId: arn };
  }
  const resource = fields.slice(ARN_FIELDS_BEFORE_RESOURCE).join(':');
  const slash = resource.indexOf('/');
  return {
    region: fields[REGION_FIELD] ?? '',
    accountId: fields[ACCOUNT_FIELD] ?? '',
    resourceType: slash === -1 ? resource : resource.slice(0, slash),
    resourceId: slash === -1 ? '' : resource.slice(slash + 1),
  };
}

export function toIsoString(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toBedrockTags(tags: Record<string, string>): Tag[] {
  return Object.entries(tags).map(([key, value]) => ({ key, value }));
}

export function fromBedrockTags(tags: Tag[] | undefined): Record<string, string> {
  return Object.fromEntries(
    (tags ?? []).flatMap((tag) => (tag.key ? [[tag.key, tag.value ?? '']] : [])),
  );
}
