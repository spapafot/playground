import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  API,
  createOAuthClientSummary,
  TOKEN_VAULT,
} from '../identity-memory/identity-memory-test-data';
import {
  createApiKey,
  createWorkloadIdentity,
  IDENTITY_API,
  IDENTITY_NAME,
  KEY_NAME,
} from './identity-test-data';

const PAGE = '/bedrock-agentcore/outbound-auth';
const KEY_PAGE = `${PAGE}/api-keys/${KEY_NAME}`;
const IDENTITY_PAGE = `${PAGE}/workload-identities/${IDENTITY_NAME}`;
const NEW_KEY = 'a-new-key';
const LISTS = {
  [API.oauthClients]: { body: { credentialProviders: [] } },
  [API.tokenVault]: { body: { tokenVault: TOKEN_VAULT } },
  [IDENTITY_API.apiKeys]: { body: { credentialProviders: [] } },
  [IDENTITY_API.workloadIdentities]: { body: { workloadIdentities: [] } },
};

const save = () => screen.getByRole('button', { name: 'Save changes' });

describe('API keys', () => {
  it('should list a key beside an OAuth client of the same name and delete only the key', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      ...LISTS,
      [API.oauthClients]: {
        body: { credentialProviders: [createOAuthClientSummary({ name: KEY_NAME })] },
      },
      [IDENTITY_API.apiKeys]: () => ({
        body: { credentialProviders: isDeleted ? [] : [createApiKey()] },
      }),
      [`DELETE ${IDENTITY_API.apiKey}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    const row = within(await screen.findByRole('row', { name: /API key/ }));
    expect(row.getByRole('link', { name: KEY_NAME })).toHaveAttribute('href', KEY_PAGE);

    // Act
    await user.click(row.getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete API key' }));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`API key ${KEY_NAME} was deleted.`)).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('row', { name: /API key/ })).toBeNull());
    expect(screen.getByRole('row', { name: /OAuth client/ })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', IDENTITY_API.apiKey)).toHaveLength(1);
  });

  it('should add a key from the menu without showing what was typed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LISTS,
      [`POST ${IDENTITY_API.apiKeys}`]: {
        status: 201,
        body: { credentialProvider: createApiKey() },
      },
      [IDENTITY_API.apiKey]: { body: { credentialProvider: createApiKey() } },
    });
    renderApp(PAGE);
    const [menu] = await screen.findAllByRole('button', { name: 'Add Outbound Auth' });
    await user.click(menu as HTMLElement);
    await user.click(await screen.findByRole('menuitem', { name: 'API key' }));
    await screen.findByRole('heading', { level: 1, name: 'Add API key' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add API key' }));
    expect(screen.getByText('Enter a name.')).toBeVisible();
    expect(screen.getByText('Enter the API key.')).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), KEY_NAME);
    const keyInput = screen.getByLabelText('API key');
    expect(keyInput).toHaveAttribute('type', 'password');
    await user.type(keyInput, NEW_KEY);
    await user.click(screen.getByRole('button', { name: 'Add API key' }));

    // Assert
    expect(await screen.findByText(`API key ${KEY_NAME} added.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', IDENTITY_API.apiKeys)).toEqual([
      { name: KEY_NAME, apiKey: NEW_KEY },
    ]);
    expect(await screen.findByText('API key secret ARN')).toBeVisible();
  });

  it('should ask again before a key that was stored meanwhile is replaced', async () => {
    // Arrange
    const user = userEvent.setup();
    // The date of the API key stays the same when its key is replaced
    const { secretArn, secretJsonKey } = createApiKey();
    const stored = { secretArn, secretJsonKey };
    const fetchMock = mockApi(
      changedElsewhere({
        read: IDENTITY_API.apiKey,
        save: `PUT ${IDENTITY_API.apiKey}`,
        before: { credentialProvider: createApiKey() },
        after: { credentialProvider: createApiKey({ secretVersionId: 'version-2' }) },
        saved: { status: 200, body: { credentialProvider: createApiKey() } },
      }),
    );
    renderApp(`${KEY_PAGE}/edit`);
    const keyInput = await screen.findByLabelText('API key');
    expect(keyInput).toHaveValue('');
    await user.type(keyInput, NEW_KEY);

    // Act
    await user.click(save());
    await screen.findByText(/Save again to replace the key that was stored meanwhile/);
    expect(keyInput).toHaveValue(NEW_KEY);
    await user.click(save());

    // Assert
    expect(await screen.findByText(`API key ${KEY_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', IDENTITY_API.apiKey)).toEqual([
      { apiKey: NEW_KEY, loaded: { ...stored, secretVersionId: 'version-1' } },
      { apiKey: NEW_KEY, loaded: { ...stored, secretVersionId: 'version-2' } },
    ]);
  });

  it("should say that a new key takes the place of the user's own secret", async () => {
    const secretArn = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:lc-own';
    const credentialProvider = createApiKey({ secretSource: 'EXTERNAL', secretArn });
    mockApi({ [IDENTITY_API.apiKey]: { body: { credentialProvider } } });
    renderApp(`${KEY_PAGE}/edit`);
    expect(
      await screen.findByText(/You keep this key in .*lc-own.* your secret is no longer used/),
    ).toBeVisible();
  });
});

describe('Workload identities', () => {
  it('should create an identity with each return URL once', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LISTS,
      [`POST ${IDENTITY_API.workloadIdentities}`]: {
        status: 201,
        body: { workloadIdentity: createWorkloadIdentity() },
      },
      [IDENTITY_API.workloadIdentity]: { body: { workloadIdentity: createWorkloadIdentity() } },
    });
    renderApp(PAGE);
    const [create] = await screen.findAllByRole('button', { name: 'Create workload identity' });
    await user.click(create as HTMLElement);
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), IDENTITY_NAME);
    const returnUrls = screen.getByRole('textbox', { name: /return URLs/ });
    const submit = screen.getByRole('button', { name: 'Create workload identity' });

    // Act
    fireEvent.change(returnUrls, { target: { value: 'example.com' } });
    await user.click(submit);
    expect(screen.getByText(/Enter a full URL on each line/)).toBeVisible();
    fireEvent.change(returnUrls, { target: { value: 'https://a\n\nhttps://b\nhttps://a' } });
    await user.click(submit);

    // Assert
    expect(await screen.findByText(`Workload identity ${IDENTITY_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', IDENTITY_API.workloadIdentities)).toEqual([
      { name: IDENTITY_NAME, allowedReturnUrls: ['https://a', 'https://b'], tags: {} },
    ]);
  });

  it('should save the return URLs with the list that the dialog was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const workloadIdentity = createWorkloadIdentity();
    const [first, second] = workloadIdentity.allowedReturnUrls;
    const fetchMock = mockApi({
      [IDENTITY_API.workloadIdentity]: { body: { workloadIdentity } },
      [`PATCH ${IDENTITY_API.workloadIdentity}`]: { body: { workloadIdentity } },
    });
    renderApp(IDENTITY_PAGE);
    await screen.findByText(first as string);
    const edit = screen.getByRole('button', { name: 'Edit' });

    // Act: a save without a change sends nothing, then one URL is replaced
    await user.click(edit);
    await user.click(save());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(edit);
    const field = screen.getByRole('textbox', { name: /return URLs/ });
    fireEvent.change(field, { target: { value: `${first}\nhttps://c` } });
    await user.click(save());

    // Assert
    expect(await screen.findByText(`Workload identity ${IDENTITY_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', IDENTITY_API.workloadIdentity)).toEqual([
      { allowedReturnUrls: [first, 'https://c'], loaded: [first, second] },
    ]);
  });

  it('should say that the identity does not exist when it was deleted meanwhile', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [IDENTITY_API.workloadIdentity]: () =>
        isDeleted
          ? { status: 404, body: errorBody('ResourceNotFoundException', 'Not found') }
          : { body: { workloadIdentity: createWorkloadIdentity() } },
      [`PATCH ${IDENTITY_API.workloadIdentity}`]: () => {
        isDeleted = true;
        return { status: 404, body: errorBody('ResourceNotFoundException', 'Not found') };
      },
    });
    renderApp(IDENTITY_PAGE);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(await screen.findByRole('textbox', { name: /return URLs/ }), {
      target: { value: '' },
    });
    await user.click(save());
    expect(await screen.findByText('Workload identity not found')).toBeVisible();
    expect(
      screen.getByText('Nothing was saved. It was deleted since you opened this page.'),
    ).toBeVisible();
  });
});
