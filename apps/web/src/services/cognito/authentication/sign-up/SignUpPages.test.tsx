import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import type { SchemaAttribute } from '../../cognito-types';
import {
  authenticationApiUrls,
  createSmsConfiguration,
  editPagePath,
  poolMocks,
  saveMock,
  sectionPath,
} from '../authentication-test-data';

const SIGN_UP_PATH = sectionPath('authentication/sign-up');
const DEFAULT_SCHEMA = createUserPoolDetail().schemaAttributes;

function customAttribute(overrides: Partial<SchemaAttribute>): SchemaAttribute {
  return {
    name: 'custom:tenant',
    dataType: 'String',
    required: false,
    mutable: true,
    developerOnly: false,
    minimum: '1',
    maximum: '64',
    ...overrides,
  };
}

function container(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { level: 2, name });
  const element = heading.closest<HTMLElement>('[data-testid="settings-container"]');
  if (!element) throw new Error(`No container for ${name}`);
  return element;
}

describe('SignUpPage', () => {
  it('should show the default sign-up settings and no custom attributes', async () => {
    mockApi(poolMocks());

    renderApp(SIGN_UP_PATH);

    expect(await screen.findByText('Send email message, verify email address')).toBeVisible();
    expect(document.title).toBe(`Sign-up | ${TEST_POOL_ID} | Cognito | us-east-1`);
    const verification = within(container('Attribute verification and user account confirmation'));
    expect(verification.getByText('Yes')).toBeVisible();
    expect(verification.getByText('Disabled')).toBeVisible();
    expect(within(container('Required attributes')).getByText('email')).toBeVisible();
    expect(screen.getByText('No custom attributes found')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: /Custom attributes/ })).toHaveTextContent(
      '(0)',
    );
    expect(within(container('Self-service sign-up')).getByText('Enabled')).toBeVisible();
  });

  it('should list the custom attributes sorted by name', async () => {
    mockApi(
      poolMocks({
        allowAdminCreateUserOnly: true,
        attributesRequireVerificationBeforeUpdate: ['email'],
        schemaAttributes: [
          ...DEFAULT_SCHEMA,
          customAttribute({ name: 'custom:tenant' }),
          customAttribute({
            name: 'custom:level',
            dataType: 'Number',
            mutable: false,
            minimum: '0',
            maximum: '10',
          }),
        ],
      }),
    );

    renderApp(SIGN_UP_PATH);

    const rows = await screen.findAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Name'),
      'custom:levelNumber010No',
      'custom:tenantString164Yes',
    ]);
    expect(screen.getByText('Email address')).toBeVisible();
    expect(within(container('Self-service sign-up')).getByText('Disabled')).toBeVisible();
  });
});

describe('EditAttributeVerificationPage', () => {
  it('should keep the original email until a new one is verified', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('attribute-verification') });
    renderApp(SIGN_UP_PATH);
    await user.click(
      await screen.findByRole('button', {
        name: 'Edit attribute verification and user account confirmation',
      }),
    );
    expect(
      await screen.findByRole('radio', { name: 'Send SMS message, verify phone number' }),
    ).toBeDisabled();

    // Act
    await user.click(
      screen.getByRole('checkbox', { name: /Keep original attribute value active/ }),
    );
    await user.click(screen.getByRole('checkbox', { name: /^Email address/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Attribute verification for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('attribute-verification')),
    ).toEqual([
      {
        attributesRequireVerificationBeforeUpdate: ['email'],
        loaded: { attributesToVerify: ['email'], attributesRequireVerificationBeforeUpdate: [] },
      },
    ]);
  });

  it('should verify phone numbers or email once SMS is configured', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({ smsConfiguration: createSmsConfiguration() }),
      ...saveMock('attribute-verification'),
    });
    renderApp(editPagePath('attributeVerification'));

    await user.click(
      await screen.findByRole('radio', {
        name: 'Send SMS message if phone number is available, otherwise send email message',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Sign-up/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('attribute-verification')),
    ).toEqual([
      {
        attributesToVerify: ['email', 'phone_number'],
        loaded: { attributesToVerify: ['email'], attributesRequireVerificationBeforeUpdate: [] },
      },
    ]);
  });

  it('should save both lists as shown after they were changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const saveUrl = authenticationApiUrls.setting('attribute-verification');
    const pool = createUserPoolDetail({ autoVerifiedAttributes: ['email'] });
    const fetchMock = mockApi({
      ...poolMocks(),
      ...changedElsewhere({
        read: cognitoApiUrls.userPool(),
        save: `PUT ${saveUrl}`,
        before: { userPool: pool },
        after: { userPool: { ...pool, autoVerifiedAttributes: [] } },
      }),
    });
    renderApp(editPagePath('attributeVerification'));
    await user.click(
      await screen.findByRole('checkbox', { name: /Keep original attribute value active/ }),
    );
    await user.click(screen.getByRole('checkbox', { name: /^Email address/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/The attribute verification changed since/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: /Sign-up/ });
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)).toEqual([
      {
        attributesRequireVerificationBeforeUpdate: ['email'],
        loaded: { attributesToVerify: ['email'], attributesRequireVerificationBeforeUpdate: [] },
      },
      {
        attributesToVerify: ['email'],
        attributesRequireVerificationBeforeUpdate: ['email'],
        loaded: { attributesToVerify: [], attributesRequireVerificationBeforeUpdate: [] },
      },
    ]);
  });

  it('should turn off Cognito-assisted verification', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('attribute-verification') });
    renderApp(editPagePath('attributeVerification'));

    await user.click(
      await screen.findByRole('checkbox', { name: /Allow Cognito to automatically send/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { level: 1, name: /Sign-up/ });
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('attribute-verification')),
    ).toEqual([
      {
        attributesToVerify: [],
        loaded: { attributesToVerify: ['email'], attributesRequireVerificationBeforeUpdate: [] },
      },
    ]);
  });
});

describe('AddCustomAttributesPage', () => {
  it('should add a String and a Number attribute', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('custom-attributes', 'POST') });
    renderApp(SIGN_UP_PATH);
    await user.click(
      (await screen.findAllByRole('button', { name: 'Add custom attributes' }))[0] as HTMLElement,
    );
    await screen.findByRole('heading', { level: 1, name: 'Add custom attributes' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name of attribute 1' }), 'tenant');
    await user.type(screen.getByRole('spinbutton', { name: 'Max of attribute 1' }), '64');
    await user.click(screen.getByRole('button', { name: 'Add another attribute' }));
    await user.type(screen.getByRole('textbox', { name: 'Name of attribute 2' }), 'level');
    await user.click(screen.getByRole('button', { name: /Type of attribute 2/ }));
    await user.click(await screen.findByRole('option', { name: 'Number' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Min of attribute 2' }), '0');
    await user.type(screen.getByRole('spinbutton', { name: 'Max of attribute 2' }), '10');
    // The editor labels each row's checkbox with its column, Mutable
    await user.click(screen.getAllByRole('checkbox', { name: 'Mutable' })[1] as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Custom attributes added to user pool lc-cog-test-pool.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'POST', authenticationApiUrls.setting('custom-attributes')),
    ).toEqual([
      {
        attributes: [
          { name: 'tenant', dataType: 'String', mutable: true, minimum: null, maximum: '64' },
          { name: 'level', dataType: 'Number', mutable: false, minimum: '0', maximum: '10' },
        ],
      },
    ]);
  });

  it('should refuse a name the pool already has', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...poolMocks({ schemaAttributes: [...DEFAULT_SCHEMA, customAttribute({})] }),
      ...saveMock('custom-attributes', 'POST'),
    });
    renderApp(editPagePath('customAttributes'));
    await user.type(await screen.findByRole('textbox', { name: 'Name of attribute 1' }), 'tenant');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Each custom attribute needs its own name.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'POST', authenticationApiUrls.setting('custom-attributes')),
    ).toHaveLength(0);
  });
});

describe('EditSelfRegistrationPage', () => {
  it('should turn self-registration off', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('self-registration') });
    renderApp(SIGN_UP_PATH);
    await user.click(await screen.findByRole('button', { name: 'Edit self-service sign-up' }));

    await user.click(await screen.findByRole('checkbox', { name: /Enable self-registration/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Self-service sign-up for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('self-registration')),
    ).toEqual([{ enabled: false }]);
  });
});
