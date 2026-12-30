import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SOCIAL_PROVIDERS } from '../services/cognito/identity-pools/provider-sources';
import { s3Service } from '../services/s3/s3-service';
import { loadTopicHelp } from './topic-help';
import { TopicHelpPanel } from './TopicHelpPanel';

/** Services whose pages have a text for every topic that they name. */
const SERVICE_SOURCES = import.meta.glob<string>(
  ['../services/*/**/*.{ts,tsx}', '!../services/**/*.test.{ts,tsx}'],
  { query: '?raw', import: 'default' },
);
const TOPIC_PATTERN = /(?:<InfoLink\s+topic|infoTopic)="([^"]+)"/g;
const CONSTANT_TOPIC_PATTERN = /<InfoLink\s+topic=\{([A-Z_]+)\}/g;
const TITLE_CONSTANT_PATTERN = /const ([A-Z_]+) = '([^']+)'/g;
/** A section component that shows an Info link with its own title or label as the topic. */
const TITLED_COMPONENT_PATTERN =
  /^(?:export )?function ([A-Z]\w*)[\s\S]*<InfoLink\s+topic=\{(?:title|label)\}/;
/** Some of them show the link only when the page asks for it with `info`. */
const INFO_ON_REQUEST_PATTERN = /\binfo \? <InfoLink/;
/** The topic comes from an entry of a list in the same file, such as the steps of a wizard. */
const LISTED_TOPIC_PATTERN = /<InfoLink\s+topic=\{(?:title|[A-Z_]+\[\w+\]\.title)\}/;
const LISTED_TITLE_PATTERN = /[{\n]\s*title: '([^']+)'/g;
const FUNCTION_NAME_PATTERN = /^(?:export )?function (\w+)/;
const FUNCTION_START = /\n(?=(?:export )?function )/;

function findTitleConstants(source: string): Map<string, string> {
  return new Map(
    [...source.matchAll(TITLE_CONSTANT_PATTERN)].map(([, name, title]) => [
      name ?? '',
      title ?? '',
    ]),
  );
}

interface TitledComponent {
  name: string;
  isInfoOnRequest: boolean;
}

function findTitledComponents(sources: readonly string[]): TitledComponent[] {
  const functions = sources.flatMap((source) => source.split(FUNCTION_START));
  return (
    functions
      .flatMap((code) => {
        const name = TITLED_COMPONENT_PATTERN.exec(code)?.[1];
        return name ? [{ name, isInfoOnRequest: INFO_ON_REQUEST_PATTERN.test(code) }] : [];
      })
      // A second component of the same name in the service may have no link
      .filter(({ name }) =>
        functions
          .filter((code) => FUNCTION_NAME_PATTERN.exec(code)?.[1] === name)
          .every((code) => TITLED_COMPONENT_PATTERN.test(code)),
      )
  );
}

function findTopicsOfSource(
  source: string,
  titles: ReadonlyMap<string, string>,
  titledComponents: readonly TitledComponent[],
): string[] {
  const literals = [...source.matchAll(TOPIC_PATTERN)].map(([, topic]) => topic);
  const constants = [...source.matchAll(CONSTANT_TOPIC_PATTERN)].map(([, name]) =>
    titles.get(name ?? ''),
  );
  const titled = titledComponents.flatMap(({ name, isInfoOnRequest }) => {
    const section = new RegExp(
      `<${name}\\s+(?:title|label)=(?:"([^"]+)"|\\{([A-Z_]+)\\})([^>]*)`,
      'g',
    );
    return [...source.matchAll(section)]
      .filter(([, , , otherProps = '']) =>
        isInfoOnRequest ? /\binfo\b/.test(otherProps) : !otherProps.includes('hasInfo={false}'),
      )
      .map(([, title, constant]) => title ?? titles.get(constant ?? ''));
  });
  const listed = LISTED_TOPIC_PATTERN.test(source)
    ? [...source.matchAll(LISTED_TITLE_PATTERN)].map(([, title]) => title)
    : [];
  return [...literals, ...constants, ...titled, ...listed].filter((topic) => topic !== undefined);
}

async function findTopics(serviceId: string): Promise<string[]> {
  const sources = await Promise.all(
    Object.entries(SERVICE_SOURCES)
      .filter(([path]) => path.startsWith(`../services/${serviceId}/`))
      .map(([, loadSource]) => loadSource()),
  );
  const sharedTitles = findTitleConstants(sources.join('\n'));
  const titledComponents = findTitledComponents(sources);
  const topics = sources.flatMap((source) =>
    findTopicsOfSource(
      source,
      // Several files can use one name, and a file means its own constant
      new Map([...sharedTitles, ...findTitleConstants(source)]),
      titledComponents,
    ),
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
    'bedrock',
    'bedrock-agentcore',
    'cloudfront',
    'cloudwatch',
    'acm',
    'cognito',
    'dynamodb',
    'ec2',
    'ecr',
    'ecs',
    'iam',
    'lambda',
    'lightsail',
    'rds',
    'route53',
    's3',
    'secretsmanager',
    'sns',
    'sqs',
    'stepfunctions',
    'vpc',
    'waf',
    'kinesis',
    'firehose',
    'cloudformation',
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

  it.each([
    ...new Set(Object.values(SOCIAL_PROVIDERS).map(({ idLabel }) => idLabel)),
    'OIDC details',
    'SAML details',
  ])('should have a text for "%s", which a Cognito page puts together', async (topic) => {
    expect(await loadTopicHelp('cognito', topic)).not.toBeNull();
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
