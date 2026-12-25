import { DeleteAccessLogSettingsCommand, UpdateStageCommand } from '@aws-sdk/client-apigatewayv2';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import type { HttpStage } from '../http-apis/http-api-mappers.js';
import type { HttpApiService } from '../http-apis/http-api-service.js';

export interface AccessLogInput {
  destinationArn: string;
  format: string;
}

/** The two settings belong together, so a save from an older state is refused. */
export interface SaveAccessLogInput extends AccessLogInput {
  loaded?: AccessLogInput | null;
}

export function accessLogSubject(stageName: string): string {
  return `The access logging of stage ${stageName}`;
}

/** Access logging of HTTP API stages: one line per request to a CloudWatch log group. */
export function createHttpLoggingService(context: ApigatewayContext, httpApis: HttpApiService) {
  async function updateAccessLog(
    apiId: string,
    stageName: string,
    input: SaveAccessLogInput,
  ): Promise<HttpStage> {
    if (input.loaded !== undefined) {
      const { accessLog } = await httpApis.getStage(apiId, stageName);
      assertLoadedState(accessLogSubject(stageName), input.loaded, accessLog);
    }
    await context.http().send(
      new UpdateStageCommand({
        ApiId: apiId,
        StageName: stageName,
        AccessLogSettings: { DestinationArn: input.destinationArn, Format: input.format },
      }),
    );
    return httpApis.getStage(apiId, stageName);
  }

  async function deleteAccessLog(apiId: string, stageName: string): Promise<HttpStage> {
    await context
      .http()
      .send(new DeleteAccessLogSettingsCommand({ ApiId: apiId, StageName: stageName }));
    return httpApis.getStage(apiId, stageName);
  }

  return { updateAccessLog, deleteAccessLog };
}

export type HttpLoggingService = ReturnType<typeof createHttpLoggingService>;
