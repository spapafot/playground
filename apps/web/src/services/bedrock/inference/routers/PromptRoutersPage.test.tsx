import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CUSTOM_ROUTER_ARN,
  createCustomRouter,
  createRouter,
  MODEL_OPTIONS,
} from '../inference-test-data';

const PAGE = '/bedrock/prompt-routers';

describe('PromptRoutersPage', () => {
  it('should show the empty Configured tab with Configure prompt router', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.customRouters]: { body: { promptRouters: [] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('No prompt routers')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Configure prompt router' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Actions' })).toBeDisabled();
    expect(screen.getByText(/Last Updated/)).toBeInTheDocument();
    expect(document.title).toBe('Prompt Routers | Amazon Bedrock | us-east-1');
  });

  it('should list a configured router with its criteria and models', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.customRouters]: { body: { promptRouters: [createCustomRouter()] } },
    });

    // Act
    renderApp(`${PAGE}?tab=configured`);

    // Assert
    const row = within(await screen.findByRole('row', { name: /lc-router/ }));
    expect(row.getByText('Response quality difference: 25%')).toBeInTheDocument();
    expect(
      row.getByText('Anthropic Claude 3 Haiku, Anthropic Claude 3.5 Sonnet'),
    ).toBeInTheDocument();
    expect(row.getByRole('link', { name: 'lc-router' })).toHaveAttribute(
      'href',
      `${PAGE}/${encodeURIComponent(CUSTOM_ROUTER_ARN)}`,
    );
  });

  it('should delete the selected routers from Actions', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.customRouters]: () => ({
        body: { promptRouters: isDeleted ? [] : [createCustomRouter()] },
      }),
      [`DELETE ${API.router(CUSTOM_ROUTER_ARN)}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-router' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lc-router?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Prompt router lc-router deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.router(CUSTOM_ROUTER_ARN))).toHaveLength(1);
  });

  it('should show the default routers as cards on the Default tab', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.defaultRouters]: { body: { promptRouters: [createRouter()] } },
    });

    // Act
    renderApp(`${PAGE}?tab=default`);

    // Assert
    expect(await screen.findByRole('link', { name: 'Anthropic Prompt Router' })).toBeVisible();
    expect(screen.getByRole('heading', { name: /Default routers/ })).toHaveTextContent('(1)');
    expect(screen.getByText('Response quality difference: 0%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open in playground' })).toBeNull();
  });
});
