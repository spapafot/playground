import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { API } from '../identity-memory/identity-memory-test-data';
import {
  CLIENT_NAME,
  createPortal,
  FORM_ROUTES,
  GATEWAY_ID,
  GATEWAY_NAME,
  OPEN_GATEWAY_NAME,
  PORTAL_ID,
  PORTAL_NAME,
  PORTAL_URL,
  PORTALS_API,
  PROVIDER_ARN,
  ROLE_ARN,
} from './consent-portals-test-data';
import type { ConsentPortal } from './consent-portals-types';

const PAGE = '/bedrock-agentcore/outbound-auth';
const DETAILS_PAGE = `${PAGE}/consent-portals/${PORTAL_ID}`;
const PATCH_PORTAL = `PATCH ${PORTALS_API.portal}`;
const LIMITATION = /no user can sign in or give consent there/;

const button = (name: string) => screen.getByRole('button', { name });
const scopes = () => screen.getByRole('textbox', { name: 'Scopes' });

async function choose(user: UserEvent, label: RegExp, option: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${option}`) }));
}

async function confirmDeletion(user: UserEvent): Promise<void> {
  const dialog = within(await screen.findByRole('dialog', { name: 'Delete consent portal' }));
  await user.type(dialog.getByRole('textbox'), 'delete');
  await user.click(dialog.getByRole('button', { name: 'Delete' }));
}

function mockPortal(consentPortal: ConsentPortal) {
  return mockApi({
    ...FORM_ROUTES,
    [PORTALS_API.portal]: { body: { consentPortal } },
    [PATCH_PORTAL]: { body: { consentPortal } },
  });
}

describe('Consent portals of Outbound Auth', () => {
  it('should list the portals, say what the emulator leaves out, and delete one', async () => {
    // Arrange
    const user = userEvent.setup();
    let consentPortals = [createPortal()];
    const fetchMock = mockApi({
      [PORTALS_API.portals]: () => ({ body: { consentPortals } }),
      [`DELETE ${PORTALS_API.portal}`]: () => {
        consentPortals = [];
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    const row = within(await screen.findByRole('row', { name: new RegExp(PORTAL_NAME) }));
    expect(row.getByText('Active')).toBeVisible();
    expect(row.getByRole('link', { name: PORTAL_NAME })).toHaveAttribute('href', DETAILS_PAGE);
    expect(row.getByRole('link', { name: GATEWAY_ID })).toHaveAttribute(
      'href',
      `/bedrock-agentcore/gateways/${GATEWAY_ID}`,
    );
    expect(row.getByRole('link', { name: new RegExp(PORTAL_URL) })).toHaveAttribute(
      'href',
      PORTAL_URL,
    );
    expect(screen.getByText(LIMITATION)).toBeVisible();
    expect(button('Delete consent portal')).toBeDisabled();
    expect(button('Edit consent portal')).toBeDisabled();

    // Act
    await user.click(screen.getByRole('radio', { name: `Select ${PORTAL_NAME}` }));
    await user.click(button('Delete consent portal'));
    await confirmDeletion(user);

    // Assert
    expect(await screen.findByText(`Consent portal ${PORTAL_NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByText('No consent portals.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', PORTALS_API.portal)).toHaveLength(1);
  });
});

describe('Create consent portal', () => {
  it('should ask for the missing values and create a portal for a gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const consentPortal = createPortal();
    const fetchMock = mockApi({
      ...FORM_ROUTES,
      [`POST ${PORTALS_API.portals}`]: { status: 201, body: { consentPortal } },
      [PORTALS_API.portal]: { body: { consentPortal } },
      'POST /api/bedrock-agentcore/service-roles': {
        status: 201,
        body: { role: { arn: ROLE_ARN } },
      },
    });
    renderApp(`${PAGE}/consent-portals/create`);
    await screen.findByRole('heading', { level: 1, name: 'Create consent portal' });
    expect(scopes()).toHaveValue('openid');
    fireEvent.change(scopes(), { target: { value: '' } });
    await user.click(button('Create portal'));
    expect(screen.getByText('Choose a gateway.')).toBeVisible();
    expect(screen.getByText('Enter a name.')).toBeVisible();
    expect(screen.getByText('Choose an OAuth client or enter its ARN.')).toBeVisible();
    expect(screen.getByText('Enter at least one scope.')).toBeVisible();

    // Act
    await choose(user, /^Gateway/, GATEWAY_NAME);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), PORTAL_NAME);
    await choose(user, /^IdP credential provider/, CLIENT_NAME);
    fireEvent.change(scopes(), { target: { value: 'openid\nemail\n' } });
    await user.click(button('Create portal'));

    // Assert
    expect(await screen.findByText(`Consent portal ${PORTAL_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PORTALS_API.portals)).toEqual([
      {
        name: PORTAL_NAME,
        gatewayId: GATEWAY_ID,
        identityProvider: {
          credentialProviderArn: PROVIDER_ARN,
          scopes: ['openid', 'email'],
          audience: null,
        },
        roleArn: ROLE_ARN,
      },
    ]);
  });

  it('should refuse an ARN with a space inside, but not one with spaces around it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(FORM_ROUTES);
    renderApp(`${PAGE}/consent-portals/create`);
    await screen.findByRole('heading', { level: 1, name: 'Create consent portal' });
    await choose(user, /^IdP credential provider/, 'Enter ARN');
    const arn = screen.getByRole('textbox', { name: /ARN$/ });
    const message = 'Choose an OAuth client or enter its ARN.';

    // Act and assert
    fireEvent.change(arn, { target: { value: `${PROVIDER_ARN} two` } });
    await user.click(button('Create portal'));
    expect(screen.getByText(message)).toBeVisible();
    fireEvent.change(arn, { target: { value: ` ${PROVIDER_ARN} ` } });
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(arn).toHaveValue(PROVIDER_ARN);
  });

  it('should not offer a gateway without JSON Web Tokens as inbound auth', async () => {
    const user = userEvent.setup();
    mockApi(FORM_ROUTES);
    renderApp(`${PAGE}/consent-portals/create`);
    await user.click(await screen.findByRole('button', { name: /^Gateway/ }));
    expect(
      await screen.findByRole('option', { name: new RegExp(`^${OPEN_GATEWAY_NAME}`) }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('option', { name: new RegExp(`^${GATEWAY_NAME}`) }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe('Edit consent portal', () => {
  async function openForm(): Promise<void> {
    renderApp(`${DETAILS_PAGE}/edit`);
    await screen.findByRole('heading', { level: 1, name: `Edit ${PORTAL_NAME}` });
  }

  it('should send only what the user changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPortal(createPortal());
    await openForm();
    expect(screen.getByRole('textbox', { name: 'Gateway' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeDisabled();
    await user.clear(screen.getByRole('textbox', { name: /^Description/ }));
    await user.click(button('Save'));
    expect(await screen.findByText(`Consent portal ${PORTAL_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', PORTALS_API.portal)).toEqual([
      { description: '', loaded: { description: 'Sign in' } },
    ]);
  });

  it('should put the changes on top of what was saved elsewhere, and name what it replaces', async () => {
    // Arrange
    const user = userEvent.setup();
    const { identityProvider } = createPortal();
    const newer = { ...identityProvider, scopes: ['openid', 'profile'], audience: null };
    const fetchMock = mockApi({
      ...FORM_ROUTES,
      ...changedElsewhere({
        read: PORTALS_API.portal,
        save: PATCH_PORTAL,
        before: { consentPortal: createPortal() },
        after: { consentPortal: createPortal({ identityProvider: newer }) },
        saved: { status: 200, body: { consentPortal: createPortal() } },
      }),
    });
    await openForm();
    fireEvent.change(scopes(), { target: { value: 'openid\nemail' } });

    // Act
    await user.click(button('Save'));
    expect(
      await screen.findByText('The consent portal changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByText(/Scopes: openid, profile/)).toBeVisible();
    expect(scopes()).toHaveValue('openid\nemail');
    await user.click(button('Save'));

    // Assert
    expect(await screen.findByText(`Consent portal ${PORTAL_NAME} updated.`)).toBeVisible();
    const bodies = getRequestBodies(fetchMock, 'PATCH', PORTALS_API.portal);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toMatchObject({
      identityProvider: { credentialProviderArn: PROVIDER_ARN, scopes: ['openid', 'email'] },
      loaded: { identityProvider: newer },
    });
  });

  it('should save the description of a portal that has a stored scope the form refuses', async () => {
    const user = userEvent.setup();
    const { identityProvider } = createPortal();
    const fetchMock = mockPortal(
      createPortal({ identityProvider: { ...identityProvider, scopes: ['a'.repeat(300)] } }),
    );
    await openForm();
    fireEvent.change(screen.getByRole('textbox', { name: /^Description/ }), {
      target: { value: 'Consent' },
    });
    await user.click(button('Save'));
    expect(await screen.findByText(`Consent portal ${PORTAL_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', PORTALS_API.portal)).toEqual([
      { description: 'Consent', loaded: { description: 'Sign in' } },
    ]);
  });
});

describe('Consent portal details', () => {
  it('should show the settings with links to the gateway and the OAuth client', async () => {
    mockPortal(createPortal());
    renderApp(DETAILS_PAGE);
    expect(await screen.findByRole('heading', { level: 1, name: PORTAL_NAME })).toBeVisible();
    expect(await screen.findByRole('link', { name: CLIENT_NAME })).toHaveAttribute(
      'href',
      `${PAGE}/oauth-clients/${CLIENT_NAME}`,
    );
    expect(screen.getByRole('link', { name: new RegExp(PORTAL_URL) })).toBeVisible();
    expect(screen.getByText('openid')).toBeVisible();
    expect(screen.getByText('shop')).toBeVisible();
    expect(screen.getByText(ROLE_ARN)).toBeVisible();
    expect(screen.getByText(LIMITATION)).toBeVisible();
  });

  it('should name a deleted gateway and OAuth client without a link', async () => {
    mockApi({
      ...FORM_ROUTES,
      '/api/bedrock-agentcore/gateways': { body: { gateways: [] } },
      [API.oauthClients]: { body: { credentialProviders: [] } },
      [PORTALS_API.portal]: { body: { consentPortal: createPortal() } },
    });
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText(`${GATEWAY_ID} (deleted)`)).toBeVisible();
    expect(await screen.findByText(`${CLIENT_NAME} (deleted)`)).toBeVisible();
  });

  it('should offer no change while the service works on the last one', async () => {
    mockPortal(createPortal({ status: 'CREATING' }));
    renderApp(DETAILS_PAGE);
    await screen.findByText('Creating');
    for (const name of [/^Edit/, /^Delete/]) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('should delete the portal and go back to Outbound Auth', async () => {
    const user = userEvent.setup();
    mockApi({
      ...FORM_ROUTES,
      [PORTALS_API.portals]: { body: { consentPortals: [] } },
      [PORTALS_API.portal]: { body: { consentPortal: createPortal() } },
      [`DELETE ${PORTALS_API.portal}`]: { status: 204 },
    });
    renderApp(DETAILS_PAGE);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await confirmDeletion(user);
    expect(await screen.findByText(`Consent portal ${PORTAL_NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: 'Outbound Auth' })).toBeVisible();
  });

  it('should say that a portal does not exist', async () => {
    mockApi({
      [PORTALS_API.portal]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Not found'),
      },
    });
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText('Consent portal not found')).toBeVisible();
  });
});
