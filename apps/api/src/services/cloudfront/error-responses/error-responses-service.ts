import type { CloudFrontClient, CustomErrorResponse } from '@aws-sdk/client-cloudfront';
import { conflictError, missingPartError } from '../cloudfront-errors.js';
import { saveDistribution } from '../distributions/distribution-store.js';
import { mergeChanges, toItemList } from '../merge-changes.js';
import {
  type ErrorResponseSettings,
  fromErrorResponse,
  toErrorResponse,
} from './error-response-settings.js';

export type ErrorResponseEdit = ErrorResponseSettings & { loaded?: ErrorResponseSettings };

export function createErrorResponsesService(getClient: () => CloudFrontClient) {
  async function saveResponses(
    distributionId: string,
    change: (responses: CustomErrorResponse[]) => CustomErrorResponse[],
  ): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => ({
      ...config,
      CustomErrorResponses: toItemList(change(config.CustomErrorResponses?.Items ?? [])),
    }));
  }

  async function addErrorResponse(distributionId: string, settings: ErrorResponseSettings) {
    await saveResponses(distributionId, (responses) => {
      if (responses.some((response) => response.ErrorCode === settings.errorCode)) {
        throw conflictError(
          `The distribution already has a custom error response for ${settings.errorCode}.`,
        );
      }
      return [...responses, fromErrorResponse(settings)];
    });
  }

  async function updateErrorResponse(
    distributionId: string,
    { loaded, ...edited }: ErrorResponseEdit,
  ): Promise<void> {
    const subject = `The custom error response for ${edited.errorCode}`;
    await saveResponses(distributionId, (responses) => {
      const index = responses.findIndex((response) => response.ErrorCode === edited.errorCode);
      const stored = responses[index];
      if (!stored) throw missingPartError(`${subject} does not exist.`);
      const current = toErrorResponse(stored);
      const merged = mergeChanges(
        subject,
        { current, edited, loaded },
        { groups: [['pagePath', 'responseCode']] },
      );
      return responses.with(index, fromErrorResponse(merged));
    });
  }

  async function deleteErrorResponse(distributionId: string, errorCode: number): Promise<void> {
    await saveResponses(distributionId, (responses) =>
      responses.filter((response) => response.ErrorCode !== errorCode),
    );
  }

  return { addErrorResponse, updateErrorResponse, deleteErrorResponse };
}

export type ErrorResponsesService = ReturnType<typeof createErrorResponsesService>;
