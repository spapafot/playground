import {
  type DistributionCustomErrorResponse,
  type InputOrigin,
  UpdateDistributionCommand,
} from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import { readDistribution, toErrorResponse } from './distributions-service.js';
import type {
  ErrorResponseInput,
  PrivateOriginAccessInput,
  SaveErrorResponseInput,
} from './networking-schemas.js';

const BUCKET = 'Bucket';

/**
 * Lets a distribution serve the private objects of its bucket origin, or stops that. The API takes
 * the switch only with the whole origin, so the stored one is sent along.
 */
export async function setPrivateOriginAccess(
  context: LightsailContext,
  distributionName: string,
  { isEnabled, loaded }: PrivateOriginAccessInput,
): Promise<void> {
  const { origin } = await readDistribution(context, distributionName);
  if (loaded) {
    assertLoadedState(`The origin of ${distributionName}`, loaded.originName, origin?.name ?? null);
  }
  if (!origin || origin.resourceType !== BUCKET) {
    throw new LightsailRequestError(
      'InvalidInputException',
      'Private origin access is for a distribution with a bucket as its origin.',
    );
  }
  const { name, regionName, protocolPolicy, responseTimeout, ipAddressType } = origin;
  const storedOrigin: InputOrigin = {
    name,
    regionName,
    protocolPolicy,
    responseTimeout,
    ipAddressType,
  };
  await context.lightsail().send(
    new UpdateDistributionCommand({
      distributionName,
      origin: storedOrigin,
      enablePrivateOriginAccess: isEnabled,
    }),
  );
}

function toSdkErrorResponse(input: ErrorResponseInput): DistributionCustomErrorResponse {
  return {
    errorCode: input.errorCode,
    errorCachingMinTTL: input.minimumTtl,
    // Left out for the default error page, which also takes away a stored page
    responsePagePath: input.responsePagePath,
    responseCode: input.responseCode,
  };
}

async function saveErrorResponses(
  context: LightsailContext,
  distributionName: string,
  customErrorResponses: DistributionCustomErrorResponse[],
): Promise<void> {
  await context
    .lightsail()
    .send(new UpdateDistributionCommand({ distributionName, customErrorResponses }));
}

/**
 * Adds or replaces what the distribution answers for one HTTP error code. The API takes only the
 * whole list, so the other entries come from a fresh read. `loaded` is the entry of `errorCode`
 * as the page showed it, null for none.
 */
export async function saveErrorResponse(
  context: LightsailContext,
  distributionName: string,
  errorCode: number,
  { errorResponse, loaded }: SaveErrorResponseInput,
): Promise<void> {
  const { customErrorResponses: stored = [] } = await readDistribution(context, distributionName);
  const index = stored.findIndex((entry) => entry.errorCode === errorCode);
  const current = stored[index];
  assertLoadedState(
    `The error response for ${errorCode} of ${distributionName}`,
    loaded,
    current ? toErrorResponse(current) : null,
  );
  const newCode = errorResponse.errorCode;
  if (newCode !== errorCode && stored.some((entry) => entry.errorCode === newCode)) {
    throw new LightsailRequestError(
      'OperationFailureException',
      `${distributionName} already has an error response for ${newCode}.`,
    );
  }
  const saved = toSdkErrorResponse(errorResponse);
  await saveErrorResponses(
    context,
    distributionName,
    current ? stored.with(index, saved) : [...stored, saved],
  );
}

export async function deleteErrorResponse(
  context: LightsailContext,
  distributionName: string,
  errorCode: number,
): Promise<void> {
  const { customErrorResponses: stored = [] } = await readDistribution(context, distributionName);
  const kept = stored.filter((entry) => entry.errorCode !== errorCode);
  if (kept.length === stored.length) return;
  await saveErrorResponses(context, distributionName, kept);
}
