import {
  type CloudFrontClient,
  CreateOriginAccessControlCommand,
  DeleteOriginAccessControlCommand,
  GetOriginAccessControlCommand,
  ListOriginAccessControlsCommand,
  type OriginAccessControlConfig,
  type OriginAccessControlOriginTypes,
  type OriginAccessControlSigningBehaviors,
  type OriginAccessControlSigningProtocols,
  type OriginAccessControlSummary,
  UpdateOriginAccessControlCommand,
} from '@aws-sdk/client-cloudfront';
import { listDistributionSummaries } from '../distributions/distribution-store.js';
import { mergeChanges } from '../merge-changes.js';
import { deleteWithETag, saveWithETag } from '../save-with-etag.js';

export interface OriginAccessControlSettings {
  name: string;
  description: string;
  /** "s3" or "lambda" for the origins that the emulator serves. */
  originType: string;
  /** "always", "never", "no-override" or "always-amz-auth". */
  signingBehavior: string;
  signingProtocol: string;
}

export interface OriginAccessControlDto extends OriginAccessControlSettings {
  id: string;
}

export interface OriginAccessControlDetailDto extends OriginAccessControlDto {
  /** The origins that sign their requests with it. */
  usedBy: { distributionId: string; originId: string }[];
}

export type OriginAccessControlEdit = OriginAccessControlSettings & {
  loaded?: OriginAccessControlSettings;
};

function toSettings(
  config: OriginAccessControlConfig | OriginAccessControlSummary | undefined,
): OriginAccessControlSettings {
  return {
    name: config?.Name ?? '',
    description: config?.Description ?? '',
    originType: config?.OriginAccessControlOriginType ?? '',
    signingBehavior: config?.SigningBehavior ?? '',
    signingProtocol: config?.SigningProtocol ?? '',
  };
}

function toConfig(settings: OriginAccessControlSettings): OriginAccessControlConfig {
  return {
    Name: settings.name,
    Description: settings.description,
    OriginAccessControlOriginType: settings.originType as OriginAccessControlOriginTypes,
    SigningBehavior: settings.signingBehavior as OriginAccessControlSigningBehaviors,
    SigningProtocol: settings.signingProtocol as OriginAccessControlSigningProtocols,
  };
}

export function createOriginAccessService(getClient: () => CloudFrontClient) {
  async function readControl(id: string) {
    const { OriginAccessControl: control, ETag: eTag } = await getClient().send(
      new GetOriginAccessControlCommand({ Id: id }),
    );
    return { state: toSettings(control?.OriginAccessControlConfig), eTag };
  }

  async function listOriginAccessControls(): Promise<OriginAccessControlDto[]> {
    const controls: OriginAccessControlDto[] = [];
    let marker: string | undefined;
    do {
      const { OriginAccessControlList: page } = await getClient().send(
        new ListOriginAccessControlsCommand({ Marker: marker }),
      );
      controls.push(
        ...(page?.Items ?? []).map((item) => ({ id: item.Id ?? '', ...toSettings(item) })),
      );
      marker = page?.NextMarker || undefined;
    } while (marker);
    return controls;
  }

  async function getOriginAccessControl(id: string): Promise<OriginAccessControlDetailDto> {
    // First, so a missing one answers 404 before the distributions are read
    const { state } = await readControl(id);
    const distributions = await listDistributionSummaries(getClient());
    return {
      id,
      ...state,
      usedBy: distributions.flatMap((distribution) =>
        (distribution.Origins?.Items ?? [])
          .filter((origin) => origin.OriginAccessControlId === id)
          .map((origin) => ({
            distributionId: distribution.Id ?? '',
            originId: origin.Id ?? '',
          })),
      ),
    };
  }

  async function createOriginAccessControl(
    settings: OriginAccessControlSettings,
  ): Promise<{ id: string }> {
    const { OriginAccessControl: control } = await getClient().send(
      new CreateOriginAccessControlCommand({ OriginAccessControlConfig: toConfig(settings) }),
    );
    return { id: control?.Id ?? '' };
  }

  async function updateOriginAccessControl(
    id: string,
    { loaded, ...edited }: OriginAccessControlEdit,
  ): Promise<void> {
    const subject = `The origin access control ${id}`;
    await saveWithETag(
      {
        subject,
        read: () => readControl(id),
        write: (settings, eTag) =>
          getClient().send(
            new UpdateOriginAccessControlCommand({
              Id: id,
              IfMatch: eTag,
              OriginAccessControlConfig: toConfig(settings),
            }),
          ),
      },
      (current) => mergeChanges(subject, { current, edited, loaded }),
    );
  }

  async function deleteOriginAccessControl(id: string): Promise<void> {
    await deleteWithETag(
      `The origin access control ${id}`,
      async () => (await readControl(id)).eTag,
      (eTag) => getClient().send(new DeleteOriginAccessControlCommand({ Id: id, IfMatch: eTag })),
    );
  }

  return {
    listOriginAccessControls,
    getOriginAccessControl,
    createOriginAccessControl,
    updateOriginAccessControl,
    deleteOriginAccessControl,
  };
}

export type OriginAccessService = ReturnType<typeof createOriginAccessService>;
