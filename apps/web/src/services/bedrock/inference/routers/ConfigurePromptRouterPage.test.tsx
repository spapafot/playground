import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CUSTOM_ROUTER_ARN,
  createCustomRouter,
  HAIKU_PROFILE,
  MODEL_OPTIONS,
  SONNET_PROFILE,
} from '../inference-test-data';

const PAGE = '/bedrock/prompt-routers/create';

function mockConfigureApi() {
  const router = createCustomRouter();
  return mockApi({
    [API.modelOptions]: { body: MODEL_OPTIONS },
    [`POST ${API.routers}`]: { status: 201, body: { promptRouter: router } },
    [API.router(CUSTOM_ROUTER_ARN)]: { body: { promptRouter: router } },
  });
}

describe('ConfigurePromptRouterPage', () => {
  it('should offer only models of the first model family as model 2', async () => {
    // Arrange
    const user = userEvent.setup();
    mockConfigureApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: /Model 1/ }));
    await user.click(await screen.findByRole('option', { name: /US Anthropic Claude 3 Haiku/ }));

    // Act
    await user.click(screen.getByRole('button', { name: /Model 2/ }));

    // Assert
    expect(screen.getByRole('option', { name: /US Anthropic Claude 3.5 Sonnet/ })).toBeVisible();
    expect(screen.queryByRole('option', { name: /US Nova Pro/ })).toBeNull();
  });

  it('should configure the router and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockConfigureApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter a router name'), 'lc-router');
    await user.click(screen.getByRole('button', { name: /Model 1/ }));
    await user.click(await screen.findByRole('option', { name: /US Anthropic Claude 3 Haiku/ }));
    await user.click(screen.getByRole('button', { name: /Model 2/ }));
    await user.click(await screen.findByRole('option', { name: /US Anthropic Claude 3.5 Sonnet/ }));
    await user.click(screen.getByRole('button', { name: /Fallback model/ }));
    await user.click(await screen.findByRole('option', { name: /US Anthropic Claude 3.5 Sonnet/ }));
    fireEvent.change(screen.getByRole('slider', { name: 'Response quality difference' }), {
      target: { value: '25' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Configure prompt router' }));

    // Assert
    expect(await screen.findByText('Prompt router lc-router configured.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.routers)).toEqual([
      {
        name: 'lc-router',
        modelArns: [HAIKU_PROFILE.arn, SONNET_PROFILE.arn],
        fallbackModelArn: SONNET_PROFILE.arn,
        responseQualityDifference: 25,
      },
    ]);
  });

  it('should ask for the models before it sends anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockConfigureApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter a router name'), 'lc router');

    // Act
    await user.click(screen.getByRole('button', { name: 'Configure prompt router' }));

    // Assert
    expect(screen.getByText('Choose a model.')).toBeInTheDocument();
    expect(screen.getByText('Choose a second model.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.routers)).toHaveLength(0);
  });
});
