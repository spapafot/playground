import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { APP_ID, appPath, appRoutes, makeApp } from './hosting-test-fixtures';

const RULES_PATH = appPath('/custom-rules');
const EDITOR_NAME = 'Rewrites and redirects JSON';

const RULES = [
  { source: '/old', target: '/new', status: '301', condition: null },
  { source: '/<*>', target: '/index.html', status: '404-200', condition: '<US>' },
];

describe('RedirectsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should list the rules with their type labels and country codes', async () => {
    // Arrange
    mockApi(appRoutes({ customRules: RULES }));

    // Act
    renderApp(`/amplify/apps/${APP_ID}/redirects`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Rewrites and redirects' });
    const permanent = within(table).getByRole('row', { name: /\/old/ });
    expect(within(permanent).getByText('301 (Redirect - Permanent)')).toBeInTheDocument();
    const rewrite = within(table).getByRole('row', { name: /index\.html/ });
    expect(within(rewrite).getByText('404 (Rewrite)')).toBeInTheDocument();
    expect(within(rewrite).getByText('<US>')).toBeInTheDocument();
  });

  it('should show the empty text when the app has no rules', async () => {
    // Arrange
    mockApi(appRoutes());

    // Act
    renderApp(`/amplify/apps/${APP_ID}/redirects`);

    // Assert
    expect(await screen.findByText('No rewrites or redirects')).toBeInTheDocument();
  });
});

describe('EditRedirectsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should open with the rules as JSON', async () => {
    // Arrange
    mockApi(appRoutes({ customRules: [RULES[0] as (typeof RULES)[number]] }));

    // Act
    renderApp(`/amplify/apps/${APP_ID}/redirects/edit`);

    // Assert
    const editor = await screen.findByRole('textbox', { name: EDITOR_NAME });
    expect(JSON.parse((editor as HTMLTextAreaElement).value)).toEqual([
      { source: '/old', status: '301', target: '/new' },
    ]);
  });

  it('should refuse a rule with an unknown status without calling the API', async () => {
    // Arrange
    const fetchMock = mockApi(appRoutes());
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/redirects/edit`);

    // Act
    fireEvent.change(await screen.findByRole('textbox', { name: EDITOR_NAME }), {
      target: { value: '[{ "source": "/a", "target": "/b", "status": "307" }]' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      screen.getByText('The status of rule 1 must be 200, 301, 302, 404 or 404-200.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RULES_PATH)).toEqual([]);
  });

  it('should refuse JSON that does not parse', async () => {
    // Arrange
    mockApi(appRoutes());
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/redirects/edit`);

    // Act
    fireEvent.change(await screen.findByRole('textbox', { name: EDITOR_NAME }), {
      target: { value: '[{' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText(/^The JSON is not valid/)).toBeInTheDocument();
  });

  it('should save the rules and show the toast', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [`PUT ${RULES_PATH}`]: { body: { app: makeApp({ customRules: RULES }) } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/redirects/edit`);

    // Act
    fireEvent.change(await screen.findByRole('textbox', { name: EDITOR_NAME }), {
      target: {
        value: JSON.stringify([
          { source: '/old', target: '/new', status: '301' },
          { source: '/<*>', target: '/index.html', status: '404-200', condition: '<US>' },
        ]),
      },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated rewrites and redirects.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RULES_PATH)).toEqual([
      {
        customRules: [
          { source: '/old', target: '/new', status: '301' },
          { source: '/<*>', target: '/index.html', status: '404-200', condition: '<US>' },
        ],
      },
    ]);
  });

  it('should open the examples side panel', async () => {
    // Arrange
    mockApi(appRoutes());
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/redirects/edit`);

    // Act
    await user.click(await screen.findByText('See examples'));

    // Assert
    expect(await screen.findByRole('region', { name: 'Single page app' })).toBeInTheDocument();
  });
});
