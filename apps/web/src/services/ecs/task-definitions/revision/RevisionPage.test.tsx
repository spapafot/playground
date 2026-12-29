import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import { revisionApiUrl, revisionDetail, taskDefinitionArn } from '../task-definitions-test-data';

const REVISION_PATH = '/ecs/task-definitions/web/2';
const REVISION_API = revisionApiUrl('web', 2);

describe('RevisionPage', () => {
  it('should show the overview and the containers of the revision', async () => {
    // Arrange
    mockApi({ [REVISION_API]: { body: revisionDetail('web', 2, { enableFaultInjection: true }) } });

    // Act
    renderApp(REVISION_PATH);

    // Assert
    expect(await screen.findByText(taskDefinitionArn('web', 2))).toBeInTheDocument();
    expect(screen.getByText('Linux/X86_64')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ecsTaskExecutionRole' })).toBeInTheDocument();
    expect(screen.getByText('Turned on')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Containers/ })).toHaveTextContent('(1)');
    expect(screen.getByRole('cell', { name: 'nginx:latest' })).toBeInTheDocument();
    expect(screen.getByText('80/tcp')).toBeInTheDocument();
  });

  it('should lead to the secrets and parameters that the container reads', async () => {
    // Arrange
    const secretArn = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:db-a1b2c3';
    const parameterArn = 'arn:aws:ssm:us-east-1:000000000000:parameter/shop/url';
    mockApi({
      [REVISION_API]: {
        body: revisionDetail('web', 2, {
          containerDefinitions: [
            {
              name: 'Main',
              environment: [{ name: 'MODE', value: 'test' }],
              secrets: [
                { name: 'PASSWORD', valueFrom: `${secretArn}:password::` },
                { name: 'URL', valueFrom: parameterArn },
                { name: 'TOKEN', valueFrom: '/shop/token' },
                { name: 'OLD_TOKEN', valueFrom: '/shop/token:3' },
              ],
              repositoryCredentials: { credentialsParameter: 'registry-login' },
            },
          ],
        }),
      },
    });

    // Act
    renderApp(REVISION_PATH);
    await userEvent.click(await screen.findByRole('button', { name: 'Main' }));

    // Assert
    const hrefOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(screen.getByText('MODE=test')).toBeInTheDocument();
    expect(hrefOf(`${secretArn}:password::`)).toBe(
      `/secretsmanager/secret/${encodeURIComponent(secretArn)}`,
    );
    expect(hrefOf(parameterArn)).toBe('/ssm/parameters/%2Fshop%2Furl/overview');
    expect(hrefOf('/shop/token')).toBe('/ssm/parameters/%2Fshop%2Ftoken/overview');
    expect(hrefOf('/shop/token:3')).toBe('/ssm/parameters/%2Fshop%2Ftoken/overview');
    expect(hrefOf('registry-login')).toBe('/secretsmanager/secret/registry-login');
  });

  it('should open the JSON tab from the URL and offer the download', async () => {
    // Arrange
    mockApi({ [REVISION_API]: { body: revisionDetail('web', 2) } });

    // Act
    renderApp(`${REVISION_PATH}?tab=json`);

    // Assert
    expect(await screen.findByRole('button', { name: 'Download JSON' })).toBeInTheDocument();
    expect(screen.getByText(/"taskDefinitionArn"/)).toBeInTheDocument();
  });

  it('should save the tags from Manage tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [REVISION_API]: { body: revisionDetail('web', 2, {}, { team: 'blue' }) },
      [`PUT ${revisionApiUrl('web', 2, '/tags')}`]: { status: 204 },
    });
    renderApp(`${REVISION_PATH}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));
    const keys = within(dialog).getAllByRole('textbox', { name: /Key/ });
    await user.type(keys[keys.length - 1] as HTMLElement, 'stage');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Updated the tags of web:2.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', revisionApiUrl('web', 2, '/tags'))).toEqual([
      { tags: { team: 'blue', stage: '' } },
    ]);
  });

  it('should show why the tags were refused in Manage tags and keep them', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The tag value is not valid.';
    mockApi({
      [REVISION_API]: { body: revisionDetail('web', 2, {}, { team: 'blue' }) },
      [`PUT ${revisionApiUrl('web', 2, '/tags')}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', message),
      },
    });
    renderApp(`${REVISION_PATH}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Manage tags' }));
    await user.type(dialog.getByPlaceholderText('Enter value'), '-2');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    await expectErrorInDialog('Manage tags', { header: 'Failed to update tags', message });
    expect(dialog.getByPlaceholderText('Enter value')).toHaveValue('blue-2');
  });

  it('should only offer Delete once the revision is inactive', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [REVISION_API]: { body: revisionDetail('web', 2, { status: 'INACTIVE' }) } });
    renderApp(REVISION_PATH);
    await screen.findByText('INACTIVE');

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(await screen.findByRole('menuitem', { name: 'Delete' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: /Deregister/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    // A disabled reason keeps the button focusable, so it is aria-disabled rather than disabled
    expect(screen.getByRole('button', { name: 'Deploy' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('should show the not found state for a missing revision', async () => {
    // Arrange
    mockApi({
      [REVISION_API]: {
        status: 404,
        body: errorBody('ClientException', 'Unable to describe task definition.'),
      },
    });

    // Act
    renderApp(REVISION_PATH);

    // Assert
    expect(await screen.findByText('Task definition not found')).toBeInTheDocument();
    expect(screen.getByText('The task definition web:2 does not exist.')).toBeInTheDocument();
  });
});
