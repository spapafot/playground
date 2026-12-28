import {
  CognitoIdentityProviderClient,
  DescribeManagedLoginBrandingCommand,
  ListManagedLoginBrandingAssociationsCommand,
  ListUserPoolClientsCommand,
  UpdateManagedLoginBrandingCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteStyleAsset,
  getStyle,
  renameStyle,
  resetStyle,
  setStyleAsset,
  updateStyleSettings,
} from './style-editor-service.js';

const POOL_ID = 'us-east-1_abc123';
const STYLE_ID = '1b9655a0-8617-4b13-9d5e-265548fc8835';
const UPDATED = new Date('2026-11-20T10:00:00.000Z');
const SETTINGS = { componentClasses: { buttons: { borderRadius: 20 } } };
const LIGHT_LOGO = {
  Category: 'FORM_LOGO',
  ColorMode: 'LIGHT',
  Extension: 'PNG',
  Bytes: new Uint8Array([1, 2, 3]),
} as const;
const DARK_LOGO = { ...LIGHT_LOGO, ColorMode: 'DARK' } as const;

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function sentUpdates() {
  return cognitoMock
    .commandCalls(UpdateManagedLoginBrandingCommand)
    .map((call) => call.args[0].input);
}

const styleKeys = { UserPoolId: POOL_ID, ManagedLoginBrandingId: STYLE_ID };

beforeEach(() => {
  cognitoMock.reset();
  cognitoMock.on(UpdateManagedLoginBrandingCommand).resolves({});
  cognitoMock.on(ListManagedLoginBrandingAssociationsCommand).resolves({});
  cognitoMock.on(ListUserPoolClientsCommand).resolves({});
});

describe('getStyle', () => {
  it('should answer the complete settings and tell its own images from the provided ones', async () => {
    cognitoMock.on(DescribeManagedLoginBrandingCommand).resolves({
      ManagedLoginBranding: {
        ManagedLoginBrandingId: STYLE_ID,
        ManagedLoginBrandingName: 'Blue',
        UseCognitoProvidedValues: false,
        Settings: SETTINGS,
        Assets: [LIGHT_LOGO, { Category: 'FAVICON_ICO', ColorMode: 'DYNAMIC', Extension: 'ICO' }],
        LastModifiedDate: UPDATED,
      },
    });
    cognitoMock.on(ListManagedLoginBrandingAssociationsCommand).resolves({
      ManagedLoginBrandingAssociations: [{ ...styleKeys, ClientId: 'web', CreationDate: UPDATED }],
    });
    cognitoMock
      .on(ListUserPoolClientsCommand)
      .resolves({ UserPoolClients: [{ ClientId: 'web', ClientName: 'my web app' }] });

    const style = await getStyle(client, POOL_ID, STYLE_ID);

    expect(style).toEqual({
      managedLoginBrandingId: STYLE_ID,
      name: 'Blue',
      appClients: [
        { clientId: 'web', clientName: 'my web app', assignedDate: UPDATED.toISOString() },
      ],
      useCognitoProvidedValues: false,
      creationDate: null,
      lastModifiedDate: UPDATED.toISOString(),
      settings: SETTINGS,
      assets: [
        {
          category: 'FORM_LOGO',
          colorMode: 'LIGHT',
          extension: 'PNG',
          resourceId: null,
          image: 'AQID',
        },
        {
          category: 'FAVICON_ICO',
          colorMode: 'DYNAMIC',
          extension: 'ICO',
          resourceId: null,
          image: null,
        },
      ],
    });
    expect(cognitoMock.commandCalls(DescribeManagedLoginBrandingCommand)[0]?.args[0].input).toEqual(
      { ...styleKeys, ReturnMergedResources: true },
    );
  });

  it('should refuse an answer without a style as not found', async () => {
    cognitoMock.on(DescribeManagedLoginBrandingCommand).resolves({});

    await expect(getStyle(client, POOL_ID, STYLE_ID)).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
    });
  });
});

describe('renameStyle', () => {
  it.each([true, false])(
    'should keep whether the style has the values of Cognito (%s)',
    async (useCognitoProvidedValues) => {
      cognitoMock.on(DescribeManagedLoginBrandingCommand).resolves({
        ManagedLoginBranding: { UseCognitoProvidedValues: useCognitoProvidedValues },
      });

      await renameStyle(client, POOL_ID, STYLE_ID, 'Blue');

      expect(sentUpdates()).toEqual([
        {
          ...styleKeys,
          ManagedLoginBrandingName: 'Blue',
          UseCognitoProvidedValues: useCognitoProvidedValues,
        },
      ]);
    },
  );
});

describe('updateStyleSettings', () => {
  it('should send only the given settings', async () => {
    await updateStyleSettings(client, POOL_ID, STYLE_ID, SETTINGS);

    expect(sentUpdates()).toEqual([
      { ...styleKeys, UseCognitoProvidedValues: false, Settings: SETTINGS },
    ]);
  });
});

describe('setStyleAsset', () => {
  it('should send only the given image', async () => {
    const image = Buffer.from([1, 2, 3]);

    await setStyleAsset(client, POOL_ID, STYLE_ID, {
      category: 'FORM_LOGO',
      colorMode: 'LIGHT',
      extension: 'PNG',
      image,
    });

    expect(sentUpdates()).toEqual([
      {
        ...styleKeys,
        UseCognitoProvidedValues: false,
        Assets: [{ ...LIGHT_LOGO, Bytes: image }],
      },
    ]);
  });
});

describe('resetStyle', () => {
  it('should ask for the values that Cognito provides', async () => {
    await resetStyle(client, POOL_ID, STYLE_ID);

    expect(sentUpdates()).toEqual([{ ...styleKeys, UseCognitoProvidedValues: true }]);
  });
});

describe('deleteStyleAsset', () => {
  const lightLogo = { category: 'FORM_LOGO', colorMode: 'LIGHT' } as const;

  function styleHas(stored: { Settings?: typeof SETTINGS; Assets?: (typeof LIGHT_LOGO)[] }): void {
    cognitoMock
      .on(DescribeManagedLoginBrandingCommand, { ...styleKeys, ReturnMergedResources: false })
      .resolves({ ManagedLoginBranding: { ManagedLoginBrandingId: STYLE_ID, ...stored } });
  }

  it('should reset the style and give it everything back except the image', async () => {
    styleHas({
      Settings: SETTINGS,
      Assets: [LIGHT_LOGO, DARK_LOGO as unknown as typeof LIGHT_LOGO],
    });

    await deleteStyleAsset(client, POOL_ID, STYLE_ID, lightLogo);

    expect(sentUpdates()).toEqual([
      { ...styleKeys, UseCognitoProvidedValues: true },
      { ...styleKeys, UseCognitoProvidedValues: false, Settings: SETTINGS },
      { ...styleKeys, UseCognitoProvidedValues: false, Assets: [DARK_LOGO] },
    ]);
  });

  it('should send each remaining image in a request of its own', async () => {
    const background = { ...LIGHT_LOGO, Category: 'PAGE_BACKGROUND' };
    const header = { ...LIGHT_LOGO, Category: 'PAGE_HEADER_LOGO' };
    styleHas({ Assets: [LIGHT_LOGO, background, header] as unknown as (typeof LIGHT_LOGO)[] });

    await deleteStyleAsset(client, POOL_ID, STYLE_ID, lightLogo);

    expect(sentUpdates().map(({ Assets }) => Assets)).toEqual([undefined, [background], [header]]);
  });

  it('should only reset a style that has nothing else', async () => {
    styleHas({ Assets: [LIGHT_LOGO] });

    await deleteStyleAsset(client, POOL_ID, STYLE_ID, lightLogo);

    expect(sentUpdates()).toEqual([{ ...styleKeys, UseCognitoProvidedValues: true }]);
  });

  it('should keep the button icons of the identity providers beside the general one', async () => {
    const icon = { ...LIGHT_LOGO, Category: 'IDP_BUTTON_ICON' } as unknown as typeof LIGHT_LOGO;
    const googleIcon = { ...icon, ResourceId: 'Google' };
    styleHas({ Assets: [icon, googleIcon] });

    await deleteStyleAsset(client, POOL_ID, STYLE_ID, {
      category: 'IDP_BUTTON_ICON',
      colorMode: 'LIGHT',
    });

    expect(sentUpdates().at(-1)).toMatchObject({ Assets: [googleIcon] });
  });

  it('should give the image back when the rest cannot be saved', async () => {
    styleHas({ Settings: SETTINGS, Assets: [LIGHT_LOGO] });
    cognitoMock
      .on(UpdateManagedLoginBrandingCommand, { Settings: SETTINGS })
      .rejectsOnce(new Error('No connection'))
      .resolves({});

    await expect(deleteStyleAsset(client, POOL_ID, STYLE_ID, lightLogo)).rejects.toThrow(
      'No connection',
    );

    expect(sentUpdates().slice(-2)).toMatchObject([
      { Settings: SETTINGS },
      { Assets: [LIGHT_LOGO] },
    ]);
  });

  it('should refuse an image that Cognito provides as not found', async () => {
    styleHas({ Settings: SETTINGS });

    await expect(deleteStyleAsset(client, POOL_ID, STYLE_ID, lightLogo)).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
    });
    expect(sentUpdates()).toHaveLength(0);
  });
});
