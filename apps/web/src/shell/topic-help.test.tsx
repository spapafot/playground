import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { s3Service } from '../services/s3/s3-service';
import { loadTopicHelp } from './topic-help';
import { TopicHelpPanel } from './TopicHelpPanel';

/** Services whose pages have a text for every topic that they name. */
const SERVICE_SOURCES = import.meta.glob<string>(
  ['../services/*/**/*.tsx', '!../services/**/*.test.tsx'],
  { query: '?raw', import: 'default' },
);
const TOPIC_PATTERN = /(?:<InfoLink\s+topic|infoTopic)="([^"]+)"/g;

async function findTopics(serviceId: string): Promise<string[]> {
  const sources = await Promise.all(
    Object.entries(SERVICE_SOURCES)
      .filter(([path]) => path.startsWith(`../services/${serviceId}/`))
      .map(([, loadSource]) => loadSource()),
  );
  const topics = sources.flatMap((source) =>
    [...source.matchAll(TOPIC_PATTERN)].map(([, topic]) => topic ?? ''),
  );
  return [...new Set(topics)].sort();
}

function renderTopicHelp(topic: string): void {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TopicHelpPanel service={s3Service} topic={topic} />
    </QueryClientProvider>,
  );
}

describe('topic help', () => {
  it.each([
    'apigateway',
    'cloudwatch',
    'dynamodb',
    'ec2',
    'ecr',
    'ecs',
    'iam',
    'lambda',
    'lightsail',
    'rds',
    's3',
    'secretsmanager',
    'sns',
    'sqs',
    'vpc',
  ])('should have a text for every Info topic of %s', async (serviceId) => {
    const topics = await findTopics(serviceId);

    const topicsWithoutText = [];
    for (const topic of topics) {
      if (!(await loadTopicHelp(serviceId, topic))) {
        topicsWithoutText.push(topic);
      }
    }

    expect(topics).not.toHaveLength(0);
    // Add a missing text to src/shell/help-topics/<service id>.ts
    expect(topicsWithoutText).toEqual([]);
  });

  it('should find a topic whatever its capitals and without its "optional" suffix', async () => {
    const help = await loadTopicHelp('s3', 'encryption type');
    const optionalHelp = await loadTopicHelp('lightsail', 'Automatic snapshots - optional');

    expect(help?.title).toBe('Encryption type');
    expect(help).toEqual(await loadTopicHelp('s3', 'Encryption type'));
    expect(optionalHelp?.title).toBe('Automatic snapshots');
  });

  it('should share the text about tags between the services', async () => {
    const help = await loadTopicHelp('ecs', 'Tags');

    expect(help?.paragraphs).toHaveLength(2);
    expect(help?.documentationUrl).toContain('AmazonECS');
  });

  it('should show the text of a topic with a link to the guide of the service', async () => {
    renderTopicHelp('Bucket Versioning');

    expect(await screen.findByRole('heading', { name: 'Bucket Versioning' })).toBeInTheDocument();
    expect(screen.getByText(/keeps every version of an object/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Amazon S3 documentation/ })).toHaveAttribute(
      'href',
      'https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html',
    );
  });

  it('should show the default help for a topic without a text', async () => {
    renderTopicHelp('my-bucket');

    expect(await screen.findByRole('heading', { name: 'Amazon S3' })).toBeInTheDocument();
  });
});
