import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { eventbridgePaths } from '../eventbridge-paths';
import { EVENTBRIDGE_API_PATH } from '../eventbridge-test-data';
import type { SchemaDetail } from '../schema-registry/schema-types';

const AWS_SCHEMAS_API_PATH = `${EVENTBRIDGE_API_PATH}/schema-registries/aws.events/schemas`;
const EC2_SCHEMA = 'aws.ec2@EC2InstanceStateChangeNotification';
const TEST_PATTERN_API_PATH = `${EVENTBRIDGE_API_PATH}/test-event-pattern`;

const ec2Schema: SchemaDetail = {
  name: EC2_SCHEMA,
  registryName: 'aws.events',
  arn: null,
  description: null,
  type: 'OpenApi3',
  version: '1',
  versionCreatedAt: null,
  modifiedAt: null,
  content: JSON.stringify({
    openapi: '3.0.0',
    info: { title: 'EC2 Instance State-change Notification published by aws.ec2' },
    components: {
      schemas: {
        EC2InstanceStateChangeNotification: {
          type: 'object',
          properties: { 'instance-id': { type: 'string' }, state: { type: 'string' } },
        },
      },
    },
  }),
  versions: [{ version: '1', type: 'OpenApi3' }],
  tags: {},
};

function mockSandboxApi() {
  return mockApi({
    [`GET ${AWS_SCHEMAS_API_PATH}`]: {
      body: {
        schemas: [
          { name: EC2_SCHEMA, registryName: 'aws.events', versionCount: 1, modifiedAt: null },
          {
            name: 'aws.s3@ObjectCreated',
            registryName: 'aws.events',
            versionCount: 1,
            modifiedAt: null,
          },
        ],
      },
    },
    [`GET ${AWS_SCHEMAS_API_PATH}/${encodeURIComponent(EC2_SCHEMA)}`]: {
      body: { schema: ec2Schema },
    },
    [`POST ${TEST_PATTERN_API_PATH}`]: { body: { matches: true } },
    [`GET ${EVENTBRIDGE_API_PATH}/schema-registries`]: {
      body: { registries: [{ name: 'aws.events', arn: '', isAwsManaged: true }] },
    },
  });
}

async function chooseOption(user: UserEvent, field: RegExp, option: RegExp): Promise<void> {
  await user.click(await screen.findByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('Sandbox', () => {
  it('should build the pattern of an AWS event with the pattern form and test it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSandboxApi();
    renderApp(eventbridgePaths.sandbox);
    await user.click(await screen.findByRole('radio', { name: /Use pattern form/ }));
    await chooseOption(user, /^AWS service/, /aws\.ec2/);
    await chooseOption(user, /Event type/, /EC2InstanceStateChangeNotification/);
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Event pattern' })).toHaveValue(
        JSON.stringify(
          { source: ['aws.ec2'], 'detail-type': ['EC2 Instance State-change Notification'] },
          null,
          2,
        ),
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Test pattern' }));

    // Assert
    expect(await screen.findByText('Sample event matched the event pattern.')).toBeInTheDocument();
    const [test] = getRequestBodies(fetchMock, 'POST', TEST_PATTERN_API_PATH);
    expect(test).toMatchObject({
      eventPattern:
        '{"source":["aws.ec2"],"detail-type":["EC2 Instance State-change Notification"]}',
    });
  });

  it('should build the pattern from the properties of a schema', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSandboxApi();
    renderApp(eventbridgePaths.sandbox);
    await user.click(await screen.findByRole('radio', { name: /Use schema/ }));
    await chooseOption(user, /^Schema registry Choose/, /aws\.events/);
    await chooseOption(user, /^Schema Choose/, new RegExp(EC2_SCHEMA));
    await screen.findByRole('button', { name: /Property 1/ });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add property' }));
    await chooseOption(user, /Property 3/, /detail\.state/);
    await user.type(screen.getByRole('textbox', { name: 'Value 3' }), 'running');

    // Assert
    await waitFor(() =>
      expect(
        JSON.parse(
          (screen.getByRole('textbox', { name: 'Event pattern' }) as HTMLTextAreaElement).value,
        ),
      ).toEqual({
        source: ['aws.ec2'],
        'detail-type': ['EC2 Instance State-change Notification'],
        detail: { state: ['running'] },
      }),
    );
  });

  it('should fill the sample event from the schema of an AWS event', async () => {
    const user = userEvent.setup();
    mockSandboxApi();
    renderApp(eventbridgePaths.sandbox);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Sample event' }), {
      target: { value: '{}' },
    });

    await user.click(screen.getByRole('radio', { name: 'AWS events' }));
    await chooseOption(user, /Sample events/, /EC2InstanceStateChangeNotification/);

    await waitFor(() =>
      expect(
        (screen.getByRole('textbox', { name: 'Sample event' }) as HTMLTextAreaElement).value,
      ).toContain('"instance-id": "string"'),
    );
  });

  it('should show what the target receives from the input transformer', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSandboxApi();
    renderApp(eventbridgePaths.sandbox);
    await user.click(await screen.findByRole('tab', { name: 'Input transformer' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Generate output' }));

    // Assert
    const output = await screen.findByLabelText('Output', { selector: 'pre' });
    expect(
      within(output.parentElement as HTMLElement).getByText(
        /Instance i-1234567890abcdef0 is in state running\./,
      ),
    ).toBeInTheDocument();
  });
});
