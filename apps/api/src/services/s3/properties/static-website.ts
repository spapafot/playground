import {
  DeleteBucketWebsiteCommand,
  GetBucketWebsiteCommand,
  PutBucketWebsiteCommand,
  type RoutingRule,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { readSetting } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

/** The path the emulator serves every bucket website under, in place of a host name of its own. */
const WEBSITE_PATH = '/_aws/s3-website';

// Strict, so a misspelled member is reported instead of silently dropped
const routingRuleSchema = z.strictObject({
  Condition: z
    .strictObject({
      HttpErrorCodeReturnedEquals: z.string().optional(),
      KeyPrefixEquals: z.string().optional(),
    })
    .optional(),
  Redirect: z.strictObject({
    HostName: z.string().optional(),
    HttpRedirectCode: z.string().optional(),
    Protocol: z.enum(['http', 'https']).optional(),
    ReplaceKeyPrefixWith: z.string().optional(),
    ReplaceKeyWith: z.string().optional(),
  }),
});

export const staticWebsiteSchema = z.discriminatedUnion('hostingType', [
  z.object({
    hostingType: z.literal('host'),
    indexDocument: z.string().trim().min(1),
    errorDocument: z.string().trim().nullable(),
    redirectionRules: z.array(routingRuleSchema),
  }),
  z.object({
    hostingType: z.literal('redirect'),
    hostName: z.string().trim().min(1),
    /** Null keeps the protocol of the request. */
    protocol: z.enum(['http', 'https']).nullable(),
  }),
]);

/** The website as the page last read it, null for none. */
export const loadedWebsiteSchema = z.object({ loaded: staticWebsiteSchema.nullable().optional() });

export const saveWebsiteSchema = staticWebsiteSchema.and(loadedWebsiteSchema);

export type StaticWebsiteInput = z.infer<typeof staticWebsiteSchema>;
/** The endpoint is where the emulator serves the website. */
export type StaticWebsite = StaticWebsiteInput & { endpoint: string };

type LoadedWebsite = z.infer<typeof loadedWebsiteSchema>['loaded'];

function websiteEndpoint(context: S3Context, bucket: string): string {
  return `${new URL(`${WEBSITE_PATH}/${bucket}/`, context.endpoint)}`;
}

export async function getStaticWebsite(
  context: S3Context,
  bucket: string,
): Promise<StaticWebsite | null> {
  const response = await context.s3().send(new GetBucketWebsiteCommand({ Bucket: bucket }));
  const endpoint = websiteEndpoint(context, bucket);
  const redirect = response.RedirectAllRequestsTo;
  if (redirect) {
    return {
      hostingType: 'redirect',
      hostName: redirect.HostName ?? '',
      protocol: redirect.Protocol ?? null,
      endpoint,
    };
  }
  return {
    hostingType: 'host',
    indexDocument: response.IndexDocument?.Suffix ?? '',
    errorDocument: response.ErrorDocument?.Key ?? null,
    redirectionRules: (response.RoutingRules ?? []) as z.infer<typeof routingRuleSchema>[],
    endpoint,
  };
}

async function assertLoadedWebsite(
  context: S3Context,
  bucket: string,
  loaded: LoadedWebsite,
): Promise<void> {
  if (loaded === undefined) return;
  const stored = await readSetting(() => getStaticWebsite(context, bucket));
  // Parsed like the loaded one, which drops the endpoint: it is not a part of the setting
  const current = stored && staticWebsiteSchema.parse(stored);
  assertLoadedState(`The static website of the bucket "${bucket}"`, loaded, current);
}

export async function setStaticWebsite(
  context: S3Context,
  bucket: string,
  website: StaticWebsiteInput,
  loaded?: LoadedWebsite,
): Promise<void> {
  await assertLoadedWebsite(context, bucket, loaded);
  await context.s3().send(
    new PutBucketWebsiteCommand({
      Bucket: bucket,
      WebsiteConfiguration:
        website.hostingType === 'redirect'
          ? {
              RedirectAllRequestsTo: {
                HostName: website.hostName,
                Protocol: website.protocol ?? undefined,
              },
            }
          : {
              IndexDocument: { Suffix: website.indexDocument },
              ErrorDocument: website.errorDocument ? { Key: website.errorDocument } : undefined,
              RoutingRules:
                website.redirectionRules.length > 0
                  ? (website.redirectionRules as RoutingRule[])
                  : undefined,
            },
    }),
  );
}

export async function deleteStaticWebsite(
  context: S3Context,
  bucket: string,
  loaded?: LoadedWebsite,
): Promise<void> {
  await assertLoadedWebsite(context, bucket, loaded);
  await context.s3().send(new DeleteBucketWebsiteCommand({ Bucket: bucket }));
}
