import {
  CreateMicrovmImageCommand,
  DeleteMicrovmImageCommand,
  DeleteMicrovmImageVersionCommand,
  GetMicrovmImageCommand,
  GetMicrovmImageVersionCommand,
  ListManagedMicrovmImagesCommand,
  ListManagedMicrovmImageVersionsCommand,
  ListMicrovmImageBuildsCommand,
  ListMicrovmImagesCommand,
  ListMicrovmImageVersionsCommand,
  UpdateMicrovmImageCommand,
  UpdateMicrovmImageVersionCommand,
  type CreateMicrovmImageRequest,
  type MicrovmImageVersionSummary,
} from '@aws-sdk/client-lambda-microvms';
import { type RoleChoice, withRole } from '../execution-role/new-role.js';
import { apiError, isAwsError } from '../lambda-common.js';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  compareVersionsDescending,
  imageNameFromArn,
  ownConnector,
  toBaseImageVersion,
  toImageBuild,
  toImageSummary,
  toImageVersion,
  type BaseImage,
  type MicrovmImageBuild,
  type MicrovmImageDetail,
  type MicrovmImageSummary,
  type MicrovmImageVersion,
} from './microvm-mappers.js';

const S3_URI_PATTERN = /^s3:\/\/([^/]+)\/(.+)$/;
const UNKNOWN_IMAGE_MESSAGE = 'Invalid ARN format: ';
const LOGGING_ACTIONS = ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'];

/** The settings every image version has; an update makes a new version with them. */
export interface ImageSettings {
  description?: string;
  baseImageArn: string;
  baseImageVersion?: string;
  codeUri: string;
  environment: Record<string, string>;
  /** An active VPC egress network connector; without one the image reaches the internet. */
  networkConnectorArn?: string;
  minimumMemoryInMiB?: number;
  allOsCapabilities: boolean;
  kmsKeyArn?: string;
}

export interface CreateImageInput extends ImageSettings {
  name: string;
  buildRole: RoleChoice;
  tags: Record<string, string>;
}

export interface UpdateImageInput extends ImageSettings {
  buildRoleArn: string;
  /** The latest version when the form opened, whose settings it started from. */
  loaded?: { latestVersion: string };
}

export interface MicrovmImageVersionDetail extends MicrovmImageVersion {
  builds: MicrovmImageBuild[];
}

function toImageConfig(settings: ImageSettings, buildRoleArn: string) {
  return {
    description: settings.description,
    baseImageArn: settings.baseImageArn,
    baseImageVersion: settings.baseImageVersion,
    buildRoleArn,
    codeArtifact: { uri: settings.codeUri },
    environmentVariables: settings.environment,
    egressNetworkConnectors: settings.networkConnectorArn
      ? [settings.networkConnectorArn]
      : undefined,
    resources: settings.minimumMemoryInMiB
      ? [{ minimumMemoryInMiB: settings.minimumMemoryInMiB }]
      : undefined,
    additionalOsCapabilities: settings.allOsCapabilities ? ['ALL'] : undefined,
    kmsKeyIdentifier: settings.kmsKeyArn,
  } satisfies Partial<CreateMicrovmImageRequest>;
}

/**
 * The form shows one connector of an image. A new choice takes the place of that one, and choosing
 * the internet drops them all.
 */
function toEgressConnectors(
  chosen: string | undefined,
  current: string[] | undefined,
): string[] | undefined {
  const shown = ownConnector(current);
  if ((chosen ?? null) === shown) return current;
  if (!chosen) return undefined;
  return [chosen, ...(shown ? (current ?? []).filter((arn) => arn !== shown) : [])];
}

/** The new build role reads the code package and writes the build logs. */
function newBuildRole(imageName: string, codeUri: string) {
  const [, bucket = '', key = ''] = S3_URI_PATTERN.exec(codeUri) ?? [];
  return {
    resourceName: imageName,
    statements: [
      { actions: ['s3:GetObject'], resources: [`arn:aws:s3:::${bucket}/${key}`] },
      {
        actions: LOGGING_ACTIONS,
        resources: [`arn:aws:logs:*:*:log-group:/aws/lambda-microvms/${imageName}:*`],
      },
    ],
  };
}

export async function listImages(context: LambdaContext): Promise<MicrovmImageSummary[]> {
  const images: MicrovmImageSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.lambdaMicrovms().send(new ListMicrovmImagesCommand({ nextToken }));
    images.push(...(page.items ?? []).map(toImageSummary));
    nextToken = page.nextToken ?? undefined;
  } while (nextToken);
  return images;
}

/** The versions of an image, newest first. */
async function readImageVersions(
  context: LambdaContext,
  imageName: string,
): Promise<MicrovmImageVersionSummary[]> {
  const versions: MicrovmImageVersionSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .lambdaMicrovms()
      .send(new ListMicrovmImageVersionsCommand({ imageIdentifier: imageName, nextToken }));
    versions.push(...(page.items ?? []));
    nextToken = page.nextToken ?? undefined;
  } while (nextToken);
  return versions.sort((first, second) =>
    compareVersionsDescending(first.imageVersion ?? '', second.imageVersion ?? ''),
  );
}

/**
 * The emulator looks an image up by name and answers a name it does not know as a malformed ARN
 * (400 ValidationException), so that answer becomes the 404 of a missing image.
 */
async function forImage<T>(imageName: string, request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (
      isAwsError(error, 'ValidationException') &&
      (error as Error).message.startsWith(UNKNOWN_IMAGE_MESSAGE)
    ) {
      throw apiError(
        'ResourceNotFoundException',
        404,
        `The MicroVM image ${imageName} does not exist.`,
      );
    }
    throw error;
  }
}

export async function getImage(
  context: LambdaContext,
  imageName: string,
): Promise<MicrovmImageDetail> {
  const [image, versions] = await forImage(
    imageName,
    Promise.all([
      context.lambdaMicrovms().send(new GetMicrovmImageCommand({ imageIdentifier: imageName })),
      readImageVersions(context, imageName),
    ]),
  );
  return {
    ...toImageSummary(image),
    updatedAt: image.updatedAt?.toISOString() ?? null,
    versions: versions.map(toImageVersion),
  };
}

export async function createImage(
  context: LambdaContext,
  input: CreateImageInput,
): Promise<MicrovmImageSummary> {
  return withRole(
    context,
    input.buildRole,
    newBuildRole(input.name, input.codeUri),
    async (buildRoleArn) => {
      const created = await context.lambdaMicrovms().send(
        new CreateMicrovmImageCommand({
          ...toImageConfig(input, buildRoleArn),
          name: input.name,
          tags: input.tags,
        }),
      );
      return toImageSummary({ ...created, latestActiveImageVersion: undefined });
    },
  );
}

/**
 * Builds a new version of the image. It has these settings and, as an update starts from nothing,
 * those of the latest version that the form doesn't have.
 */
export async function updateImage(
  context: LambdaContext,
  imageName: string,
  input: UpdateImageInput,
): Promise<void> {
  const [latest] = await forImage(imageName, readImageVersions(context, imageName));
  assertLoadedState(`The latest version of ${imageName}`, input.loaded, {
    latestVersion: latest?.imageVersion,
  });
  await forImage(
    imageName,
    context.lambdaMicrovms().send(
      new UpdateMicrovmImageCommand({
        ...toImageConfig(input, input.buildRoleArn),
        egressNetworkConnectors: toEgressConnectors(
          input.networkConnectorArn,
          latest?.egressNetworkConnectors,
        ),
        logging: latest?.logging,
        hooks: latest?.hooks,
        cpuConfigurations: latest?.cpuConfigurations,
        imageIdentifier: imageName,
      }),
    ),
  );
}

export async function deleteImage(context: LambdaContext, imageName: string): Promise<void> {
  await forImage(
    imageName,
    context.lambdaMicrovms().send(new DeleteMicrovmImageCommand({ imageIdentifier: imageName })),
  );
}

export async function getImageVersion(
  context: LambdaContext,
  imageName: string,
  imageVersion: string,
): Promise<MicrovmImageVersionDetail> {
  const microvms = context.lambdaMicrovms();
  const [version, builds] = await forImage(
    imageName,
    Promise.all([
      microvms.send(
        new GetMicrovmImageVersionCommand({ imageIdentifier: imageName, imageVersion }),
      ),
      microvms.send(
        new ListMicrovmImageBuildsCommand({ imageIdentifier: imageName, imageVersion }),
      ),
    ]),
  );
  return { ...toImageVersion(version), builds: (builds.items ?? []).map(toImageBuild) };
}

/** An inactive version can't run new MicroVMs. */
export async function setImageVersionStatus(
  context: LambdaContext,
  imageName: string,
  imageVersion: string,
  status: 'ACTIVE' | 'INACTIVE',
): Promise<void> {
  await forImage(
    imageName,
    context
      .lambdaMicrovms()
      .send(
        new UpdateMicrovmImageVersionCommand({ imageIdentifier: imageName, imageVersion, status }),
      ),
  );
}

export async function deleteImageVersion(
  context: LambdaContext,
  imageName: string,
  imageVersion: string,
): Promise<void> {
  await forImage(
    imageName,
    context
      .lambdaMicrovms()
      .send(new DeleteMicrovmImageVersionCommand({ imageIdentifier: imageName, imageVersion })),
  );
}

/** The AWS managed images an image builds on, with their versions. */
export async function listBaseImages(context: LambdaContext): Promise<BaseImage[]> {
  const microvms = context.lambdaMicrovms();
  const { items = [] } = await microvms.send(new ListManagedMicrovmImagesCommand({}));
  return Promise.all(
    items.map(async (image) => {
      const versions = await microvms.send(
        new ListManagedMicrovmImageVersionsCommand({ imageIdentifier: image.imageArn }),
      );
      return {
        name: imageNameFromArn(image.imageArn) ?? '',
        arn: image.imageArn ?? '',
        versions: (versions.items ?? [])
          .map(toBaseImageVersion)
          .sort((first, second) => compareVersionsDescending(first.version, second.version)),
      };
    }),
  );
}
