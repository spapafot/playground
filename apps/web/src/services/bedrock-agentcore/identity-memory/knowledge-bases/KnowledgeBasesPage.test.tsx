import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import { API, createKnowledgeBase } from '../identity-memory-test-data';

const PAGE = '/bedrock-agentcore/knowledge-bases';

describe('KnowledgeBasesPage', () => {
  it('should show the empty state with Create Managed KB', async () => {
    // Arrange
    mockApi({ [API.knowledgeBases]: { body: { knowledgeBases: [] } } });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('No Knowledge Base to display')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Create Managed KB' })).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Test' })).toBeNull();
    expect(document.title).toBe('Knowledge Bases (KB) | Amazon Bedrock AgentCore | us-east-1');
  });

  it("should list Bedrock's knowledge bases with links to Bedrock's pages", async () => {
    // Arrange
    mockApi({ [API.knowledgeBases]: { body: { knowledgeBases: [createKnowledgeBase()] } } });

    // Act
    renderApp(PAGE);

    // Assert
    const link = await screen.findByRole('link', { name: 'lc-kb' });
    expect(link).toHaveAttribute('href', '/bedrock/knowledge-bases/KB00000001');
    const row = within(screen.getByRole('row', { name: /lc-kb/ }));
    expect(row.getByText('Active')).toBeInTheDocument();
    expect(row.getByText('Managed')).toBeInTheDocument();
    expect(row.getByText('2')).toBeInTheDocument();
  });
});
