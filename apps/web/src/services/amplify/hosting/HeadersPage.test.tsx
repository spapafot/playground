import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { APP_ID, appPath, appRoutes, makeApp } from './hosting-test-fixtures';

const HEADERS_PATH = appPath('/custom-headers');
const CACHE_PATH = appPath('/cache');
const HEADERS_YAML =
  "customHeaders:\n  - pattern: '**'\n    headers:\n      - key: X-Test\n        value: one\n";

describe('HeadersPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should show customHttp.yml read-only and the cache key setting', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [HEADERS_PATH]: { body: { customHeaders: HEADERS_YAML, isReadable: true } },
    });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/headers`);

    // Assert
    const editor = await screen.findByRole('textbox', { name: 'customHttp.yml' });
    expect(editor).toHaveValue(HEADERS_YAML);
    expect(editor).toHaveAttribute('readonly');
    const cache = screen.getByRole('region', { name: 'Cache key settings' });
    expect(within(cache).getByText('Not enabled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download YML' })).toBeEnabled();
  });

  it('should save the edited headers from the dialog and show the toast', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [HEADERS_PATH]: { body: { customHeaders: '', isReadable: true } },
      [`PUT ${HEADERS_PATH}`]: { body: { customHeaders: HEADERS_YAML, isReadable: true } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/headers`);
    await user.click(await screen.findByRole('button', { name: 'Edit custom headers' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit custom headers' });

    // Act
    fireEvent.change(await within(dialog).findByRole('textbox', { name: 'Edit customHttp.yml' }), {
      target: { value: HEADERS_YAML },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated custom headers.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', HEADERS_PATH)).toEqual([
      { customHeaders: HEADERS_YAML, loaded: { customHeaders: '' } },
    ]);
  });

  it('should keep the typed headers and show the stored ones after a change elsewhere', async () => {
    // Arrange
    const elsewhere = HEADERS_YAML.replace('one', 'elsewhere');
    const fetchMock = mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${HEADERS_PATH}`,
        save: `PUT ${HEADERS_PATH}`,
        before: { customHeaders: '', isReadable: true },
        after: { customHeaders: elsewhere, isReadable: true },
        saved: { body: { customHeaders: HEADERS_YAML, isReadable: true } },
      }),
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/headers`);
    await user.click(await screen.findByRole('button', { name: 'Edit custom headers' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit custom headers' });
    const editor = await within(dialog).findByRole('textbox', { name: 'Edit customHttp.yml' });
    fireEvent.change(editor, { target: { value: HEADERS_YAML } });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    const stored = await within(dialog).findByText(/value: elsewhere/);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(stored.textContent).toBe(elsewhere);
    expect(await screen.findByText('Successfully updated custom headers.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', HEADERS_PATH)).toEqual([
      { customHeaders: HEADERS_YAML, loaded: { customHeaders: '' } },
      { customHeaders: HEADERS_YAML, loaded: { customHeaders: elsewhere } },
    ]);
  });

  it('should keep the dialog open with the API error when the YAML is refused', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [HEADERS_PATH]: { body: { customHeaders: '', isReadable: true } },
      [`PUT ${HEADERS_PATH}`]: {
        status: 400,
        body: errorBody('VALIDATION', 'The custom headers are not valid YAML.'),
      },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/headers`);
    await user.click(await screen.findByRole('button', { name: 'Edit custom headers' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit custom headers' });

    // Act
    fireEvent.change(await within(dialog).findByRole('textbox', { name: 'Edit customHttp.yml' }), {
      target: { value: 'customHeaders: [' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await within(dialog).findByText('The custom headers are not valid YAML.'),
    ).toBeInTheDocument();
  });

  it('should say that stored text which is no list of rules has no effect', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [HEADERS_PATH]: { body: { customHeaders: 'customHeaders: [', isReadable: false } },
    });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/headers`);

    // Assert
    expect(await screen.findByText('The site sends none of these headers')).toBeInTheDocument();
  });

  it('should turn cookies on in the cache key in place', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [HEADERS_PATH]: { body: { customHeaders: '', isReadable: true } },
      [`PUT ${CACHE_PATH}`]: { body: { app: makeApp({ cacheConfigType: 'AMPLIFY_MANAGED' }) } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/headers`);
    const cache = await screen.findByRole('region', { name: 'Cache key settings' });

    // Act
    await user.click(within(cache).getByRole('button', { name: 'Edit cache config' }));
    await user.click(within(cache).getByRole('switch'));
    await user.click(within(cache).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated cache key settings.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', CACHE_PATH)).toEqual([
      { cacheConfigType: 'AMPLIFY_MANAGED' },
    ]);
  });

  it('should show the error state when the headers fail to load', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [HEADERS_PATH]: { status: 500, body: {} } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/headers`);

    // Assert
    expect(await screen.findByText('Failed to load custom headers')).toBeInTheDocument();
  });
});
