import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import type { SchemaAttribute } from '../../cognito-types';
import { createTestUser, TEST_SUB, usersGroupsApiUrls } from '../users-groups-test-data';

const EDIT_PATH = `/cognito/user-pools/${TEST_POOL_ID}/user-management/users/details/${TEST_SUB}/edit-attributes`;
const ATTRIBUTES_URL = `${usersGroupsApiUrls.user(TEST_SUB)}/attributes`;

function schemaAttribute(name: string, overrides: Partial<SchemaAttribute> = {}): SchemaAttribute {
  return {
    name,
    dataType: 'String',
    required: false,
    mutable: true,
    developerOnly: false,
    minimum: null,
    maximum: null,
    ...overrides,
  };
}

const POOL = createUserPoolDetail({
  schemaAttributes: [
    schemaAttribute('sub', { mutable: false, required: true }),
    schemaAttribute('email', { required: true }),
    schemaAttribute('email_verified', { dataType: 'Boolean' }),
    schemaAttribute('given_name'),
    schemaAttribute('family_name'),
  ],
});

const USER = createTestUser({
  attributes: [
    { name: 'email', value: 'ana@example.com' },
    { name: 'email_verified', value: 'true' },
    { name: 'family_name', value: 'Lima' },
    { name: 'sub', value: TEST_SUB },
  ],
});

function mockEditApi() {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: POOL } },
    [usersGroupsApiUrls.user(TEST_SUB)]: { body: { user: USER } },
    [usersGroupsApiUrls.userGroups(TEST_SUB)]: { body: { groups: [] } },
    [usersGroupsApiUrls.groups()]: { body: { groups: [] } },
    [`PUT ${ATTRIBUTES_URL}`]: { status: 204 },
  });
}

describe('EditUserAttributesPage', () => {
  it('should list the editable attributes without sub', async () => {
    mockEditApi();

    renderApp(EDIT_PATH);

    expect(await screen.findByDisplayValue('ana@example.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Lima')).toBeInTheDocument();
    expect(screen.queryByDisplayValue(TEST_SUB)).not.toBeInTheDocument();
  });

  it('should send the changed, added and removed attributes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(EDIT_PATH);
    const familyName = await screen.findByDisplayValue('Lima');
    await user.click(screen.getByRole('button', { name: /Value 2/ }));
    await user.click(screen.getByRole('option', { name: 'false' }));
    // Rows: email, email_verified, family_name; family_name is removed
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[1] as HTMLElement);
    expect(familyName).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add attribute' }));
    await user.click(screen.getByRole('button', { name: /Attribute name 3/ }));
    await user.click(screen.getByRole('option', { name: 'given_name' }));
    await user.type(screen.getByRole('textbox', { name: 'Value 3' }), 'Ana');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Attributes of user ana@example.com updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', ATTRIBUTES_URL)).toEqual([
      {
        attributes: [
          { name: 'email', value: 'ana@example.com' },
          { name: 'email_verified', value: 'false' },
          { name: 'given_name', value: 'Ana' },
        ],
        removedAttributeNames: ['family_name'],
        loaded: USER.attributes.slice(0, 2),
      },
    ]);
  });

  it('should compare with the attributes that the form was opened with', async () => {
    // Arrange: another attribute is set elsewhere, and a failed save reads the user again
    const user = userEvent.setup();
    let isFirstSave = true;
    const changedUser = createTestUser({
      attributes: [...USER.attributes, { name: 'given_name', value: 'Ana' }],
    });
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: POOL } },
      [usersGroupsApiUrls.user(TEST_SUB)]: () => ({
        body: { user: isFirstSave ? USER : changedUser },
      }),
      [usersGroupsApiUrls.userGroups(TEST_SUB)]: { body: { groups: [] } },
      [usersGroupsApiUrls.groups()]: { body: { groups: [] } },
      [`PUT ${ATTRIBUTES_URL}`]: () => {
        if (!isFirstSave) return { status: 204 };
        isFirstSave = false;
        return { status: 400, body: errorBody('TooManyRequestsException', 'Try again later.') };
      },
    });
    renderApp(EDIT_PATH);
    await user.type(await screen.findByDisplayValue('Lima'), 's');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again later.');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Attributes of user ana@example.com updated.');
    expect(getRequestBodies(fetchMock, 'PUT', ATTRIBUTES_URL)[1]).toEqual({
      attributes: [{ name: 'family_name', value: 'Limas' }],
      removedAttributeNames: [],
      loaded: USER.attributes.slice(0, 2),
    });
  });

  it('should save an email address as the page shows it after a change elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const elsewhere = [
      { name: 'email', value: 'elsewhere@example.com' },
      { name: 'email_verified', value: 'false' },
    ];
    const fetchMock = mockApi({
      [cognitoApiUrls.userPool()]: { body: { userPool: POOL } },
      [usersGroupsApiUrls.userGroups(TEST_SUB)]: { body: { groups: [] } },
      [usersGroupsApiUrls.groups()]: { body: { groups: [] } },
      ...changedElsewhere({
        read: usersGroupsApiUrls.user(TEST_SUB),
        save: `PUT ${ATTRIBUTES_URL}`,
        before: { user: USER },
        after: { user: createTestUser({ attributes: elsewhere }) },
      }),
    });
    renderApp(EDIT_PATH);
    const email = await screen.findByDisplayValue('ana@example.com');
    await user.clear(email);
    await user.type(email, 'new@example.com');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(/The email address or phone number changed since/),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert: a new address alone would lose the "true" that the page shows
    await screen.findByText(/^Attributes of user .* updated\.$/);
    const attributes = [
      { name: 'email', value: 'new@example.com' },
      { name: 'email_verified', value: 'true' },
    ];
    expect(getRequestBodies(fetchMock, 'PUT', ATTRIBUTES_URL)).toEqual([
      { attributes, removedAttributeNames: [], loaded: USER.attributes.slice(0, 2) },
      { attributes, removedAttributeNames: [], loaded: elsewhere },
    ]);
  });

  it('should not let a required attribute be removed', async () => {
    mockEditApi();

    renderApp(EDIT_PATH);

    await screen.findByDisplayValue('ana@example.com');
    // email is required, so only email_verified and family_name have a Remove button
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(2);
  });

  it('should ask for a value before saving', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(EDIT_PATH);
    await user.clear(await screen.findByDisplayValue('Lima'));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Enter a value, or remove the attribute.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', ATTRIBUTES_URL)).toHaveLength(0);
  });
});
