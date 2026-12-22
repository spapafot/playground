import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRepository, registryInfo, repositoryApiUrl } from '../ecr-test-data';

const LIST_PATH = '/ecr/private-registry/repositories';
const LIST_API_PATH = '/api/ecr/repositories';

const web = createRepository('web');
const teamApp = createRepository('team/app', {
  tagMutability: 'IMMUTABLE',
  tagMutabilityExclusions: ['latest'],
  encryptionType: 'KMS',
});

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No table row for ${name}`);
  return row;
}

describe('RepositoryListPage', () => {
  describe('when the emulator has repositories', () => {
    it('should list each repository with its URI, mutability and encryption', async () => {
      // Arrange
      mockApi({ [LIST_API_PATH]: { body: { repositories: [web, teamApp] } } });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'team/app' })).toHaveAttribute(
        'href',
        '/ecr/private-registry/repositories/team%2Fapp',
      );
      const teamRow = within(getRowOf('team/app'));
      expect(teamRow.getByText('127.0.0.1:9297/team/app')).toBeInTheDocument();
      expect(teamRow.getByText('Immutable + Exclusions')).toBeInTheDocument();
      expect(teamRow.getByText('AWS KMS')).toBeInTheDocument();
      const webRow = within(getRowOf('web'));
      expect(webRow.getByText('Mutable')).toBeInTheDocument();
      expect(webRow.getByText('AES-256')).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 1, name: /Private repositories/ }),
      ).toHaveTextContent('(2)');
    });

    it('should enable the row actions only when a repository is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [LIST_API_PATH]: { body: { repositories: [web] } } });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: 'web' });
      const actionNames = ['View push commands', 'Delete', 'Actions'];
      for (const name of actionNames) {
        expect(screen.getByRole('button', { name })).toBeDisabled();
      }

      // Act
      await user.click(screen.getByRole('radio', { name: 'Select web' }));

      // Assert
      for (const name of actionNames) {
        expect(screen.getByRole('button', { name })).toBeEnabled();
      }
    });

    it('should show the push commands with the emulator registry for the selected repository', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [LIST_API_PATH]: { body: { repositories: [web] } },
        '/api/ecr/registry': { body: { registry: registryInfo } },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select web' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'View push commands' }));

      // Assert
      const dialog = await screen.findByRole('dialog', { name: 'Push commands for web' });
      expect(within(dialog).getByRole('tab', { name: 'macOS / Linux' })).toBeInTheDocument();
      expect(within(dialog).getByRole('tab', { name: 'Windows' })).toBeInTheDocument();
      expect(
        within(dialog).getByText(/docker login --username AWS --password-stdin 127\.0\.0\.1:9297/),
      ).toBeInTheDocument();
      expect(within(dialog).getByText(/images\/import\?tag=latest/)).toBeInTheDocument();
      expect(within(dialog).getByText('docker pull 127.0.0.1:9297/web:latest')).toBeInTheDocument();
    });

    it('should delete the selected repository after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [LIST_API_PATH]: () => ({ body: { repositories: isDeleted ? [] : [web] } }),

        [`DELETE ${repositoryApiUrl('web')}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select web' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete web?' });

      // Act
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText('Successfully deleted private repository, web.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', repositoryApiUrl('web'))).toHaveLength(1);
      expect(screen.queryByRole('link', { name: 'web' })).not.toBeInTheDocument();
    });

    it('should open the Permissions tab of the selected repository from Actions', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [LIST_API_PATH]: { body: { repositories: [web] } },
        [repositoryApiUrl('web')]: { body: { repository: web } },
        [repositoryApiUrl('web', '/policy')]: { body: { policy: null } },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select web' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Permissions' }));

      // Assert
      expect(await screen.findByText('This repository has no repository policy.')).toBeVisible();
    });
  });

  describe('when the emulator has no repositories', () => {
    it('should show the empty state with Create repository', async () => {
      // Arrange
      mockApi({ [LIST_API_PATH]: { body: { repositories: [] } } });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByText('No repositories')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create repository' })).toHaveLength(2);
    });
  });
});
