import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { resetNavbarState } from '../ui';
import { clearGitDraft, getGitDraft } from './git-draft';

describe('CreateSourcePage', () => {
  afterEach(() => {
    resetNavbarState();
    clearGitDraft();
  });

  it('should keep Next disabled until a source is chosen', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/amplify/create/add-repo');

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Start building with Amplify' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'GitHub' })).not.toBeChecked();
  });

  it('should go to the manual deployment after "Deploy without Git"', async () => {
    // Arrange
    mockApi({});
    const user = userEvent.setup();
    renderApp('/amplify/create/add-repo');

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Deploy without Git' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Start a manual deployment' }),
    ).toBeInTheDocument();
  });

  it('should start a Git draft and open step 2 after choosing a provider', async () => {
    // Arrange
    mockApi({});
    const user = userEvent.setup();
    renderApp('/amplify/create/add-repo');

    // Act
    await user.click(await screen.findByRole('radio', { name: 'GitLab' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Add repository and branch' }),
    ).toBeInTheDocument();
    expect(getGitDraft()?.provider).toBe('gitlab');
  });

  it('should list the four templates as links to their repositories', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/amplify/create/add-repo');

    // Assert
    const vite = await screen.findByRole('link', { name: /^Vite/ });
    expect(vite).toHaveAttribute(
      'href',
      'https://github.com/aws-samples/amplify-vite-react-template',
    );
    expect(vite).toHaveAttribute('target', '_blank');
  });
});
