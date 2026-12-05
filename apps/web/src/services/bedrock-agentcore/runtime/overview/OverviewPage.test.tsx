import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';

describe('OverviewPage', () => {
  it('should show the welcome and the cards that lead to Playground pages', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/bedrock-agentcore/overview');

    // Assert
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Welcome to AgentCore' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { level: 3, name: 'Build an agent' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create agent' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/agents/create',
    );
    expect(screen.getByRole('link', { name: 'Set up evaluator' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/evaluations',
    );
    expect(screen.queryByText('Observe your agents')).toBeNull();
    expect(screen.queryByText('Read the docs')).toBeNull();
    expect(document.title).toBe('Overview | Amazon Bedrock AgentCore | us-east-1');
  });
});
