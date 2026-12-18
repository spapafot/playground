import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { TAB_QUERY_PARAMETER } from '../eventbridge-paths';
import { validatePattern } from '../rule-wizard/rule-wizard-model';
import { useSampleEventContext } from '../rule-wizard/sample-event-context';
import { DEFAULT_PATTERN_FORM, type EventPatternDraft } from './event-pattern-draft';
import { EventPatternFields } from './EventPatternFields';
import { InputTransformerTab } from './InputTransformerTab';

const EVENT_PATTERN_TAB_ID = 'event-pattern';
const INPUT_TRANSFORMER_TAB_ID = 'input-transformer';
const JSON_INDENT = 2;
const EXAMPLE_DETAIL_TYPE = 'EC2 Instance State-change Notification';
const EXAMPLE_SOURCE = 'aws.ec2';

/** Built without a capture. Event patterns and input transformers tried out on a sample event. */
export function SandboxPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const envelope = useSampleEventContext();
  const [draft, setDraft] = useState<EventPatternDraft>(() => ({
    ...DEFAULT_PATTERN_FORM,
    sampleEvent: JSON.stringify(
      {
        version: '0',
        id: envelope.id,
        'detail-type': EXAMPLE_DETAIL_TYPE,
        source: EXAMPLE_SOURCE,
        account: envelope.accountId,
        time: envelope.time,
        region: envelope.region,
        resources: [],
        detail: { 'instance-id': 'i-1234567890abcdef0', state: 'running' },
      },
      null,
      JSON_INDENT,
    ),
    eventPattern: JSON.stringify(
      { source: [EXAMPLE_SOURCE], 'detail-type': [EXAMPLE_DETAIL_TYPE] },
      null,
      JSON_INDENT,
    ),
  }));
  const activeTabId =
    searchParams.get(TAB_QUERY_PARAMETER) === INPUT_TRANSFORMER_TAB_ID
      ? INPUT_TRANSFORMER_TAB_ID
      : EVENT_PATTERN_TAB_ID;

  function change(changes: Partial<EventPatternDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Try event patterns and input transformers on a sample event before you use them in a rule."
        >
          Sandbox
        </Header>
      }
    >
      <Tabs
        ariaLabel="Sandbox"
        activeTabId={activeTabId}
        onChange={({ detail }) =>
          setSearchParams({ [TAB_QUERY_PARAMETER]: detail.activeTabId }, { replace: true })
        }
        tabs={[
          {
            id: EVENT_PATTERN_TAB_ID,
            label: 'Event pattern',
            content: (
              <EventPatternFields
                draft={draft}
                errors={validatePattern(draft)}
                envelope={envelope}
                onChange={change}
              />
            ),
          },
          {
            id: INPUT_TRANSFORMER_TAB_ID,
            label: 'Input transformer',
            content: (
              <InputTransformerTab
                sampleEvent={draft.sampleEvent}
                envelope={envelope}
                onSampleEventChange={(sampleEvent) => change({ sampleEvent })}
              />
            ),
          },
        ]}
      />
    </ContentLayout>
  );
}
