import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import {
  applicationsApiUrls,
  createAppClientSummary,
  createCustomDomain,
  createPoolDomain,
  createStyle,
  createTermsDocument,
  TEST_CLIENT_ID,
  TEST_STYLE_ID,
  TEST_TERMS_ID,
} from '../applications-test-data';

const PAGE = `/cognito/user-pools/${TEST_POOL_ID}/branding/managed-login`;
const CSS = '.banner-customizable { background-color: #262420; }';
const uiCustomization = {
  css: CSS,
  hasLogo: false,
  lastModifiedDate: '2026-11-20T10:00:00.000Z',
  requiresDomain: false,
};
const spaClient = createAppClientSummary({ clientId: 'spaclient', clientName: 'lc-cog-apps-spa' });

type Routes = Parameters<typeof mockApi>[0];

function mockPool(routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: {
      body: { userPool: createUserPoolDetail({ domain: 'lc-cog-apps-domain' }) },
    },
    [applicationsApiUrls.domain]: { body: { domain: createPoolDomain() } },
    [applicationsApiUrls.customDomain]: { body: { customDomain: null } },
    [applicationsApiUrls.styles]: { body: { styles: [createStyle()] } },
    [applicationsApiUrls.terms]: { body: { termsDocuments: [createTermsDocument()] } },
    [applicationsApiUrls.appClients]: {
      body: { appClients: [createAppClientSummary(), spaClient] },
    },
    [applicationsApiUrls.uiCustomization]: { body: { uiCustomization } },
    ...routes,
  });
}

describe('ManagedLoginPage', () => {
  it('should list the styles and terms documents with their app clients', async () => {
    // Arrange
    mockPool();

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText(TEST_STYLE_ID)).toBeInTheDocument();
    expect(await screen.findByText(TEST_TERMS_ID)).toBeInTheDocument();
    const termsTable = screen.getByRole('table', { name: 'Terms documents' });
    expect(within(termsTable).getByText('Terms of use')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'lc-cog-apps-web' })[0]).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/applications/app-clients/${TEST_CLIENT_ID}`,
    );
    expect(
      screen.getByText('https://lc-cog-apps-domain.auth.us-east-1.amazoncognito.com'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Update version' })).toBeInTheDocument();
  });

  it('should list a custom domain beside a Cognito domain of the classic hosted UI', async () => {
    // Arrange
    mockPool({
      [applicationsApiUrls.domain]: {
        body: { domain: createPoolDomain({ managedLoginVersion: 1 }) },
      },
      [applicationsApiUrls.customDomain]: { body: { customDomain: createCustomDomain() } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('https://auth.example.com')).toBeInTheDocument();
    expect(screen.queryByText(/amazoncognito\.com/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Update version' })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/branding/domain`,
    );
  });

  it('should show the empty states without styles or terms documents', async () => {
    // Arrange
    mockPool({
      [applicationsApiUrls.styles]: { body: { styles: [] } },
      [applicationsApiUrls.terms]: { body: { termsDocuments: [] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('No styles')).toBeInTheDocument();
    expect(await screen.findByText('No terms documents')).toBeInTheDocument();
  });

  it('should delete the selected style after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockPool({
      [applicationsApiUrls.styles]: () => ({ body: { styles: isDeleted ? [] : [createStyle()] } }),
      [`DELETE ${applicationsApiUrls.style()}`]: async () => {
        isDeleted = true;
        await waitFor(() =>
          expect(screen.queryByRole('radio', { name: `Select ${TEST_STYLE_ID}` })).toBeNull(),
        );
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${TEST_STYLE_ID}` }));
    const [deleteStyle] = screen.getAllByRole('button', { name: 'Delete' });
    if (deleteStyle) await user.click(deleteStyle);
    const dialog = await screen.findByRole('dialog', { name: 'Delete style?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    // The list is read again before the delete has answered, as polling can do
    await user.click(screen.getByRole('button', { name: 'Refresh styles' }));

    // Assert
    expect(await screen.findByText(`Style ${TEST_STYLE_ID} deleted.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', applicationsApiUrls.style())).toHaveLength(1);
  });

  it('should delete the selected terms document after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockPool({
      [applicationsApiUrls.terms]: () => ({
        body: { termsDocuments: isDeleted ? [] : [createTermsDocument()] },
      }),
      [`DELETE ${applicationsApiUrls.termsDocument()}`]: async () => {
        isDeleted = true;
        await waitFor(() =>
          expect(screen.queryByRole('radio', { name: `Select ${TEST_TERMS_ID}` })).toBeNull(),
        );
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${TEST_TERMS_ID}` }));
    const deleteTerms = screen.getAllByRole('button', { name: 'Delete' }).at(-1);
    if (deleteTerms) await user.click(deleteTerms);
    const dialog = await screen.findByRole('dialog', { name: 'Delete terms document?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    // The list is read again before the delete has answered, as polling can do
    await user.click(screen.getByRole('button', { name: 'Refresh terms documents table' }));

    // Assert
    expect(await screen.findByText(`Terms document ${TEST_TERMS_ID} deleted.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', applicationsApiUrls.termsDocument())).toHaveLength(
      1,
    );
  });

  it('should show the classic hosted UI CSS on its tab', async () => {
    // Arrange
    mockPool();

    // Act
    renderApp(`${PAGE}?tab=hosted-ui`);

    // Assert
    expect(await screen.findByText(CSS)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Edit Hosted UI (classic) customization' }),
    ).toBeEnabled();
  });
});

describe('CreateStylePage', () => {
  it('should offer only the app clients without a style', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [`POST ${applicationsApiUrls.styles}`]: {
        status: 201,
        body: { style: createStyle({ clientId: 'spaclient' }) },
      },
    });
    renderApp(`${PAGE}/styles/create`);
    await user.click(await screen.findByRole('button', { name: /Choose an app client/ }));
    expect(screen.queryByRole('option', { name: /lc-cog-apps-web/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /lc-cog-apps-spa/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create style' }));

    // Assert
    expect(await screen.findByText('Style for lc-cog-apps-spa created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.styles)).toEqual([
      { clientId: 'spaclient' },
    ]);
  });

  it('should say when every app client already has a style', async () => {
    // Arrange
    mockPool({
      [applicationsApiUrls.styles]: {
        body: { styles: [createStyle(), createStyle({ clientId: 'spaclient' })] },
      },
    });

    // Act
    renderApp(`${PAGE}/styles/create`);

    // Assert
    expect(await screen.findByText('No app client without a style')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create style' })).toBeDisabled();
  });
});

describe('CreateTermsPage', () => {
  async function fillForm(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: /Choose an app client/ }));
    await user.click(await screen.findByRole('option', { name: /lc-cog-apps-web/ }));
    await user.click(screen.getByRole('radio', { name: /Privacy policy/ }));
    await user.type(screen.getByLabelText('Link URL'), 'https://example.com/privacy');
  }

  it('should create a privacy policy link for the chosen app client', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [`POST ${applicationsApiUrls.terms}`]: {
        status: 201,
        body: { termsDocument: createTermsDocument({ termsName: 'privacy-policy' }) },
      },
    });
    renderApp(`${PAGE}/terms/create`);
    await fillForm(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create terms document' }));

    // Assert
    expect(await screen.findByText('Privacy policy document created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.terms)).toEqual([
      {
        clientId: TEST_CLIENT_ID,
        termsName: 'privacy-policy',
        link: 'https://example.com/privacy',
      },
    ]);
  });

  it('should show under the type that the client already has that document', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = `Terms with name privacy-policy already exists for Client ${TEST_CLIENT_ID}.`;
    mockPool({
      [`POST ${applicationsApiUrls.terms}`]: {
        status: 400,
        body: errorBody('TermsExistsException', message),
      },
    });
    renderApp(`${PAGE}/terms/create`);
    await fillForm(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create terms document' }));

    // Assert
    expect(await screen.findByText(message)).toBeVisible();
  });
});

describe('EditHostedUiPage', () => {
  it('should ask for a domain before the hosted UI can be customized', async () => {
    // Arrange
    mockPool({
      [applicationsApiUrls.uiCustomization]: {
        body: { uiCustomization: { css: '', lastModifiedDate: null, requiresDomain: true } },
      },
    });

    // Act
    renderApp(`${PAGE}?tab=hosted-ui`);

    // Assert
    expect(await screen.findByText(/The classic hosted UI needs a domain/)).toBeVisible();
    const edit = screen.getByRole('button', { name: 'Edit Hosted UI (classic) customization' });
    expect(edit).toBeDisabled();
  });

  it('should save the CSS for all app clients', async () => {
    // Arrange
    const user = userEvent.setup();
    const newCss = '.submitButton-customizable { background-color: #295eff; }';
    const fetchMock = mockPool({
      [`PUT ${applicationsApiUrls.uiCustomization}`]: {
        body: { uiCustomization: { css: newCss, lastModifiedDate: null, requiresDomain: false } },
      },
    });
    renderApp(`${PAGE}/hosted-ui/edit`);
    fireEvent.change(await screen.findByLabelText('CSS'), { target: { value: newCss } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Hosted UI (classic) customization updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', applicationsApiUrls.uiCustomization)).toEqual([
      { css: newCss, loaded: uiCustomization.css },
    ]);
  });

  it('should send nothing when the CSS did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool();
    renderApp(`${PAGE}/hosted-ui/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('tab', { name: /Hosted UI/ });
    expect(getRequestBodies(fetchMock, 'PUT', applicationsApiUrls.uiCustomization)).toEqual([]);
  });

  it('should keep the typed CSS after a change elsewhere and save it on purpose', async () => {
    // Arrange
    const user = userEvent.setup();
    const typedCss = '.submitButton-customizable { background-color: #295eff; }';
    const newCss = '.banner-customizable { background-color: #000000; }';
    const fetchMock = mockPool(
      changedElsewhere({
        read: applicationsApiUrls.uiCustomization,
        save: `PUT ${applicationsApiUrls.uiCustomization}`,
        before: { uiCustomization },
        after: { uiCustomization: { ...uiCustomization, css: newCss } },
        saved: { status: 200, body: { uiCustomization } },
      }),
    );
    renderApp(`${PAGE}/hosted-ui/edit`);
    fireEvent.change(await screen.findByLabelText('CSS'), { target: { value: typedCss } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/changed since you opened/i)).toBeVisible();
    expect(screen.getByLabelText('CSS')).toHaveValue(typedCss);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Hosted UI (classic) customization updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', applicationsApiUrls.uiCustomization)).toEqual([
      { css: typedCss, loaded: uiCustomization.css },
      { css: typedCss, loaded: newCss },
    ]);
  });
});
