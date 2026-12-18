import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ResourcePage } from '../components/ResourcePage';
import { accountIdFromArn, prettyPrintJson } from '../eventbridge-format';
import { eventbridgePaths } from '../eventbridge-paths';
import { useEventBus, useSetEventBusPolicy } from '../eventbridge-queries';
import type { EventBusDetail } from '../eventbridge-types';

const POLICY_TAB_ID = 'resource-based-policy';
const EDITOR_HEIGHT_PX = 360;

/** The console's template: every identity of the account may put events on the bus. */
function policyTemplate(busArn: string): string {
  const policy = {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'allow_account_to_put_events',
        Effect: 'Allow',
        Principal: { AWS: `arn:aws:iam::${accountIdFromArn(busArn)}:root` },
        Action: 'events:PutEvents',
        Resource: busArn,
      },
    ],
  };
  return prettyPrintJson(JSON.stringify(policy));
}

function policyError(text: string): string | undefined {
  if (!text.trim()) return undefined;
  try {
    const policy: unknown = JSON.parse(text);
    const isObject = typeof policy === 'object' && policy !== null && !Array.isArray(policy);
    return isObject ? undefined : 'The policy must be a JSON object.';
  } catch (error) {
    return `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`;
  }
}

function PolicyForm({ eventBus }: { eventBus: EventBusDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setPolicy = useSetEventBusPolicy(eventBus.name);
  const [text, setText] = useState(() => (eventBus.policy ? prettyPrintJson(eventBus.policy) : ''));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const error = policyError(text);
  const openTab = () => navigate(eventbridgePaths.eventBus(eventBus.name, POLICY_TAB_ID));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (error) return;
    setPolicy.mutate(text.trim() || null, {
      onSuccess: () => {
        notify({ type: 'success', content: `The policy of ${eventBus.name} was saved.` });
        openTab();
      },
      onError: (saveError) => reportError(saveError, 'Failed to save the policy'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Manage permissions</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={setPolicy.isPending}
            onCancel={openTab}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description="Says who may send events to this event bus or manage its rules. An empty policy is removed."
              actions={
                <Button formAction="none" onClick={() => setText(policyTemplate(eventBus.arn))}>
                  Load template
                </Button>
              }
            >
              Resource-based policy
            </Header>
          }
        >
          <JsonEditor
            ariaLabel="Resource-based policy"
            value={text}
            height={EDITOR_HEIGHT_PX}
            errorText={hasSubmitted ? error : undefined}
            onChange={setText}
          />
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EventBusPolicyPage() {
  const { bus = '' } = useParams();
  const query = useEventBus(bus);

  // The form brings its own heading
  if (query.data) return <PolicyForm eventBus={query.data} />;
  return (
    <ResourcePage
      resourceType="event bus"
      name={bus}
      query={query}
      backHref={eventbridgePaths.eventBuses}
      backText="Event buses"
    >
      {() => null}
    </ResourcePage>
  );
}
