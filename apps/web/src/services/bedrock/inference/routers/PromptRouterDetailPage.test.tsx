import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CUSTOM_ROUTER_ARN,
  createCustomRouter,
  createRouter,
  DEFAULT_ROUTER_ARN,
  MODEL_OPTIONS,
} from '../inference-test-data';

describe('PromptRouterDetailPage', () => {
  it('should show a default router without Delete', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.router(DEFAULT_ROUTER_ARN)]: { body: { promptRouter: createRouter() } },
    });

    // Act
    renderApp(`/bedrock/prompt-routers/${encodeURIComponent(DEFAULT_ROUTER_ARN)}`);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Anthropic Prompt Router' }),
    ).toBeVisible();
    expect(screen.getByText('Default')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    // The fallback model is listed under Models and under Fallback model
    expect(await screen.findAllByText('US Anthropic Claude 3.5 Sonnet')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('should delete a configured router and return to the Configured tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.router(CUSTOM_ROUTER_ARN)]: { body: { promptRouter: createCustomRouter() } },
      [`DELETE ${API.router(CUSTOM_ROUTER_ARN)}`]: { status: 204 },
      [API.customRouters]: { body: { promptRouters: [] } },
    });
    renderApp(`/bedrock/prompt-routers/${encodeURIComponent(CUSTOM_ROUTER_ARN)}`);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lc-router?' });

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No prompt routers')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.router(CUSTOM_ROUTER_ARN))).toHaveLength(1);
  });
});
