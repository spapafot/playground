import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
import { createParameter, DEFAULT_SETTINGS, PARAMETERS_URL, SETTINGS_URL } from '../ssm-test-data';

const NAME = '/app/prod/url';
const CREATED = { status: 201, body: { parameter: { name: NAME, version: 1, tier: 'Standard' } } };

function setUp(answer: MockApiResponse = CREATED, settings: object = DEFAULT_SETTINGS) {
  return mockApi({
    [SETTINGS_URL]: { body: settings },
    [`GET ${PARAMETERS_URL}`]: { body: { parameters: [createParameter('/app/dev/url')] } },
    [`POST ${PARAMETERS_URL}`]: answer,
  });
}

async function fill(name: string, value: string): Promise<void> {
  fireEvent.change(await screen.findByRole('combobox', { name: 'Name' }), {
    target: { value: name },
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'Value' }), { target: { value } });
}

async function submit(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Create parameter' }));
}

describe('CreateParameterPage', () => {
  it('should create a standard String', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = setUp();
    renderApp(ssmPaths.createParameter);

    // Act
    await fill(NAME, 'https://example.com');
    await submit(user);

    // Assert
    expect(await screen.findByText(`Parameter ${NAME} was created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', PARAMETERS_URL)).toEqual([
      {
        name: NAME,
        type: 'String',
        value: 'https://example.com',
        tier: 'Standard',
        dataType: 'text',
      },
    ]);
  });

  it('should create a SecureString with a key, policies and tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = setUp();
    renderApp(ssmPaths.createParameter);
    await fill(NAME, 'secret');

    // Act
    await user.click(screen.getByRole('radio', { name: /^Advanced/ }));
    await user.click(screen.getByRole('radio', { name: /^SecureString/ }));
    expect(screen.getByText('You have selected the default AWS managed key')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'KMS Key ID' }), {
      target: { value: 'alias/app' },
    });
    await user.click(screen.getByRole('radio', { name: 'Absolute time' }));
    fireEvent.change(screen.getByLabelText('Expiration date and time: date'), {
      target: { value: '2099/01/02' },
    });
    fireEvent.change(screen.getByLabelText('Expiration date and time: time'), {
      target: { value: '10:00:00' },
    });
    await user.click(screen.getByRole('button', { name: /Policy type/ }));
    await user.click(await screen.findByRole('option', { name: 'Expiration notification' }));
    await user.type(screen.getByRole('textbox', { name: /Policy value/ }), '12');
    await user.click(screen.getByRole('button', { name: 'Add tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'web');
    await submit(user);

    // Assert
    await screen.findByText(`Parameter ${NAME} was created.`);
    expect(getRequestBodies(fetchMock, 'POST', PARAMETERS_URL)).toEqual([
      {
        name: NAME,
        type: 'SecureString',
        value: 'secret',
        tier: 'Advanced',
        dataType: 'text',
        keyId: 'alias/app',
        policies: [
          { Type: 'Expiration', Version: '1.0', Attributes: { Timestamp: '2099-01-02T10:00:00Z' } },
          {
            Type: 'ExpirationNotification',
            Version: '1.0',
            Attributes: { Before: '12', Unit: 'Hours' },
          },
        ],
        tags: { team: 'web' },
      },
    ]);
  });

  it('should name the missing fields and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = setUp();
    renderApp(ssmPaths.createParameter);
    await screen.findByRole('combobox', { name: 'Name' });

    // Act
    await submit(user);

    // Assert
    expect(screen.getByText(/must be between 1 and 1,011 characters/)).toBeInTheDocument();
    expect(screen.getByText('Enter a value.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Name' })).toHaveFocus());
    expect(getRequestBodies(fetchMock, 'POST', PARAMETERS_URL)).toEqual([]);
  });

  it('should offer to switch to the advanced tier for a URL', async () => {
    // Arrange
    const user = userEvent.setup();
    setUp();
    renderApp(ssmPaths.createParameter);
    await fill(NAME, 'https://example.com');

    // Act
    await user.click(screen.getByRole('button', { name: /Data type/ }));
    await user.click(await screen.findByRole('option', { name: 'url' }));
    await user.click(await screen.findByRole('button', { name: 'Switch to advanced' }));

    // Assert
    expect(screen.getByRole('radio', { name: /^Advanced/ })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Switch to advanced' })).not.toBeInTheDocument();
    expect(screen.getByText('Maximum length 8192 characters.')).toBeInTheDocument();
  });

  it('should go back to text for a type that does not have the data type', async () => {
    // Arrange
    const user = userEvent.setup();
    setUp();
    renderApp(ssmPaths.createParameter);
    await screen.findByRole('combobox', { name: 'Name' });
    await user.click(screen.getByRole('button', { name: /Data type/ }));
    await user.click(await screen.findByRole('option', { name: 'aws:ec2:image' }));

    // Act
    await user.click(screen.getByRole('radio', { name: /^StringList/ }));

    // Assert
    expect(screen.getByRole('button', { name: /Data type/ })).toHaveTextContent('text');
  });

  it('should show what Parameter Store refuses at its field until it changes', async () => {
    // Arrange
    const user = userEvent.setup();
    setUp({
      status: 409,
      body: errorBody('ParameterAlreadyExists', 'The parameter already exists.'),
    });
    renderApp(ssmPaths.createParameter);
    await fill(NAME, 'v');

    // Act
    await submit(user);

    // Assert
    const message = 'A parameter with this name already exists.';
    expect(await screen.findByText(message)).toBeInTheDocument();
    await fill('/app/prod/other', 'v');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('should say that an image was not stored', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The value was not saved: this account has no available AMI with this ID.';
    setUp({ status: 400, body: errorBody('ImageNotAvailable', message) });
    renderApp(ssmPaths.createParameter);
    await fill(NAME, 'ami-1');

    // Act
    await submit(user);

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Value' })).toHaveAttribute('aria-invalid', 'true');
  });

  it('should start with the default tier of the settings and suggest folders', async () => {
    // Arrange
    const user = userEvent.setup();
    setUp(CREATED, { settings: { defaultTier: 'Advanced', highThroughput: false } });

    // Act
    renderApp(ssmPaths.createParameter);

    // Assert
    expect(await screen.findByRole('radio', { name: /^Advanced/ })).toBeChecked();
    expect(screen.getByText('Notification policies')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Name' }));
    const suggestions = await screen.findByRole('listbox');
    expect(within(suggestions).getByText('/app/dev/')).toBeInTheDocument();
  });
});
