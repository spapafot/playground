import HelpPanel from '@cloudscape-design/components/help-panel';
import Link from '@cloudscape-design/components/link';
import { useQuery } from '@tanstack/react-query';

import type { ServiceDefinition } from '../services/types';
import { LearnMoreFooter, ServiceHelpPanel } from './ServiceHelpPanel';
import { loadTopicHelp } from './topic-help';

interface TopicHelpPanelProps {
  service: ServiceDefinition;
  topic: string;
}

/** Help of one "Info" link. A topic without a text shows the default help of the service. */
export function TopicHelpPanel({ service, topic }: TopicHelpPanelProps) {
  const { data: help, isPending } = useQuery({
    queryKey: ['topic-help', service.id, topic],
    queryFn: () => loadTopicHelp(service.id, topic),
    staleTime: Infinity,
  });

  if (isPending) {
    return <HelpPanel loading loadingText="Loading help" />;
  }
  if (!help) {
    return <ServiceHelpPanel service={service} />;
  }
  return (
    <HelpPanel
      header={<h2>{help.title}</h2>}
      footer={
        <LearnMoreFooter>
          <Link external href={help.documentationUrl}>
            {`${service.fullName} documentation`}
          </Link>
        </LearnMoreFooter>
      }
    >
      {help.paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </HelpPanel>
  );
}
