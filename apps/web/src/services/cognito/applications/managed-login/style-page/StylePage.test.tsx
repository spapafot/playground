import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../../cognito-test-data';
import {
  applicationsApiUrls,
  createAppClientDetail,
  createStyle,
  createStyleAsset,
  createStyleDetail,
  TEST_CLIENT_ID,
  TEST_STYLE_ID,
} from '../../applications-test-data';
import type { StyleDetail } from '../../applications-types';

const MANAGED_LOGIN_PAGE = `/cognito/user-pools/${TEST_POOL_ID}/branding/managed-login`;
const STYLE_PAGE = `${MANAGED_LOGIN_PAGE}/styles/${TEST_STYLE_ID}`;
const STYLE_URL = applicationsApiUrls.style();
const OTHER_CLIENT = { clientId: 'spaclient', clientName: 'spa' };

type Routes = Parameters<typeof mockApi>[0];

function mockStyle(style: Partial<StyleDetail> = {}, routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [applicationsApiUrls.domain]: { body: { domain: null } },
    [applicationsApiUrls.customDomain]: { body: { customDomain: null } },
    [applicationsApiUrls.terms]: { body: { termsDocuments: [] } },
    [applicationsApiUrls.appClients]: {
      body: { appClients: [{ clientId: TEST_CLIENT_ID, clientName: 'web' }, OTHER_CLIENT] },
    },
    [applicationsApiUrls.appClient()]: { body: { appClient: createAppClientDetail() } },
    [applicationsApiUrls.styles]: {
      body: {
        styles: [
          createStyle(),
          createStyle({
            managedLoginBrandingId: 'other-style',
            name: 'Green',
            appClients: [{ ...OTHER_CLIENT, assignedDate: null }],
          }),
        ],
      },
    },
    [STYLE_URL]: { body: { style: createStyleDetail(style) } },
    ...routes,
  });
}

async function openPage(tab?: string): Promise<UserEvent> {
  const user = userEvent.setup();
  renderApp(tab ? `${STYLE_PAGE}?tab=${tab}` : STYLE_PAGE);
  await screen.findByRole('heading', { level: 2, name: /^General information/ });
  return user;
}

describe('StylePage', () => {
  it('should open from the list of styles and show its information and preview', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStyle({ name: 'Blue' });
    renderApp(MANAGED_LOGIN_PAGE);

    // Act
    await user.click(await screen.findByRole('link', { name: TEST_STYLE_ID }));

    // Assert
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: new RegExp(`^Style: ${TEST_STYLE_ID}`),
      }),
    ).toBeVisible();
    expect(await screen.findByText('Blue')).toBeVisible();
    expect(screen.getByText('Cognito default settings')).toBeVisible();
    expect(screen.getByRole('img', { name: 'Preview of the sign-in page' })).toHaveStyle({
      backgroundColor: '#ffffff',
    });
    await user.click(screen.getByRole('checkbox', { name: 'Dark' }));
    expect(screen.getByRole('img', { name: 'Preview of the sign-in page' })).toHaveStyle({
      backgroundColor: '#0f1b2a',
    });
  });

  it('should show the saved settings of the foundation and the components', async () => {
    // Arrange
    mockStyle({
      useCognitoProvidedValues: false,
      assets: [createStyleAsset({ category: 'FAVICON_SVG', image: 'A'.repeat(2000) })],
    });

    // Act
    const user = await openPage('foundation');

    // Assert
    expect(screen.getByText('Customized')).toBeVisible();
    expect(screen.getByText('Light mode only')).toBeVisible();
    expect(screen.getByText('Graphical')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Components' }));
    expect(await screen.findByText('Primary button color - Default state')).toBeVisible();
    expect(screen.getAllByText('0972D3').length).toBeGreaterThan(0);
    expect(screen.getByText('ICO, SVG')).toBeVisible();
    expect(screen.getByText('Show icons')).toBeVisible();
    expect(screen.getByText('1.5 KB • svg')).toBeVisible();
    expect(screen.queryByRole('heading', { name: /Global header/ })).not.toBeInTheDocument();
  });

  it('should rename the style', async () => {
    // Arrange
    const fetchMock = mockStyle({}, { [`PUT ${STYLE_URL}/name`]: { status: 204 } });
    const user = await openPage();
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename style' });
    const nameInput = within(dialog).getByRole('textbox', { name: 'Style name' });
    const saveButton = within(dialog).getByRole('button', { name: 'Save changes' });
    await user.type(nameInput, 'Blue/green');
    await user.click(saveButton);
    expect(
      await within(dialog).findByText('Use letters, numbers, spaces and + = , . @ - _'),
    ).toBeVisible();

    // Act
    await user.clear(nameInput);
    await user.type(nameInput, ' Blue ');
    await user.click(saveButton);

    // Assert
    expect(await screen.findByText('Style renamed to Blue.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${STYLE_URL}/name`)).toEqual([{ name: 'Blue' }]);
  });

  it('should delete the style and go back to the list', async () => {
    // Arrange
    const fetchMock = mockStyle({}, { [`DELETE ${STYLE_URL}`]: { status: 204 } });
    const user = await openPage();
    await user.click(screen.getByRole('button', { name: 'Delete style' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete style?' });
    expect(dialog).toHaveTextContent('lc-cog-apps-web lose their custom branding');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Style ${TEST_STYLE_ID} deleted.`)).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: /^Managed login/ })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', STYLE_URL)).toHaveLength(1);
  });

  it('should say that a style does not exist', async () => {
    mockStyle(
      {},
      { [STYLE_URL]: { status: 404, body: errorBody('ResourceNotFoundException', 'No style.') } },
    );

    renderApp(STYLE_PAGE);

    expect(await screen.findByText('Style not found')).toBeVisible();
  });
});

describe('Assigned app clients', () => {
  it('should assign an app client and say which style it leaves', async () => {
    // Arrange
    const url = `${STYLE_URL}/app-clients`;
    const fetchMock = mockStyle({}, { [`POST ${url}`]: { status: 204 } });
    const user = await openPage('app-clients');
    await user.click(screen.getByRole('button', { name: 'Assign more app clients' }));
    const dialog = await screen.findByRole('dialog', { name: 'Assign app clients' });
    await user.click(await within(dialog).findByRole('button', { name: /App clients/ }));
    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent('Has the style Green');

    // Act
    if (options[0]) await user.click(options[0]);
    await user.click(within(dialog).getByRole('button', { name: 'Assign' }));

    // Assert
    expect(await screen.findByText('Style assigned to spa.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', url)).toEqual([{ clientIds: ['spaclient'] }]);
  });

  it('should remove the selected app clients after a confirmation', async () => {
    // Arrange
    let appClients = [...createStyle().appClients, { ...OTHER_CLIENT, assignedDate: null }];
    const url = `${STYLE_URL}/app-clients/remove`;
    const fetchMock = mockStyle(
      {},
      {
        [STYLE_URL]: () => ({ body: { style: createStyleDetail({ appClients }) } }),
        [`POST ${url}`]: () => {
          appClients = createStyle().appClients;
          return { status: 204 };
        },
      },
    );
    const user = await openPage('app-clients');
    const table = screen.getByRole('table', { name: 'Assigned app clients' });
    await user.click(within(table).getByRole('checkbox', { name: 'Select spa' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    // Act
    const dialog = await screen.findByRole('dialog', { name: 'Remove app clients?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(await screen.findByText('Style removed from spa.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', url)).toEqual([{ clientIds: ['spaclient'] }]);
    await waitFor(() => expect(within(table).queryByText('spaclient')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
  });
});
