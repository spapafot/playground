import {
  AttachCertificateToDistributionCommand,
  type CacheSettings,
  CreateDistributionCommand,
  DeleteDistributionCommand,
  DetachCertificateFromDistributionCommand,
  type DistributionCustomErrorResponse,
  GetDistributionLatestCacheResetCommand,
  GetDistributionsCommand,
  type InputOrigin,
  type LightsailDistribution,
  type RegionName,
  ResetDistributionCacheCommand,
  UpdateDistributionBundleCommand,
  UpdateDistributionCommand,
} from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailLocation,
  type LightsailTag,
  toIso,
  toLocation,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';
import { toWebAddress } from '../web-addresses/web-address-name.js';
import { type DistributionWaf, toDistributionWaf } from './distribution-waf.js';
import type {
  CacheSettingsInput,
  CreateDistributionInput,
  OriginInput,
  UpdateDistributionInput,
} from './networking-schemas.js';

const HTTP_BAD_REQUEST = 400;

export interface DistributionOrigin {
  name: string;
  /** Instance, Bucket, LoadBalancer or ContainerService. */
  resourceType: string | null;
  regionName: string | null;
  /** http-only or https-only; a load balancer origin created without one has none. */
  protocolPolicy: string | null;
  responseTimeout: number | null;
  /** ipv4, dualstack or ipv6; null when it was never chosen. */
  ipAddressType: string | null;
  /** The distribution can serve the private objects of a bucket origin. */
  isPrivateAccessEnabled: boolean;
}

export interface CacheBehaviorPerPath {
  path: string;
  /** cache or dont-cache. */
  behavior: string;
}

export interface ForwardedCookies {
  /** none, allow-list or all. */
  option: string;
  cookiesAllowList: string[];
}

export interface ForwardedHeaders {
  option: string;
  headersAllowList: string[];
}

export interface ForwardedQueryStrings {
  option: boolean;
  queryStringsAllowList: string[];
}

/** How cached content is kept; null fields were not set (the emulator drops omitted fields). */
export interface DistributionCacheSettings {
  defaultTTL: number | null;
  minimumTTL: number | null;
  maximumTTL: number | null;
  allowedHTTPMethods: string | null;
  cachedHTTPMethods: string | null;
  forwardedCookies: ForwardedCookies | null;
  forwardedHeaders: ForwardedHeaders | null;
  forwardedQueryStrings: ForwardedQueryStrings | null;
}

/** The Lightsail web address that leads to a distribution. */
export interface DistributionWebAddress {
  /** "mysite", without amazonlightsail.com. */
  name: string;
  /** Creating, Attaching, Attached or Error. */
  state: string;
  errorDetails: string | null;
}

/** What the distribution answers when the origin answers with an HTTP error code. */
export interface DistributionErrorResponse {
  errorCode: number;
  /** How many seconds the error stays in the cache. */
  minimumTtl: number;
  /** The page and the code that the viewer gets; null for the default error page. */
  responsePagePath: string | null;
  responseCode: string | null;
}

/** A distribution as the Networking page and the distribution page show it. */
export interface DistributionSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** InProgress while a change deploys, then Deployed. */
  status: string;
  isEnabled: boolean;
  /** <id>.cdn.lightsail.local in the emulator, which does not resolve. */
  domainName: string | null;
  bundleId: string | null;
  /** The plan can be changed once; afterwards this is false. */
  ableToUpdateBundle: boolean;
  origin: DistributionOrigin | null;
  /** The origin's public DNS name, for a load balancer origin. */
  originPublicDns: string | null;
  defaultCacheBehavior: { behavior: string } | null;
  cacheBehaviorSettings: DistributionCacheSettings | null;
  cacheBehaviors: CacheBehaviorPerPath[];
  certificateName: string | null;
  alternativeDomainNames: string[];
  /** dualstack or ipv4. */
  ipAddressType: string | null;
  webAddress: DistributionWebAddress | null;
  errorResponses: DistributionErrorResponse[];
  waf: DistributionWaf;
  tags: LightsailTag[];
}

export interface DistributionCacheReset {
  /** InProgress, then Completed. */
  status: string;
  createdAt: string | null;
}

export function toCacheSettings(
  settings: CacheSettings | undefined,
): DistributionCacheSettings | null {
  if (!settings) return null;
  return {
    defaultTTL: settings.defaultTTL ?? null,
    minimumTTL: settings.minimumTTL ?? null,
    maximumTTL: settings.maximumTTL ?? null,
    allowedHTTPMethods: settings.allowedHTTPMethods ?? null,
    cachedHTTPMethods: settings.cachedHTTPMethods ?? null,
    forwardedCookies: settings.forwardedCookies
      ? {
          option: settings.forwardedCookies.option ?? 'none',
          cookiesAllowList: settings.forwardedCookies.cookiesAllowList ?? [],
        }
      : null,
    forwardedHeaders: settings.forwardedHeaders
      ? {
          option: settings.forwardedHeaders.option ?? 'none',
          headersAllowList: settings.forwardedHeaders.headersAllowList ?? [],
        }
      : null,
    forwardedQueryStrings: settings.forwardedQueryStrings
      ? {
          option: settings.forwardedQueryStrings.option ?? false,
          queryStringsAllowList: settings.forwardedQueryStrings.queryStringsAllowList ?? [],
        }
      : null,
  };
}

// The API's default when an entry is stored without one
const DEFAULT_ERROR_TTL_SECONDS = 10;

export function toErrorResponse(
  response: DistributionCustomErrorResponse,
): DistributionErrorResponse {
  return {
    errorCode: response.errorCode ?? 0,
    minimumTtl: response.errorCachingMinTTL ?? DEFAULT_ERROR_TTL_SECONDS,
    responsePagePath: response.responsePagePath || null,
    responseCode: response.responseCode || null,
  };
}

export function toDistributionSummary(
  distribution: LightsailDistribution,
  region: string,
): DistributionSummary {
  const { origin, subdomain } = distribution;
  return {
    name: distribution.name ?? '',
    arn: distribution.arn ?? null,
    createdAt: toIso(distribution.createdAt),
    location: toLocation(distribution.location, region),
    status: distribution.status ?? 'Unknown',
    isEnabled: distribution.isEnabled ?? false,
    domainName: distribution.domainName ?? null,
    bundleId: distribution.bundleId ?? null,
    ableToUpdateBundle: distribution.ableToUpdateBundle ?? false,
    origin: origin?.name
      ? {
          name: origin.name,
          resourceType: origin.resourceType ?? null,
          regionName: origin.regionName ?? null,
          protocolPolicy: origin.protocolPolicy ?? null,
          responseTimeout: origin.responseTimeout ?? null,
          ipAddressType: origin.ipAddressType ?? null,
          isPrivateAccessEnabled: origin.isPrivateOriginAccessEnabled ?? false,
        }
      : null,
    originPublicDns: distribution.originPublicDNS ?? null,
    defaultCacheBehavior: distribution.defaultCacheBehavior?.behavior
      ? { behavior: distribution.defaultCacheBehavior.behavior }
      : null,
    cacheBehaviorSettings: toCacheSettings(distribution.cacheBehaviorSettings),
    cacheBehaviors: (distribution.cacheBehaviors ?? [])
      .filter((behavior) => Boolean(behavior.path))
      .map((behavior) => ({ path: behavior.path ?? '', behavior: behavior.behavior ?? 'cache' })),
    certificateName: distribution.certificateName ?? null,
    alternativeDomainNames: distribution.alternativeDomainNames ?? [],
    ipAddressType: distribution.ipAddressType ?? null,
    webAddress: subdomain?.name
      ? {
          name: subdomain.name,
          state: subdomain.state ?? 'Unknown',
          errorDetails: subdomain.errorDetails ?? null,
        }
      : null,
    errorResponses: (distribution.customErrorResponses ?? []).map(toErrorResponse),
    waf: toDistributionWaf(distribution.waf),
    tags: toTags(distribution.tags),
  };
}

/** Without the settings that a request left out. */
function definedSettings(settings: CacheSettings): CacheSettings {
  return Object.fromEntries(
    Object.entries(settings).filter(([, value]) => value !== undefined),
  ) as CacheSettings;
}

/** The SDK's CacheSettings; allow lists are sent only with the "allow-list" option. */
export function toSdkCacheSettings(settings: CacheSettingsInput): CacheSettings {
  const { forwardedCookies, forwardedHeaders, forwardedQueryStrings } = settings;
  return {
    defaultTTL: settings.defaultTTL,
    minimumTTL: settings.minimumTTL,
    maximumTTL: settings.maximumTTL,
    allowedHTTPMethods: settings.allowedHTTPMethods,
    cachedHTTPMethods: settings.cachedHTTPMethods,
    forwardedCookies: forwardedCookies && {
      option: forwardedCookies.option,
      cookiesAllowList:
        forwardedCookies.option === 'allow-list' ? forwardedCookies.cookiesAllowList : undefined,
    },
    forwardedHeaders: forwardedHeaders && {
      option: forwardedHeaders.option,
      headersAllowList:
        forwardedHeaders.option === 'allow-list' ? forwardedHeaders.headersAllowList : undefined,
    },
    forwardedQueryStrings: forwardedQueryStrings && {
      option: forwardedQueryStrings.option,
      queryStringsAllowList: forwardedQueryStrings.option
        ? forwardedQueryStrings.queryStringsAllowList
        : undefined,
    },
  };
}

export function toSdkOrigin(origin: OriginInput, region: string): InputOrigin {
  return {
    name: origin.name,
    // The schema takes any text; the emulator refuses a Region it does not serve
    regionName: (origin.regionName ?? region) as RegionName,
    protocolPolicy: origin.protocolPolicy,
    ipAddressType: origin.ipAddressType,
  };
}

function distributionNotFound(distributionName: string): Error {
  return Object.assign(
    new Error(
      `The specified resource ${distributionName} does not exist within types [Distribution]. Please provide a valid resource name.`,
    ),
    { name: 'NotFoundException', $metadata: { httpStatusCode: HTTP_BAD_REQUEST } },
  );
}

export async function listDistributions(context: LightsailContext): Promise<DistributionSummary[]> {
  const distributions = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetDistributionsCommand({ pageToken }));
    return { items: output.distributions, nextPageToken: output.nextPageToken };
  });
  return distributions.map((distribution) => toDistributionSummary(distribution, context.region));
}

/** The emulator answers NotFoundException for a missing name; an empty list is treated the same. */
export async function readDistribution(
  context: LightsailContext,
  distributionName: string,
): Promise<LightsailDistribution> {
  const output = await context.lightsail().send(new GetDistributionsCommand({ distributionName }));
  const distribution = output.distributions?.find((item) => item.name === distributionName);
  if (!distribution) throw distributionNotFound(distributionName);
  return distribution;
}

export async function getDistribution(
  context: LightsailContext,
  distributionName: string,
): Promise<DistributionSummary> {
  return toDistributionSummary(await readDistribution(context, distributionName), context.region);
}

/**
 * Created InProgress, Deployed within a second. A missing origin answers 404. A web address is
 * created with the distribution, and a taken name refuses both.
 */
export async function createDistribution(
  context: LightsailContext,
  input: CreateDistributionInput,
): Promise<DistributionSummary> {
  const output = await context.lightsail().send(
    new CreateDistributionCommand({
      distributionName: input.distributionName,
      origin: toSdkOrigin(input.origin, context.region),
      defaultCacheBehavior: input.defaultCacheBehavior,
      cacheBehaviorSettings: input.cacheBehaviorSettings
        ? toSdkCacheSettings(input.cacheBehaviorSettings)
        : undefined,
      cacheBehaviors: input.cacheBehaviors.length > 0 ? input.cacheBehaviors : undefined,
      bundleId: input.bundleId,
      ipAddressType: input.ipAddressType,
      subdomainName: input.webAddressName,
      enableWaf: input.isWafEnabled,
      tags: toSdkTags(input.tags),
    }),
  );
  return output.distribution
    ? toDistributionSummary(output.distribution, context.region)
    : getDistribution(context, input.distributionName);
}

type CacheSettingField = keyof DistributionCacheSettings;

/** Cache settings that must fit each other: the default TTL lies between the other two. */
const TTL_FIELDS: readonly CacheSettingField[] = ['minimumTTL', 'defaultTTL', 'maximumTTL'];
/** Only a method that is allowed can be cached. */
const METHOD_FIELDS: readonly CacheSettingField[] = ['allowedHTTPMethods', 'cachedHTTPMethods'];

/** The form does not show the response timeout, and a save keeps it. */
function withoutResponseTimeout(origin: object | null | undefined): object | null | undefined {
  return origin && { ...origin, responseTimeout: null };
}

/** Refuses a save when a part that it changes is no longer as the form was opened with. */
function assertLoadedDistribution(
  current: DistributionSummary,
  { loaded, ...update }: UpdateDistributionInput,
): void {
  if (!loaded) return;
  const { name } = current;
  if (update.origin) {
    const [opened, stored] = [loaded.origin, current.origin].map(withoutResponseTimeout);
    assertLoadedState(`The origin of ${name}`, opened, stored);
  }
  // An override says what differs from the default behavior
  if (update.cacheBehaviors || update.defaultCacheBehavior) {
    const { defaultCacheBehavior, cacheBehaviors } = loaded;
    assertLoadedState(`The caching of ${name}`, cacheBehaviors, current.cacheBehaviors);
    assertLoadedState(`The caching of ${name}`, defaultCacheBehavior, current.defaultCacheBehavior);
  }
  const loadedSettings = loaded.cacheBehaviorSettings;
  if (!update.cacheBehaviorSettings || loadedSettings === undefined) return;
  const fields = Object.keys(update.cacheBehaviorSettings) as CacheSettingField[];
  const changedUnits = [TTL_FIELDS, METHOD_FIELDS].filter((unit) =>
    unit.some((field) => fields.includes(field)),
  );
  for (const field of new Set([...fields, ...changedUnits.flat()])) {
    assertLoadedState(
      `The caching of ${name}`,
      loadedSettings?.[field] ?? null,
      current.cacheBehaviorSettings?.[field] ?? null,
    );
  }
}

/**
 * Changes the origin, the caching or isEnabled; each change deploys again (InProgress).
 * UpdateDistribution replaces the origin, cacheBehaviorSettings and cacheBehaviors each as a whole,
 * so with `loaded` the settings that the form did not change are added from a fresh read.
 */
export async function updateDistribution(
  context: LightsailContext,
  distributionName: string,
  update: UpdateDistributionInput,
): Promise<void> {
  const current = update.loaded && (await readDistribution(context, distributionName));
  if (current) assertLoadedDistribution(toDistributionSummary(current, context.region), update);
  const isSameOrigin = current?.origin?.name === update.origin?.name;
  await context.lightsail().send(
    new UpdateDistributionCommand({
      distributionName,
      origin: update.origin && {
        ...toSdkOrigin(update.origin, context.region),
        // A request without these sets them back. The form has no field for the timeout, and it
        // sends the address type only for an instance.
        responseTimeout: isSameOrigin ? current?.origin?.responseTimeout : undefined,
        ipAddressType:
          update.origin.ipAddressType ??
          (isSameOrigin ? current?.origin?.ipAddressType : undefined),
      },
      defaultCacheBehavior: update.defaultCacheBehavior,
      cacheBehaviorSettings: update.cacheBehaviorSettings && {
        ...current?.cacheBehaviorSettings,
        ...definedSettings(toSdkCacheSettings(update.cacheBehaviorSettings)),
      },
      cacheBehaviors: update.cacheBehaviors,
      isEnabled: update.isEnabled,
    }),
  );
}

/** Allowed once per billing cycle; afterwards ableToUpdateBundle is false and this is a 409. */
export async function updateDistributionBundle(
  context: LightsailContext,
  distributionName: string,
  bundleId: string,
): Promise<void> {
  await context
    .lightsail()
    .send(new UpdateDistributionBundleCommand({ distributionName, bundleId }));
}

/**
 * AWS refuses these while a web address is attached. The emulator takes both: it leaves the web
 * address attached to a deleted distribution, or gives the distribution custom domains as well.
 */
async function assertNoWebAddress(
  context: LightsailContext,
  distributionName: string,
  action: string,
): Promise<void> {
  const { subdomain } = await readDistribution(context, distributionName);
  if (!subdomain?.name) return;
  throw new LightsailRequestError(
    'OperationFailureException',
    `The web address ${toWebAddress(subdomain.name)} is attached to ${distributionName}. Detach it before you ${action}.`,
  );
}

export async function deleteDistribution(
  context: LightsailContext,
  distributionName: string,
): Promise<void> {
  await assertNoWebAddress(context, distributionName, 'delete the distribution');
  await context.lightsail().send(new DeleteDistributionCommand({ distributionName }));
}

export async function resetDistributionCache(
  context: LightsailContext,
  distributionName: string,
): Promise<DistributionCacheReset> {
  const output = await context
    .lightsail()
    .send(new ResetDistributionCacheCommand({ distributionName }));
  return { status: output.status ?? 'InProgress', createdAt: toIso(output.createTime) };
}

/** Null before the first reset. */
export async function getLatestCacheReset(
  context: LightsailContext,
  distributionName: string,
): Promise<DistributionCacheReset | null> {
  const output = await context
    .lightsail()
    .send(new GetDistributionLatestCacheResetCommand({ distributionName }));
  if (!output.status && !output.createTime) return null;
  return { status: output.status ?? 'Unknown', createdAt: toIso(output.createTime) };
}

/**
 * Only an ISSUED certificate can be attached (409 otherwise); its domains become the
 * distribution's alternative domain names.
 */
export async function attachDistributionCertificate(
  context: LightsailContext,
  distributionName: string,
  certificateName: string,
): Promise<void> {
  await assertNoWebAddress(context, distributionName, 'attach a certificate');
  await context
    .lightsail()
    .send(new AttachCertificateToDistributionCommand({ distributionName, certificateName }));
}

export async function detachDistributionCertificate(
  context: LightsailContext,
  distributionName: string,
): Promise<void> {
  await context
    .lightsail()
    .send(new DetachCertificateFromDistributionCommand({ distributionName }));
}
