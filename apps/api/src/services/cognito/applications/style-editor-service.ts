import {
  type AssetCategoryType,
  type AssetExtensionType,
  type AssetType,
  type CognitoIdentityProviderClient,
  type ColorSchemeModeType,
  DescribeManagedLoginBrandingCommand,
  type ManagedLoginBrandingType,
  ResourceNotFoundException,
  UpdateManagedLoginBrandingCommand,
  type UpdateManagedLoginBrandingCommandInput,
} from '@aws-sdk/client-cognito-identity-provider';
import { withRollback } from '../../shared/with-rollback.js';
import {
  listAssignedAppClients,
  type ManagedLoginStyle,
  toStyleSummary,
} from './style-assignments-service.js';

export interface StyleAsset {
  category: string;
  colorMode: string;
  extension: string;
  /** The identity provider of a button icon; null for the icon of every other provider. */
  resourceId: string | null;
  /** Base64 of an image of this style; null for one that Cognito provides. */
  image: string | null;
}

/** The settings document of a style: nested objects with colors, sizes, switches and choices. */
export type StyleSettings = NonNullable<UpdateManagedLoginBrandingCommandInput['Settings']>;

export interface StyleDetail extends ManagedLoginStyle {
  /** Complete: Cognito's defaults with the changes of this style. */
  settings: StyleSettings;
  assets: StyleAsset[];
}

export interface StyleAssetKey {
  category: AssetCategoryType;
  colorMode: ColorSchemeModeType;
  resourceId?: string;
}

export interface NewStyleAsset extends StyleAssetKey {
  extension: AssetExtensionType;
  image: Buffer;
}

/** What a missing resource answers in Cognito, so the API maps it to 404. */
const NOT_FOUND_STATUS = 400;

function toAssetDto(asset: AssetType): StyleAsset {
  return {
    category: asset.Category ?? '',
    colorMode: asset.ColorMode ?? '',
    extension: asset.Extension ?? '',
    resourceId: asset.ResourceId ?? null,
    image: asset.Bytes?.length ? Buffer.from(asset.Bytes).toString('base64') : null,
  };
}

async function describeStyle(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  { withDefaults }: { withDefaults: boolean },
): Promise<ManagedLoginBrandingType> {
  const { ManagedLoginBranding } = await client.send(
    new DescribeManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ManagedLoginBrandingId: styleId,
      ReturnMergedResources: withDefaults,
    }),
  );
  if (!ManagedLoginBranding) {
    throw new ResourceNotFoundException({
      message: `Style ${styleId} does not exist.`,
      $metadata: { httpStatusCode: NOT_FOUND_STATUS },
    });
  }
  return ManagedLoginBranding;
}

export async function getStyle(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
): Promise<StyleDetail> {
  const [style, appClients] = await Promise.all([
    describeStyle(client, userPoolId, styleId, { withDefaults: true }),
    listAssignedAppClients(client, userPoolId, styleId),
  ]);
  return {
    ...toStyleSummary(style),
    appClients,
    settings: style.Settings ?? {},
    assets: (style.Assets ?? []).map(toAssetDto),
  };
}

/** An update that says nothing about Cognito's values would count as a change of the style. */
export async function renameStyle(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  name: string,
): Promise<void> {
  const style = await describeStyle(client, userPoolId, styleId, { withDefaults: false });
  await client.send(
    new UpdateManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ManagedLoginBrandingId: styleId,
      ManagedLoginBrandingName: name,
      UseCognitoProvidedValues: style.UseCognitoProvidedValues ?? false,
    }),
  );
}

/** `settings` holds only what changes: Cognito keeps every setting that the request leaves out. */
export async function updateStyleSettings(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  settings: StyleSettings,
): Promise<void> {
  await client.send(
    new UpdateManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ManagedLoginBrandingId: styleId,
      UseCognitoProvidedValues: false,
      Settings: settings,
    }),
  );
}

/** Replaces the image with the same key; every other image stays. */
export async function setStyleAsset(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  asset: NewStyleAsset,
): Promise<void> {
  await client.send(
    new UpdateManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ManagedLoginBrandingId: styleId,
      UseCognitoProvidedValues: false,
      Assets: [
        {
          Category: asset.category,
          ColorMode: asset.colorMode,
          Extension: asset.extension,
          Bytes: asset.image,
          ResourceId: asset.resourceId,
        },
      ],
    }),
  );
}

/** Back to what Cognito provides: every setting and image of the style is gone. */
export async function resetStyle(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
): Promise<void> {
  await client.send(
    new UpdateManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ManagedLoginBrandingId: styleId,
      UseCognitoProvidedValues: true,
    }),
  );
}

/**
 * Cognito has no operation that takes one image away. The style is reset and gets everything
 * back except that image; when that fails, it gets everything back.
 */
export async function deleteStyleAsset(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  { category, colorMode, resourceId }: StyleAssetKey,
): Promise<void> {
  const stored = await describeStyle(client, userPoolId, styleId, { withDefaults: false });
  const assets = stored.Assets ?? [];
  const remaining = assets.filter(
    (asset) =>
      asset.Category !== category ||
      asset.ColorMode !== colorMode ||
      asset.ResourceId !== resourceId,
  );
  if (remaining.length === assets.length) {
    throw new ResourceNotFoundException({
      message: `Style ${styleId} has no image of its own for ${category} (${colorMode}).`,
      $metadata: { httpStatusCode: NOT_FOUND_STATUS },
    });
  }
  const hasSettings = Object.keys(stored.Settings ?? {}).length > 0;

  // One request takes 2 MB, which two uploaded images can exceed, so each one goes on its own
  async function putBack(images: AssetType[]): Promise<void> {
    const parts = [
      ...(hasSettings ? [{ Settings: stored.Settings }] : []),
      ...images.map((image) => ({ Assets: [image] })),
    ];
    for (const part of parts) {
      await client.send(
        new UpdateManagedLoginBrandingCommand({
          UserPoolId: userPoolId,
          ManagedLoginBrandingId: styleId,
          UseCognitoProvidedValues: false,
          ...part,
        }),
      );
    }
  }

  await withRollback(async (onFailure) => {
    await resetStyle(client, userPoolId, styleId);
    onFailure(() => putBack(assets));
    await putBack(remaining);
  });
}
