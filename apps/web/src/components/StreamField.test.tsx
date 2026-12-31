import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../test/test-utils';
import { StreamField, type StreamFieldProps } from './StreamField';

const ORDERS_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';
const FIREHOSE_ARN = 'arn:aws:firehose:us-east-1:000000000000:deliverystream';
const DATA_STREAMS = { streams: [{ name: 'orders', arn: ORDERS_ARN, status: 'ACTIVE' }] };

function firehoseStream(name: string, changes: Record<string, unknown> = {}) {
  return {
    name,
    arn: `${FIREHOSE_ARN}/${name}`,
    status: 'ACTIVE',
    kinesisSource: null,
    transformation: { lambda: null, decompressesLogs: false, extractsMessages: false },
    ...changes,
  };
}

type FieldProps = Partial<StreamFieldProps> & Pick<StreamFieldProps, 'service'>;

function ControlledField({ value: initialValue = '', onChange, ...props }: FieldProps) {
  const [value, setValue] = useState(initialValue);
  return (
    <StreamField
      {...props}
      value={value}
      onChange={(arn) => {
        setValue(arn);
        onChange?.(arn);
      }}
    />
  );
}

function renderField(props: FieldProps, routes: Parameters<typeof mockApi>[0]) {
  mockApi(routes);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ControlledField {...props} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe('StreamField', () => {
  it('should fill in the ARN of the chosen data stream', async () => {
    const onChange = vi.fn();
    const user = renderField(
      { service: 'kinesis', onChange },
      { '/api/kinesis/streams': { body: DATA_STREAMS } },
    );

    await user.click(screen.getByRole('combobox', { name: 'Kinesis data stream' }));
    await user.click(await screen.findByRole('option', { name: /orders/ }));

    expect(onChange).toHaveBeenLastCalledWith(ORDERS_ARN);
  });

  it('should keep a value that is not in the list', async () => {
    const onChange = vi.fn();
    const deletedArn = `${FIREHOSE_ARN}/deleted-stream`;
    renderField(
      { service: 'firehose', value: deletedArn, onChange },
      { '/api/firehose/streams': { body: { streams: [firehoseStream('audit')] } } },
    );

    expect(await screen.findByRole('button', { name: 'Refresh Firehose streams' })).toBeEnabled();
    expect(screen.getByRole('combobox', { name: 'Firehose stream' })).toHaveValue(deletedArn);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('should take a typed ARN when the list cannot be loaded', async () => {
    const onChange = vi.fn();
    const user = renderField(
      { service: 'firehose', onChange },
      {
        '/api/firehose/streams': {
          status: 503,
          body: { error: { code: 'EMULATOR_UNREACHABLE', message: 'No answer.' } },
        },
      },
    );

    await user.type(screen.getByRole('combobox', { name: 'Firehose stream' }), ORDERS_ARN);

    expect(
      await screen.findByText(
        "The Firehose streams couldn't be loaded: No answer. Enter the ARN instead.",
      ),
    ).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith(ORDERS_ARN);
  });

  it('should say why a Firehose stream cannot take the records', async () => {
    const user = renderField(
      { service: 'firehose' },
      {
        '/api/firehose/streams': {
          body: {
            streams: [
              firehoseStream('audit'),
              firehoseStream('new', { status: 'CREATING' }),
              firehoseStream('failed', { status: 'CREATING_FAILED' }),
              firehoseStream('copy', { kinesisSource: { streamArn: ORDERS_ARN, roleArn: '' } }),
              firehoseStream('logs', { transformation: { decompressesLogs: true } }),
            ],
          },
        },
      },
    );

    await user.click(screen.getByRole('combobox', { name: 'Firehose stream' }));

    const option = (name: RegExp) => screen.findByRole('option', { name });
    expect(await option(/^audit/)).not.toHaveAttribute('aria-disabled', 'true');
    for (const name of [
      /^new.*Not active yet/,
      /^failed.*Not active/,
      /^copy.*Takes records only from its data stream/,
      /^logs.*Takes records only from CloudWatch Logs/,
    ]) {
      expect(await option(name)).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('should offer a stream that decompresses to CloudWatch Logs', async () => {
    const user = renderField(
      { service: 'firehose', sendsLogs: true },
      {
        '/api/firehose/streams': {
          body: {
            streams: [firehoseStream('logs', { transformation: { decompressesLogs: true } })],
          },
        },
      },
    );

    await user.click(screen.getByRole('combobox', { name: 'Firehose stream' }));

    expect(await screen.findByRole('option', { name: /^logs/ })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
