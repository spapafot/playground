import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../../test/test-utils';
import { catalogModels, claudeSonnet, modelOptions, novaMicro } from '../catalog-test-data';

const CATALOG_PATH = '/bedrock/model-catalog';
const MODELS_API_PATH = '/api/bedrock/foundation-models';
const OPTIONS_API_PATH = '/api/bedrock/model-options';

function mockCatalog() {
  return mockApi({
    [MODELS_API_PATH]: { body: { models: catalogModels } },
    [OPTIONS_API_PATH]: { body: modelOptions },
  });
}

function cardNames(): string[] {
  const cards = screen.getByRole('list', { name: 'Serverless models' });
  return within(cards)
    .getAllByRole('link')
    .map((link) => link.textContent ?? '');
}

describe('ModelCatalogPage', () => {
  describe('when the emulator lists models', () => {
    it('should show each model as a card with its provider and a link to its details', async () => {
      // Arrange
      mockCatalog();

      // Act
      renderApp(CATALOG_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'Claude Sonnet 4.5' })).toHaveAttribute(
        'href',
        '/bedrock/model-catalog/anthropic.claude-sonnet-4-5-20250929-v1%3A0',
      );
      expect(screen.getByRole('heading', { level: 1, name: /Model catalog/ })).toHaveTextContent(
        '(4)',
      );
      expect(screen.getByText('By Anthropic')).toBeInTheDocument();
      expect(screen.getByText('Input: Text, Image | Output: Text')).toBeInTheDocument();
      expect(cardNames()).toEqual([
        'Nova Micro',
        'Titan Text Embeddings V2',
        'Claude Sonnet 4.5',
        'Command Light',
      ]);
    });

    it('should count the models of each filter option', async () => {
      // Arrange
      mockCatalog();

      // Act
      renderApp(CATALOG_PATH);

      // Assert
      for (const label of [
        'Amazon (2)',
        'Anthropic (1)',
        'Cohere (1)',
        'Text (4)',
        'Image (1)',
        'Embedding (1)',
      ]) {
        expect(await screen.findByRole('checkbox', { name: label })).toBeInTheDocument();
      }
      expect(screen.queryByText('Spotlight')).not.toBeInTheDocument();
    });

    it('should keep the models of the checked provider and output modality', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCatalog();
      renderApp(CATALOG_PATH);

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Amazon (2)' }));
      await user.click(screen.getByRole('checkbox', { name: 'Text (3)' }));

      // Assert
      expect(cardNames()).toEqual(['Nova Micro']);
    });

    it('should find models by name or id and clear the filters', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCatalog();
      renderApp(CATALOG_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Cohere (1)' }));

      // Act
      await user.type(screen.getByRole('searchbox', { name: 'Find models' }), 'nova');

      // Assert
      expect(screen.getByText('No matches')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(cardNames()).toHaveLength(catalogModels.length);
      expect(screen.getByRole('checkbox', { name: 'Cohere (1)' })).not.toBeChecked();
    });

    it('should offer the cross-region inference profiles of a model', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCatalog();
      renderApp(CATALOG_PATH);
      await screen.findByRole('link', { name: 'Nova Micro' });

      // Act
      const triggers = await screen.findAllByRole('button', { name: 'Cross-region inference' });
      await user.click(triggers[0] as HTMLElement);

      // Assert
      expect(triggers).toHaveLength(1);
      expect(await screen.findByText('us.amazon.nova-micro-v1:0')).toBeInTheDocument();
    });

    it('should switch to the table view', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCatalog();
      renderApp(CATALOG_PATH);
      await screen.findByRole('link', { name: 'Nova Micro' });

      // Act
      await user.click(screen.getByRole('button', { name: 'table view' }));

      // Assert
      const table = screen.getByRole('table', { name: 'Serverless models' });
      for (const header of [
        'Model name',
        'Provider',
        'Model ID',
        'Input modalities',
        'Output modalities',
        'Lifecycle status',
      ]) {
        expect(
          within(table).getByRole('columnheader', { name: new RegExp(header) }),
        ).toBeInTheDocument();
      }
      const row = within(table).getByRole('link', { name: novaMicro.modelName }).closest('tr');
      expect(row).toHaveTextContent('amazon.nova-micro-v1:0');
      expect(within(table).getByRole('link', { name: claudeSonnet.modelName })).toBeInTheDocument();
      expect(within(table).getByText('Legacy')).toBeInTheDocument();
    });
  });

  it('should show the error with a retry when the catalog cannot be listed', async () => {
    // Arrange
    mockApi({
      [MODELS_API_PATH]: {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach the emulator.'),
      },
      [OPTIONS_API_PATH]: { body: modelOptions },
    });

    // Act
    renderApp(CATALOG_PATH);

    // Assert
    expect(await screen.findByText('Failed to load models')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
