import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import { applicationsApiUrls, createPoolDomain } from '../applications-test-data';

const DOMAIN_PAGE = `/cognito/user-pools/${TEST_POOL_ID}/branding/domain`;
const DOMAIN_URL = 'https://lc-cog-apps-domain.auth.us-east-1.amazoncognito.com';
const pool = createUserPoolDetail({ domain: 'lc-cog-apps-domain' });

type Routes = Parameters<typeof mockApi>[0];

/** The value next to a key-value label. */
function valueOf(label: string): HTMLElement | null {
  const term = screen.getByText(label).closest('dt');
  return term?.nextElementSibling instanceof HTMLElement ? term.nextElementSibling : null;
}

function mockPool(routes: Routes = {}, userPool = pool) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool } },
    [applicationsApiUrls.domain]: { body: { domain: createPoolDomain() } },
    ...routes,
  });
}

describe('DomainPage', () => {
  it('should show the domain URL, its branding version and the issuer', async () => {
    // Arrange
    mockPool();

    // Act
    renderApp(DOMAIN_PAGE);

    // Assert
    expect(await screen.findByText(DOMAIN_URL)).toBeInTheDocument();
    expect(valueOf('Branding version')).toHaveTextContent('Managed login');
    expect(valueOf('Issuer type')).toHaveTextContent('Original');
    expect(screen.getByRole('link', { name: pool.tokenSigningKeyUrl })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Cognito domain' })).toBeEnabled();
  });

  it('should offer to create a domain when the pool has none', async () => {
    // Arrange
    mockPool({ [applicationsApiUrls.domain]: { body: { domain: null } } });

    // Act
    renderApp(DOMAIN_PAGE);

    // Assert
    expect(await screen.findByText('Branding version')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Cognito domain' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Delete Cognito domain' })).not.toBeInTheDocument();
  });

  it('should delete the domain once its prefix is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockPool({
      // The domain is gone from the page while the pool is still being read again
      [cognitoApiUrls.userPool()]: lateRoute({ body: { userPool: pool } }),
      [applicationsApiUrls.domain]: () => ({
        body: { domain: isDeleted ? null : createPoolDomain() },
      }),
      [`DELETE ${applicationsApiUrls.domain}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(DOMAIN_PAGE);
    await user.click(await screen.findByRole('button', { name: 'Delete Cognito domain' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Cognito domain?' });

    // Act
    await user.type(
      within(dialog).getByPlaceholderText('lc-cog-apps-domain'),
      'lc-cog-apps-domain',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Domain lc-cog-apps-domain deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', applicationsApiUrls.domain)).toHaveLength(1);
  });
});

/** Create Cognito domain is only for a pool without a domain. */
const poolWithoutDomain = createUserPoolDetail({ domain: null });

describe('CreateDomainPage', () => {
  it('should not offer the form when the pool already has a domain', async () => {
    // Arrange
    mockPool();

    // Act
    renderApp(`${DOMAIN_PAGE}/cognito/create`);

    // Assert
    expect(await screen.findByText('This user pool already has a Cognito domain')).toBeVisible();
    expect(screen.queryByLabelText('Cognito domain')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to Domain' })).toBeVisible();
  });

  it('should create the prefix domain with the chosen branding version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool(
      {
        [`POST ${applicationsApiUrls.domain}`]: {
          status: 201,
          body: { domain: createPoolDomain({ managedLoginVersion: 1 }) },
        },
      },
      poolWithoutDomain,
    );
    renderApp(`${DOMAIN_PAGE}/cognito/create`);
    await user.type(await screen.findByLabelText('Cognito domain'), 'lc-cog-apps-domain');
    await user.click(screen.getByRole('radio', { name: /Hosted UI \(classic\)/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Cognito domain' }));

    // Assert
    expect(await screen.findByText(`Domain ${DOMAIN_URL} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.domain)).toEqual([
      { prefix: 'lc-cog-apps-domain', managedLoginVersion: 1 },
    ]);
  });

  it.each([
    ['My-App', 'Use lowercase letters, numbers and hyphens, without a hyphen at the start or end.'],
    ['my-cognito-app', 'The prefix cannot contain the reserved word cognito.'],
  ])('should not send the prefix %s', async (prefix, message) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({}, poolWithoutDomain);
    renderApp(`${DOMAIN_PAGE}/cognito/create`);
    await user.type(await screen.findByLabelText('Cognito domain'), prefix);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Cognito domain' }));

    // Assert
    expect(screen.getByText(message)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.domain)).toHaveLength(0);
  });

  it('should show the emulator refusing a taken prefix under the field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPool(
      {
        [`POST ${applicationsApiUrls.domain}`]: {
          status: 400,
          body: errorBody('InvalidParameterException', 'Domain already exists.'),
        },
      },
      poolWithoutDomain,
    );
    renderApp(`${DOMAIN_PAGE}/cognito/create`);
    await user.type(await screen.findByLabelText('Cognito domain'), 'taken-prefix');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Cognito domain' }));

    // Assert
    expect(await screen.findByText('Domain already exists.')).toBeVisible();
  });
});

describe('EditDomainPage', () => {
  it('should switch the branding version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [`PATCH ${applicationsApiUrls.domain}`]: {
        body: { domain: createPoolDomain({ managedLoginVersion: 1 }) },
      },
    });
    renderApp(`${DOMAIN_PAGE}/cognito/edit/branding`);
    await user.click(await screen.findByRole('radio', { name: /Hosted UI \(classic\)/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Domain lc-cog-apps-domain updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.domain)).toEqual([
      { managedLoginVersion: 1 },
    ]);
  });

  it('should send nothing when the branding version did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool();
    renderApp(`${DOMAIN_PAGE}/cognito/edit/branding`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { name: 'Domain', level: 1 });
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.domain)).toEqual([]);
  });

  it('should show a refused save above the buttons', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPool({
      [`PATCH ${applicationsApiUrls.domain}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'The domain is being updated.'),
      },
    });
    renderApp(`${DOMAIN_PAGE}/cognito/edit/branding`);
    await user.click(await screen.findByRole('radio', { name: /Hosted UI \(classic\)/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('The domain is being updated.');
  });

  it('should say that there is nothing to edit without a domain', async () => {
    // Arrange
    mockPool({ [applicationsApiUrls.domain]: { body: { domain: null } } });

    // Act
    renderApp(`${DOMAIN_PAGE}/cognito/edit/branding`);

    // Assert
    expect(await screen.findByText('No Cognito domain')).toBeInTheDocument();
  });
});

describe('EditIssuerPage', () => {
  it('should save the updated issuer type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({ [`PUT ${applicationsApiUrls.issuer}`]: { status: 204 } });
    renderApp(`${DOMAIN_PAGE}/issuer/edit`);
    await user.click(await screen.findByRole('radio', { name: /Updated/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Issuer updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', applicationsApiUrls.issuer)).toEqual([
      { issuerType: 'UPDATED' },
    ]);
  });
});
