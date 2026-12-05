import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { JsonEditor } from '../../../components/JsonEditor';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { snsPaths } from '../sns-paths';
import { usePublishMessage, useTopic } from '../sns-queries';
import type { PublishedMessage, TopicDetail } from '../sns-types';
import { TopicNotFound } from '../topics/TopicNotFound';
import { MessageAttributesEditor } from './MessageAttributesEditor';
import {
  buildPublishInput,
  CONSTRAINTS,
  createDefaultValues,
  hasErrors,
  isDeduplicationIdRequired,
  validatePublishForm,
  type MessageStructure,
  type PublishFormErrors,
  type PublishFormValues,
  type PublishTopicSettings,
} from './publish-model';

const NO_ERRORS: PublishFormErrors = {
  fields: {},
  attributeTypes: {},
  attributeNames: {},
  attributeValues: {},
};

const BODY_LABEL = 'Message body to send to the endpoint';

const STRUCTURE_TILES = [
  {
    value: 'identical',
    label: 'Identical payload for all delivery protocols.',
    description:
      'The same payload is sent to endpoints subscribed to the topic, regardless of their ' +
      'delivery protocol.',
  },
  {
    value: 'custom',
    label: 'Custom payload for each delivery protocol.',
    description:
      'Different payloads are sent to endpoints subscribed to the topic, based on their ' +
      'delivery protocol.',
  },
];

function OptionalLabel({ text }: { text: string }) {
  return (
    <>
      {text} - <i>optional</i>
    </>
  );
}

function describePublished(published: PublishedMessage): string {
  const sequence = published.sequenceNumber ? ` Sequence number: ${published.sequenceNumber}.` : '';
  return `Message ID: ${published.messageId}.${sequence}`;
}

function PublishMessageForm({ topic }: { topic: TopicDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const publishMessage = usePublishMessage(topic.arn);
  const [values, setValues] = useState<PublishFormValues>(createDefaultValues);
  // Errors stay hidden until the first submit, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const settings: PublishTopicSettings = {
    isFifo: topic.type === 'FIFO',
    contentBasedDeduplication: topic.contentBasedDeduplication ?? false,
    maximumMessageSize: topic.maximumMessageSize,
  };
  const errors = hasSubmitted ? validatePublishForm(values, settings) : NO_ERRORS;
  const isCustomPayload = values.messageStructure === 'custom';

  function change(changes: Partial<PublishFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(validatePublishForm(values, settings))) {
      return;
    }
    publishMessage.mutate(buildPublishInput(values, settings), {
      onSuccess: (published) => {
        notify({
          type: 'success',
          header: `Message published to topic ${topic.name} successfully.`,
          content: describePublished(published),
        });
        navigate(snsPaths.topic(topic.arn));
      },
      onError: (error) => reportError(error, 'Failed to publish message'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Publish message to topic</Header>}
        actions={
          <FormActions
            submitLabel="Publish message"
            isSubmitting={publishMessage.isPending}
            onCancel={() => navigate(snsPaths.topic(topic.arn))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Message details</Header>}>
            <SpaceBetween size="l">
              <KeyValuePairs items={[{ label: 'Topic ARN', value: topic.arn }]} />
              <FormField
                label={<OptionalLabel text="Subject" />}
                constraintText={CONSTRAINTS.subject}
                errorText={errors.fields.subject}
              >
                <Input
                  value={values.subject}
                  placeholder="Enter message subject"
                  onChange={({ detail }) => change({ subject: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  settings.isFifo ? 'Message group ID' : <OptionalLabel text="Message group ID" />
                }
                description={
                  settings.isFifo
                    ? 'Messages that belong to the same message group are delivered in order.'
                    : 'An optional token for SQS fair queue usage. Propagated only to standard ' +
                      'SQS queue subscriptions.'
                }
                constraintText={CONSTRAINTS.messageId}
                errorText={errors.fields.messageGroupId}
              >
                <Input
                  value={values.messageGroupId}
                  placeholder="Enter message group ID"
                  ariaRequired={settings.isFifo}
                  onChange={({ detail }) => change({ messageGroupId: detail.value })}
                />
              </FormField>
              {settings.isFifo && (
                <FormField
                  label={
                    isDeduplicationIdRequired(settings) ? (
                      'Message deduplication ID'
                    ) : (
                      <OptionalLabel text="Message deduplication ID" />
                    )
                  }
                  description={
                    isDeduplicationIdRequired(settings)
                      ? 'This topic does not use content-based deduplication, so every message ' +
                        'needs a deduplication ID.'
                      : 'This topic uses content-based deduplication, so the ID is optional.'
                  }
                  constraintText={CONSTRAINTS.messageId}
                  errorText={errors.fields.messageDeduplicationId}
                >
                  <Input
                    value={values.messageDeduplicationId}
                    placeholder="Enter message deduplication ID"
                    ariaRequired={isDeduplicationIdRequired(settings)}
                    onChange={({ detail }) => change({ messageDeduplicationId: detail.value })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Message body</Header>}>
            <SpaceBetween size="l">
              <FormField label="Message structure" stretch>
                <Tiles
                  ariaLabel="Message structure"
                  columns={2}
                  value={values.messageStructure}
                  items={STRUCTURE_TILES}
                  onChange={({ detail }) =>
                    change({ messageStructure: detail.value as MessageStructure })
                  }
                />
              </FormField>
              <FormField
                label={BODY_LABEL}
                description={
                  isCustomPayload
                    ? 'A JSON object with a "default" message and an optional message for each ' +
                      'delivery protocol.'
                    : undefined
                }
                stretch
              >
                {isCustomPayload ? (
                  <JsonEditor
                    key="custom"
                    ariaLabel={BODY_LABEL}
                    value={values.customBody}
                    errorText={errors.fields.body}
                    onChange={(customBody) => change({ customBody })}
                  />
                ) : (
                  <JsonEditor
                    key="identical"
                    ariaLabel={BODY_LABEL}
                    value={values.identicalBody}
                    language="text"
                    errorText={errors.fields.body}
                    onChange={(identicalBody) => change({ identicalBody })}
                  />
                )}
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Message attributes" />}
                description={
                  'Message attributes let you provide structured metadata items (such as ' +
                  'timestamps, geospatial data, signatures, and identifiers) for the message.'
                }
              >
                Message attributes
              </Header>
            }
          >
            <MessageAttributesEditor
              attributes={values.attributes}
              errors={errors}
              onChange={(attributes) => change({ attributes })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function PublishMessagePage() {
  const { arn: topicArn = '' } = useParams();
  const { data: topic, error, isPending, refetch } = useTopic(topicArn);

  if (isPending) {
    return <LoadingState text="Loading topic" />;
  }
  if (isNotFound(error)) {
    return <TopicNotFound topicArn={topicArn} />;
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="topic" onRetry={() => void refetch()} />
    );
  }
  return <PublishMessageForm key={topic.arn} topic={topic} />;
}
