import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiResponse,
  renderApp,
} from '../../../test/test-utils';
import { ssmPaths } from '../ssm-paths';
import { createParameter, createSecureParameter, parameterUrl } from '../ssm-test-data';
import type { ParameterDetail } from '../ssm-types';

const NAME = '/app/prod/url';
const SAVED = {
  body: { parameter: { name: NAME, version: 2, tier: 'Standard', replacedVersion: null } },
};
const LOADED_DATE = '2026-01-02T10:00:00.000Z';
const PLAIN_SECRET = 'plain-secret';

function setUp(parameter: ParameterDetail, answer: MockApiResponse = SAVED) {
  return mockApi({
    [`GET ${parameterUrl(NAME)}`]: { body: { parameter } },
    [`PUT ${parameterUrl(NAME)}`]: answer,
    [parameterUrl(NAME, '/value?version=1')]: {
      body: { value: { value: PLAIN_SECRET, version: 1 } },
    },
  });
}

async function valueInput(): Promise<HTMLElement> {
  return screen.findByRole('textbox', { name: 'Value' });
}

describe('EditParameterPage', () => {
  it('should send only the new value with the loaded version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = setUp(createParameter(NAME, { description: 'kept' }));
    renderApp(ssmPaths.editParameter(NAME));

    // Act
    fireEvent.change(await valueInput(), { target: { value: 'new' } });
    expect(screen.getByRole('searchbox', { name: 'Name' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Type' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Parameter ${NAME} was updated. Its version is now 2.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', parameterUrl(NAME))).toEqual([
      { value: 'new', loaded: { version: 1, lastModifiedDate: LOADED_DATE } },
    ]);
  });

  it('should keep the Windows line breaks of a value and the lines of a description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = setUp(
      createParameter(NAME, { value: 'a=1\r\nb=2\r\n', description: 'one\ntwo' }),
    );
    renderApp(ssmPaths.editParameter(NAME));

    // Act
    await user.type(await valueInput(), 'c=3');
    await user.type(screen.getByRole('textbox', { name: /^Description/ }), '!');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(/was updated/);
    expect(getRequestBodies(fetchMock, 'PUT', parameterUrl(NAME))).toMatchObject([
      { value: 'a=1\r\nb=2\r\nc=3', description: 'one\ntwo!' },
    ]);
  });

  it('should name a version that was saved elsewhere at the same moment', async () => {
    // Arrange
    const user = userEvent.setup();
    setUp(createParameter(NAME), {
      body: { parameter: { name: NAME, version: 3, tier: 'Standard', replacedVersion: 2 } },
    });
    renderApp(ssmPaths.editParameter(NAME));
    fireEvent.change(await valueInput(), { target: { value: 'new' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(/It replaces version 2, which was saved elsewhere/),
    ).toBeVisible();
  });

  it('should make no new version without a change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = setUp(createParameter(NAME));
    renderApp(ssmPaths.editParameter(NAME));
    await valueInput();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('tab', { name: 'Overview' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', parameterUrl(NAME))).toEqual([]);
  });

  it('should show the decrypted value of a SecureString and send no value that stays', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = setUp(createSecureParameter(NAME));
    renderApp(ssmPaths.editParameter(NAME));
    expect(await valueInput()).toHaveValue(PLAIN_SECRET);

    // Act
    fireEvent.change(screen.getByRole('combobox', { name: 'KMS Key ID' }), {
      target: { value: 'alias/app' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(/was updated/);
    expect(getRequestBodies(fetchMock, 'PUT', parameterUrl(NAME))).toEqual([
      { keyId: 'alias/app', loaded: { version: 1, lastModifiedDate: LOADED_DATE } },
    ]);
  });

  it('should not go back from the advanced tier', async () => {
    // Arrange
    setUp(createParameter(NAME, { tier: 'Advanced' }));

    // Act
    renderApp(ssmPaths.editParameter(NAME));

    // Assert
    expect(await screen.findByRole('radio', { name: /^Standard/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /^Advanced/ })).toBeChecked();
    expect(screen.getByText('Notification policies')).toBeInTheDocument();
  });

  it('should keep the data type of an image', async () => {
    // Arrange
    setUp(createParameter(NAME, { dataType: 'aws:ec2:image', value: 'ami-1' }));

    // Act
    renderApp(ssmPaths.editParameter(NAME));

    // Assert
    await valueInput();
    expect(screen.getByRole('button', { name: /Data type/ })).toBeDisabled();
  });

  it('should say so when the parameter got a newer version, and save over it then', async () => {
    // Arrange
    const user = userEvent.setup();
    let stored = createParameter(NAME, { value: 'v1', description: 'first' });
    const refusal = {
      status: 409,
      body: errorBody('ChangedSinceOpened', 'The parameter changed since you opened this page.'),
    };
    let isRefused = true;
    const fetchMock = mockApi({
      [`GET ${parameterUrl(NAME)}`]: () => ({ body: { parameter: stored } }),
      [`PUT ${parameterUrl(NAME)}`]: () => (isRefused ? refusal : SAVED),
    });
    renderApp(ssmPaths.editParameter(NAME));
    fireEvent.change(await valueInput(), { target: { value: 'mine' } });
    stored = { ...stored, value: 'theirs', description: 'second', version: 2 };

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('The parameter changed since you opened this page'),
    ).toBeInTheDocument();
    expect(await valueInput()).toHaveValue('mine');
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('second');
    expect(screen.getByText('Value: theirs')).toBeInTheDocument();
    isRefused = false;
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText(/was updated/);
    expect(getRequestBodies(fetchMock, 'PUT', parameterUrl(NAME))[1]).toEqual({
      value: 'mine',
      loaded: { version: 2, lastModifiedDate: LOADED_DATE },
    });
  });

  it('should ask for a new value when the stored one cannot be decrypted', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${parameterUrl(NAME)}`]: { body: { parameter: createSecureParameter(NAME) } },
      [parameterUrl(NAME, '/value?version=1')]: {
        status: 400,
        body: errorBody('InvalidKeyId', 'The key is disabled.'),
      },
    });
    renderApp(ssmPaths.editParameter(NAME));

    // Act
    expect(
      await screen.findByText("The value of this parameter can't be decrypted"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Enter a value.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', parameterUrl(NAME))).toEqual([]);
  });

  it('should show a not found state', async () => {
    // Arrange
    mockApi({
      [parameterUrl(NAME)]: { status: 404, body: errorBody('ParameterNotFound', 'Not there') },
    });

    // Act
    renderApp(ssmPaths.editParameter(NAME));

    // Assert
    expect(await screen.findByText('Parameter not found')).toBeInTheDocument();
  });

  it('should not open for a public parameter', async () => {
    // Arrange
    const fetchMock = mockApi({});

    // Act
    renderApp(ssmPaths.editParameter('/aws/service/ecs/ami'));

    // Assert
    expect(await screen.findByText(/This is a public parameter/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Edit parameter' })).toBeInTheDocument();
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/ssm/'))).toBe(false),
    );
  });
});
