/** Help texts by the topic of their Info link. A blank line separates paragraphs. */
export type HelpTopics = Readonly<Record<string, string>>;

export interface ServiceHelp {
  /** Start page of the service's guide in the AWS documentation. */
  documentationUrl: string;
  topics: HelpTopics;
}

export interface TopicHelp {
  title: string;
  paragraphs: string[];
  documentationUrl: string;
}

/** One file per service, named by the service id and loaded when its first topic opens. */
const SERVICE_HELP_LOADERS = import.meta.glob<{ help: ServiceHelp }>([
  './help-topics/*.ts',
  '!./help-topics/common.ts',
]);

const OPTIONAL_SUFFIX = / - optional$/i;
const PARAGRAPH_BREAK = /\n\s*\n/;

/** Pages write the same topic with and without capitals, and headings can end in "- optional". */
function normalizeTopic(topic: string): string {
  return topic.replace(OPTIONAL_SUFFIX, '').toLowerCase();
}

function toTitle(topic: string): string {
  const title = topic.replace(OPTIONAL_SUFFIX, '');
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function findTopicText(topics: HelpTopics, topic: string): string | undefined {
  const normalizedTopic = normalizeTopic(topic);
  return Object.entries(topics).find(([name]) => normalizeTopic(name) === normalizedTopic)?.[1];
}

/** Returns null for a topic without a text of its own, such as the name of a resource. */
export async function loadTopicHelp(serviceId: string, topic: string): Promise<TopicHelp | null> {
  const loadServiceHelp = SERVICE_HELP_LOADERS[`./help-topics/${serviceId}.ts`];
  if (!loadServiceHelp) {
    return null;
  }
  const [{ help }, { commonTopics }] = await Promise.all([
    loadServiceHelp(),
    import('./help-topics/common'),
  ]);
  const text = findTopicText(help.topics, topic) ?? findTopicText(commonTopics, topic);
  if (text === undefined) {
    return null;
  }
  return {
    title: toTitle(topic),
    paragraphs: text.trim().split(PARAGRAPH_BREAK),
    documentationUrl: help.documentationUrl,
  };
}
