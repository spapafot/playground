import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import {
  dataSource,
  DATA_SOURCE_API,
  DS_ID,
  INGESTION_JOBS_API,
  KB_DETAIL_API,
  KB_ID,
  knowledgeBase,
} from './knowledge-bases-test-data';
import type { DataSource } from './knowledge-bases-types';
import { MODEL_OPTIONS, NOVA_LITE } from './vector/vector-test-data';

function openDataSource(overrides: Partial<DataSource>): void {
  mockApi({
    '/api/bedrock/model-options': { body: MODEL_OPTIONS },
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase() } },
    [`GET ${DATA_SOURCE_API}`]: { body: { dataSource: dataSource(overrides) } },
    [`GET ${INGESTION_JOBS_API}`]: { body: { ingestionJobs: [] } },
  });
  renderApp(`/bedrock/knowledge-bases/${KB_ID}/data-sources/${DS_ID}`);
}

describe('DataSourceDetailsPage', () => {
  it('should show how an S3 source parses and chunks its files', async () => {
    // Act
    openDataSource({
      type: 'S3',
      chunking: { strategy: 'FIXED_SIZE', maxTokens: 300, overlapPercentage: 20 },
      parsing: {
        strategy: 'BEDROCK_FOUNDATION_MODEL',
        modelArn: NOVA_LITE.modelArn,
        prompt: 'Read the tables.',
      },
    });

    // Assert
    expect(
      await screen.findByText('Fixed-size chunking (300 tokens, 20% overlap)'),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('Foundation models as a parser (Nova Lite)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Read the tables.')).toBeInTheDocument();
  });

  it('should name the defaults of an S3 source without settings', async () => {
    // Act
    openDataSource({ type: 'S3' });

    // Assert
    expect(await screen.findByText('Default chunking')).toBeInTheDocument();
    expect(screen.getByText('Amazon Bedrock default parser')).toBeInTheDocument();
  });

  it('should leave these settings out for a managed Knowledge Base', async () => {
    // Act
    openDataSource({});

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Data source overview' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Chunking strategy')).not.toBeInTheDocument();
  });
});
