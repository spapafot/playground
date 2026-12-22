import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';

import { useSendMessage } from '../../../api/mutations';
import type { QueueDetail } from '../../../api/types';
import { AmountWithUnitField } from '../../../components/AmountWithUnitField';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TimeUnit } from '../../../utils/duration';
import { MessageAttributesEditor } from './MessageAttributesEditor';
import {
  buildSendMessageInput,
  createEmptyMessage,
  DELIVERY_DELAY_CONSTRAINT,
  getQueueTraits,
  hasMessageErrors,
  idConstraint,
  validateMessage,
  type SendMessageErrors,
  type SendMessageValues,
} from './send-message-model';

const NO_ERRORS: SendMessageErrors = { attributeNames: {}, attributeValues: {} };
const DELAY_UNITS: TimeUnit[] = ['seconds', 'minutes'];
const WIDE_FIELD = [{ colspan: { default: 12, s: 8 } }];
const DELAY_FIELD = [{ colspan: { default: 12, s: 6 } }];
const MESSAGE_BODY_ROWS = 5;

export function SendMessageContainer({ queue }: { queue: QueueDetail }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const sendMessage = useSendMessage(queue.name);
  const [values, setValues] = useState(createEmptyMessage);
  // Errors stay hidden until the first send attempt, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const traits = getQueueTraits(queue);
  const errors = hasSubmitted ? validateMessage(values, traits) : NO_ERRORS;

  function change(changes: Partial<SendMessageValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function clearContent(): void {
    setValues(createEmptyMessage());
    setHasSubmitted(false);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasMessageErrors(validateMessage(values, traits))) {
      return;
    }
    sendMessage.mutate(buildSendMessageInput(values, traits), {
      onSuccess: ({ messageId }) => {
        notify({
          type: 'success',
          header: 'Your message has been sent and is ready to be received.',
          content: `Message ID: ${messageId}`,
        });
      },
      onError: (error) => reportError(error, 'Failed to send message'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Send message" />}>
            Send message
          </Header>
        }
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button formAction="none" onClick={clearContent}>
                Clear content
              </Button>
              <Button variant="primary" loading={sendMessage.isPending}>
                Send message
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="l">
          <Grid gridDefinition={WIDE_FIELD}>
            <FormField
              label="Message body"
              description="Enter the message to send to the queue."
              errorText={errors.body}
              stretch
            >
              <Textarea
                value={values.body}
                placeholder="Enter message"
                rows={MESSAGE_BODY_ROWS}
                onChange={({ detail }) => change({ body: detail.value })}
              />
            </FormField>
          </Grid>
          <Grid gridDefinition={WIDE_FIELD}>
            <FormField
              label={
                traits.isFifo ? (
                  'Message group ID'
                ) : (
                  <>
                    Message group ID - <i>optional</i>
                  </>
                )
              }
              info={<InfoLink topic="Message group ID" />}
              description={
                traits.isFifo
                  ? 'The tag that specifies that a message belongs to a specific message group.'
                  : 'A group identifier for the message to allow fair processing across ' +
                    'message groups in a standard queue.'
              }
              constraintText={idConstraint('Message group ID')}
              errorText={errors.messageGroupId}
              stretch
            >
              <Input
                value={values.messageGroupId}
                onChange={({ detail }) => change({ messageGroupId: detail.value })}
              />
            </FormField>
          </Grid>
          {traits.requiresDeduplicationId && (
            <Grid gridDefinition={WIDE_FIELD}>
              <FormField
                label="Message deduplication ID"
                info={<InfoLink topic="Message deduplication ID" />}
                description="The token used for deduplication of sent messages."
                constraintText={idConstraint('Message deduplication ID')}
                errorText={errors.messageDeduplicationId}
                stretch
              >
                <Input
                  value={values.messageDeduplicationId}
                  onChange={({ detail }) => change({ messageDeduplicationId: detail.value })}
                />
              </FormField>
            </Grid>
          )}
          {!traits.isFifo && (
            <Grid gridDefinition={DELAY_FIELD}>
              <AmountWithUnitField
                label="Delivery delay"
                info={<InfoLink topic="Delivery delay" />}
                description={
                  'The duration (in seconds) that SQS will postpone the initial delivery of ' +
                  'the message. During this delay period, the message is not visible to ' +
                  'consumers, allowing you to create a wait time before the message becomes ' +
                  'available for processing.'
                }
                constraintText={DELIVERY_DELAY_CONSTRAINT}
                errorText={errors.deliveryDelay}
                amount={values.deliveryDelay.amount}
                onAmountChange={(amount) =>
                  change({ deliveryDelay: { ...values.deliveryDelay, amount } })
                }
                unit={{
                  value: values.deliveryDelay.unit,
                  options: DELAY_UNITS,
                  onChange: (unit) => change({ deliveryDelay: { ...values.deliveryDelay, unit } }),
                }}
              />
            </Grid>
          )}
          <ExpandableSection
            headerText={
              <>
                Message attributes - <i>optional</i>
              </>
            }
            headerActions={<InfoLink topic="Message attributes" />}
          >
            <SpaceBetween size="m">
              <Box variant="p">
                Message attributes allow you to provide structured metadata items (such as
                timestamps, geospatial data, signatures, and identifiers) about the message,
                allowing the receiver to understand the message's context.
              </Box>
              <MessageAttributesEditor
                attributes={values.attributes}
                nameErrors={errors.attributeNames}
                valueErrors={errors.attributeValues}
                onChange={(attributes) => change({ attributes })}
              />
            </SpaceBetween>
          </ExpandableSection>
        </SpaceBetween>
      </Container>
    </form>
  );
}
