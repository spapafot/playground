import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ssmPaths } from '../ssm-paths';
import {
  createParameter,
  createSecureParameter,
  createVersion,
  DELETE_URL,
  PARAMETERS_URL,
  parameterUrl,
} from '../ssm-test-data';

const NAME = '/app/prod/api.key';
const PLAIN_SECRET = 'plain-secret';
const VALUE_URL = parameterUrl(NAME, '/value?version=1');

function valueOf(label: string): string | null | undefined {
  return screen.getByText(label).closest('dt')?.nextElementSibling?.textContent;
}

describe('ParameterPage', () => {
  describe('Overview', () => {
    it('should show the details of a String', async () => {
      // Arrange
      mockApi({ [parameterUrl(NAME)]: { body: { parameter: createParameter(NAME) } } });

      // Act
      renderApp(ssmPaths.parameter(NAME));

      // Assert
      expect(await screen.findByText('Parameter details')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: NAME })).toBeInTheDocument();
      expect(valueOf('Description')).toBe('-');
      expect(valueOf('Value')).toBe('blue');
      expect(valueOf('Last modified date')).toBe('Fri, 02 Jan 2026 10:00:00 GMT');
      expect(document.title).toBe('Overview | AWS Systems Manager - Parameter Store | us-east-1');
    });

    it('should decrypt a SecureString only on request and hide it again', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [parameterUrl(NAME)]: { body: { parameter: createSecureParameter(NAME) } },
        [VALUE_URL]: { body: { value: { value: PLAIN_SECRET, version: 1 } } },
      });
      renderApp(ssmPaths.parameter(NAME));
      const toggle = await screen.findByRole('checkbox', { name: 'Show decrypted value' });
      expect(getRequestBodies(fetchMock, 'GET', VALUE_URL)).toHaveLength(0);

      // Act
      await user.click(toggle);

      // Assert
      expect(await screen.findByText(PLAIN_SECRET)).toBeInTheDocument();
      await user.click(toggle);
      expect(screen.queryByText(PLAIN_SECRET)).not.toBeInTheDocument();
    });

    it('should say why a value cannot be decrypted', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [parameterUrl(NAME)]: { body: { parameter: createSecureParameter(NAME) } },
        [VALUE_URL]: { status: 400, body: errorBody('InvalidKeyId', 'The key is disabled.') },
      });
      renderApp(ssmPaths.parameter(NAME));

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Show decrypted value' }));

      // Assert
      expect(await screen.findByText(/The key is disabled/)).toBeInTheDocument();
    });

    it('should show the policies in words', async () => {
      // Arrange
      const text = JSON.stringify({
        Type: 'NoChangeNotification',
        Version: '1.0',
        Attributes: { After: '20', Unit: 'Days' },
      });
      const parameter = createParameter(NAME, {
        tier: 'Advanced',
        policies: [{ type: 'NoChangeNotification', text, status: 'Pending' }],
      });
      mockApi({ [parameterUrl(NAME)]: { body: { parameter } } });

      // Act
      renderApp(ssmPaths.parameter(NAME));

      // Assert
      expect(
        await screen.findByText('Sends an event when the parameter has not changed for 20 days'),
      ).toBeInTheDocument();
    });

    it('should show a public parameter for reading only', async () => {
      // Arrange
      const publicName = '/aws/service/ecs/ami';
      mockApi({ [parameterUrl(publicName)]: { body: { parameter: createParameter(publicName) } } });

      // Act
      renderApp(ssmPaths.parameter(publicName));

      // Assert
      expect(await screen.findByText('Parameter details')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Tags' })).not.toBeInTheDocument();
    });

    it('should show a not found state', async () => {
      // Arrange
      mockApi({
        [parameterUrl(NAME)]: { status: 404, body: errorBody('ParameterNotFound', 'Not there') },
      });

      // Act
      renderApp(ssmPaths.parameter(NAME));

      // Assert
      expect(await screen.findByText('Parameter not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Parameter Store' })).toBeInTheDocument();
    });
  });

  it('should delete the parameter and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [parameterUrl(NAME)]: { body: { parameter: createParameter(NAME) } },
      [PARAMETERS_URL]: { body: { parameters: [] } },
      [DELETE_URL]: {
        body: { deletion: { deletedNames: [NAME], missingNames: [], failure: null } },
      },
    });
    renderApp(ssmPaths.parameter(NAME));
    await screen.findByText('Parameter details');

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete parameters' });
    expect(within(dialog).getByText(NAME)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete parameters' }));

    // Assert
    expect(await screen.findByText(`Parameter ${NAME} was deleted.`)).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'My parameters' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DELETE_URL)).toEqual([{ names: [NAME] }]);
  });

  describe('History', () => {
    const LABELS_URL = parameterUrl(NAME, '/versions/2/labels');

    function setUp() {
      return mockApi({
        [parameterUrl(NAME)]: { body: { parameter: createParameter(NAME, { version: 2 }) } },
        [parameterUrl(NAME, '/history')]: {
          body: { versions: [createVersion(2, ['new']), createVersion(1, ['prod'])] },
        },
        [LABELS_URL]: { status: 204 },
      });
    }

    it('should move a label from another version', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = setUp();
      renderApp(ssmPaths.parameter(NAME, 'history'));
      await user.click(await screen.findByRole('radio', { name: 'Version 2' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Manage labels' }));
      const dialog = screen.getByRole('dialog', { name: 'Manage labels of version 2' });
      await user.click(within(dialog).getByRole('button', { name: 'Add new label' }));
      const inputs = within(dialog).getAllByPlaceholderText('Enter a label');
      await user.type(inputs[1] as HTMLElement, 'prod');
      expect(within(dialog).getByText('Moves from version 1.')).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('The labels of version 2 were saved.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', LABELS_URL)).toEqual([
        { labels: ['new', 'prod'], loaded: ['new'] },
      ]);
      expect(document.title).toContain(`History: ${NAME}`);
    });

    it('should say that a label moves when it was attached elsewhere meanwhile', async () => {
      // Arrange
      const user = userEvent.setup();
      let versions = [createVersion(2), createVersion(1)];
      mockApi({
        [parameterUrl(NAME)]: { body: { parameter: createParameter(NAME, { version: 2 }) } },
        [parameterUrl(NAME, '/history')]: () => ({ body: { versions } }),
      });
      renderApp(ssmPaths.parameter(NAME, 'history'));
      await user.click(await screen.findByRole('radio', { name: 'Version 1' }));
      versions = [createVersion(2, ['prod']), createVersion(1)];

      // Act
      await user.click(screen.getByRole('button', { name: 'Manage labels' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Manage labels of version 1' }));
      await user.type(dialog.getByPlaceholderText('Enter a label'), 'prod');

      // Assert
      expect(await dialog.findByText('Moves from version 2.')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Remove prod' })).toBeInTheDocument();
    });

    it('should show that the parameter is gone when its history is', async () => {
      // Arrange
      const user = userEvent.setup();
      let isGone = false;
      const gone = {
        status: 404,
        body: errorBody('ParameterNotFound', `The parameter ${NAME} does not exist.`),
      };
      mockApi({
        [parameterUrl(NAME)]: () =>
          isGone ? gone : { body: { parameter: createParameter(NAME) } },
        [parameterUrl(NAME, '/history')]: () => gone,
      });
      renderApp(ssmPaths.parameter(NAME));
      const historyTab = await screen.findByRole('tab', { name: 'History' });
      isGone = true;

      // Act
      await user.click(historyTab);

      // Assert
      expect(await screen.findByText('Parameter not found')).toBeInTheDocument();
      expect(screen.queryByText('No versions')).toBeNull();
    });

    it('should refuse a label that AWS does not take', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = setUp();
      renderApp(ssmPaths.parameter(NAME, 'history'));
      await user.click(await screen.findByRole('radio', { name: 'Version 2' }));
      await user.click(screen.getByRole('button', { name: 'Manage labels' }));
      const dialog = screen.getByRole('dialog', { name: 'Manage labels of version 2' });

      // Act
      await user.type(within(dialog).getByPlaceholderText('Enter a label'), ' x');
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(within(dialog).getByText(/Use up to 100 letters/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', LABELS_URL)).toEqual([]);
    });
  });

  describe('Tags', () => {
    it('should save the changed tags and leave those of AWS alone', async () => {
      // Arrange
      const user = userEvent.setup();
      const tagsUrl = parameterUrl(NAME, '/tags');
      const fetchMock = mockApi({
        [parameterUrl(NAME)]: { body: { parameter: createParameter(NAME) } },
        [`GET ${tagsUrl}`]: {
          body: { tags: { team: 'web', 'aws:cloudformation:stack-name': 's' } },
        },
        [`PUT ${tagsUrl}`]: { status: 204 },
      });
      renderApp(ssmPaths.parameter(NAME, 'tags'));
      expect(await screen.findByText('team')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Manage tags' }));
      const dialog = screen.getByRole('dialog', { name: 'Manage tags' });
      await user.clear(within(dialog).getByDisplayValue('web'));
      await user.type(within(dialog).getByPlaceholderText('Enter value'), 'db');
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`The tags of ${NAME} were saved.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', tagsUrl)).toEqual([
        { tags: { team: 'db' }, loaded: { team: 'web' } },
      ]);
    });
  });
});
