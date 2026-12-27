import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';

const OVERVIEW_PATH = '/bedrock/overview';

describe('OverviewPage', () => {
  it('should show the console sections with links to Playground pages only', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(OVERVIEW_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /Overview/ })).toBeInTheDocument();
    for (const section of ['Model catalog', 'Test', 'Infer', 'Tune', 'Build', 'Assess']) {
      expect(screen.getByRole('heading', { level: 2, name: section })).toBeInTheDocument();
    }
    const main = screen.getByRole('main');
    const hrefs = within(main)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href !== null);
    expect(hrefs).toEqual(
      expect.arrayContaining([
        '/bedrock/model-catalog',
        '/bedrock/playground',
        '/bedrock/tokenizer',
        '/bedrock/inference-profiles',
        '/bedrock/batch-inference',
        '/bedrock/provisioned-throughput',
        '/bedrock/custom-models',
        '/bedrock/prompt-routers',
        '/bedrock/knowledge-bases',
        '/bedrock/flows',
        '/bedrock/automated-reasoning',
        '/bedrock/guardrails',
        '/bedrock/data-automation',
        '/bedrock/evaluations',
      ]),
    );
    expect(hrefs.every((href) => href.startsWith('/bedrock/'))).toBe(true);
  });

  it('should leave out the features Playground does not build', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(OVERVIEW_PATH);
    await screen.findByRole('heading', { level: 2, name: 'Test' });

    // Assert
    for (const text of ['View Quickstart', 'View API keys', 'View imported models']) {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
  });

  it('should open the playground from its link', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/bedrock/model-options': { body: { models: [], inferenceProfiles: [] } } });
    renderApp(OVERVIEW_PATH);

    // Act
    await user.click(await screen.findByRole('link', { name: 'Open playground' }));

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Select a model to get started' }),
    ).toBeInTheDocument();
  });
});
