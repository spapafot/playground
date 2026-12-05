import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../../test/test-utils';
import { claudeSonnet, modelOptions, novaMicro, titanEmbed } from '../catalog-test-data';

const OPTIONS_API_PATH = '/api/bedrock/model-options';

function detailsPath(modelId: string): string {
  return `/bedrock/model-catalog/${encodeURIComponent(modelId)}`;
}

function modelApiPath(modelId: string): string {
  return `/api/bedrock/foundation-models/${encodeURIComponent(modelId)}`;
}

describe('ModelDetailsPage', () => {
  it('should show what the catalog knows about the model', async () => {
    // Arrange
    mockApi({
      [modelApiPath(novaMicro.modelId)]: { body: { model: novaMicro } },
      [OPTIONS_API_PATH]: { body: modelOptions },
    });

    // Act
    renderApp(detailsPath(novaMicro.modelId));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nova Micro' }),
    ).toBeInTheDocument();
    expect(screen.getByText('By Amazon')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy Model ARN' })).toBeInTheDocument();
    expect(screen.getByText('On-demand, Provisioned')).toBeInTheDocument();
    expect(screen.getByText('Fine-tuning, Distillation')).toBeInTheDocument();
    expect(screen.getByText('Supported')).toBeInTheDocument();
    const breadcrumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    // Cloudscape renders each crumb twice (one copy for narrow screens)
    expect(within(breadcrumbs).getAllByText('Nova Micro').length).toBeGreaterThan(0);
    expect(within(breadcrumbs).queryByText(novaMicro.modelId)).not.toBeInTheDocument();
  });

  it('should list the system inference profiles that route to the model', async () => {
    // Arrange
    mockApi({
      [modelApiPath(novaMicro.modelId)]: { body: { model: novaMicro } },
      [OPTIONS_API_PATH]: { body: modelOptions },
    });

    // Act
    renderApp(detailsPath(novaMicro.modelId));

    // Assert
    const row = (await screen.findByText('us.amazon.nova-micro-v1:0')).closest('tr');
    expect(row).toHaveTextContent('US Nova Micro');
    expect(row).toHaveTextContent('us-east-1, us-west-2');
  });

  it('should open the playground with the model chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [modelApiPath(claudeSonnet.modelId)]: { body: { model: claudeSonnet } },
      [OPTIONS_API_PATH]: { body: modelOptions },
    });
    renderApp(detailsPath(claudeSonnet.modelId));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Open in playground' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Claude Sonnet 4.5' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Playground' })).toBeInTheDocument();
  });

  it('should not offer the playground for a model without text output', async () => {
    // Arrange
    mockApi({
      [modelApiPath(titanEmbed.modelId)]: { body: { model: titanEmbed } },
      [OPTIONS_API_PATH]: { body: modelOptions },
    });

    // Act
    renderApp(detailsPath(titanEmbed.modelId));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Titan Text Embeddings V2' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open in playground' })).not.toBeInTheDocument();
    expect(await screen.findByText('No inference profiles')).toBeInTheDocument();
  });

  it('should say the model was not found for an id the catalog does not know', async () => {
    // Arrange
    mockApi({
      [modelApiPath('acme.unknown-v1')]: {
        status: 400,
        body: errorBody('ValidationException', 'The provided model identifier is invalid.'),
      },
    });

    // Act
    renderApp(detailsPath('acme.unknown-v1'));

    // Assert
    expect(await screen.findByText('Model not found')).toBeInTheDocument();
    expect(screen.getByText(/The provided model identifier is invalid\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the model catalog' })).toHaveAttribute(
      'href',
      '/bedrock/model-catalog',
    );
  });
});
