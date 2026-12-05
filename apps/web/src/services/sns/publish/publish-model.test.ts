import { describe, expect, it } from 'vitest';

import {
  buildPublishInput,
  createDefaultValues,
  hasErrors,
  validatePublishForm,
  type PublishFormValues,
  type PublishTopicSettings,
} from './publish-model';

const STANDARD_TOPIC: PublishTopicSettings = {
  isFifo: false,
  contentBasedDeduplication: false,
  maximumMessageSize: 262144,
};
const FIFO_TOPIC: PublishTopicSettings = { ...STANDARD_TOPIC, isFifo: true };

function valuesWith(changes: Partial<PublishFormValues>): PublishFormValues {
  return { ...createDefaultValues(), identicalBody: 'hello', ...changes };
}

describe('validatePublishForm', () => {
  it('should accept a body with one blank attribute row', () => {
    // Arrange
    const values = valuesWith({});

    // Act
    const errors = validatePublishForm(values, STANDARD_TOPIC);

    // Assert
    expect(hasErrors(errors)).toBe(false);
  });

  it('should require a body', () => {
    const errors = validatePublishForm(valuesWith({ identicalBody: '  ' }), STANDARD_TOPIC);

    expect(errors.fields.body).toBe('Enter a message body.');
  });

  it('should reject a subject with a line break', () => {
    const errors = validatePublishForm(valuesWith({ subject: 'a\nb' }), STANDARD_TOPIC);

    expect(errors.fields.subject).toBe('Maximum 100 printable ASCII characters');
  });

  it('should reject a body larger than the topic maximum message size', () => {
    const settings = { ...STANDARD_TOPIC, maximumMessageSize: 1024 };

    const errors = validatePublishForm(valuesWith({ identicalBody: 'x'.repeat(1025) }), settings);

    expect(errors.fields.body).toBe('The message can be at most 1 KiB.');
  });

  it('should require a custom payload with a string default entry', () => {
    const values = valuesWith({ messageStructure: 'custom', customBody: '{"sqs":"x"}' });

    const errors = validatePublishForm(values, STANDARD_TOPIC);

    expect(errors.fields.body).toMatch(/"default" key/);
  });

  it('should require the group and deduplication IDs on a FIFO topic', () => {
    const errors = validatePublishForm(valuesWith({}), FIFO_TOPIC);

    expect(errors.fields.messageGroupId).toBe('Enter a message group ID.');
    expect(errors.fields.messageDeduplicationId).toBe('Enter a message deduplication ID.');
  });

  it('should make the deduplication ID optional with content-based deduplication', () => {
    const settings = { ...FIFO_TOPIC, contentBasedDeduplication: true };

    const errors = validatePublishForm(valuesWith({ messageGroupId: 'g1' }), settings);

    expect(hasErrors(errors)).toBe(false);
  });

  it.each([
    ['Number', 'abc', 'Enter a number.'],
    ['String.Array', 'a,b', 'Enter a JSON array, for example ["value1", "value2"].'],
    ['Binary', 'not base64!', 'Enter the binary value base64 encoded.'],
  ] as const)('should reject an invalid %s value', (type, value, message) => {
    const values = valuesWith({ attributes: [{ type, name: 'attribute', value }] });

    const errors = validatePublishForm(values, STANDARD_TOPIC);

    expect(errors.attributeValues[0]).toBe(message);
  });

  it('should require a type and unique names on filled attribute rows', () => {
    const values = valuesWith({
      attributes: [
        { type: 'String', name: 'kind', value: 'a' },
        { type: '', name: 'kind', value: 'b' },
      ],
    });

    const errors = validatePublishForm(values, STANDARD_TOPIC);

    expect(errors.attributeTypes[1]).toBe('Select an attribute type.');
    expect(errors.attributeNames[1]).toBe('Attribute names must be unique.');
  });
});

describe('buildPublishInput', () => {
  it('should leave out empty optional values and blank attribute rows', () => {
    const input = buildPublishInput(valuesWith({}), STANDARD_TOPIC);

    expect(input).toEqual({ message: 'hello' });
  });

  it('should send a custom payload with the json message structure', () => {
    const values = valuesWith({ messageStructure: 'custom', customBody: '{"default":"x"}' });

    const input = buildPublishInput(values, STANDARD_TOPIC);

    expect(input).toEqual({ message: '{"default":"x"}', messageStructure: 'json' });
  });

  it('should send the FIFO IDs and the filled attributes', () => {
    const values = valuesWith({
      messageGroupId: ' g1 ',
      messageDeduplicationId: 'd1',
      attributes: [
        { type: 'Binary', name: 'blob', value: 'aGk=' },
        { type: '', name: '', value: '' },
      ],
    });

    const input = buildPublishInput(values, FIFO_TOPIC);

    expect(input).toEqual({
      message: 'hello',
      messageGroupId: 'g1',
      messageDeduplicationId: 'd1',
      attributes: [{ type: 'Binary', name: 'blob', value: 'aGk=' }],
    });
  });
});
