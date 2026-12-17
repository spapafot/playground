import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../test/test-utils';
import { KmsKeyField, type KmsKeyFieldProps } from './KmsKeyField';

const KEYS_URL = '/api/kms/keys?manager=customer';
const HTTP_UNAVAILABLE = 503;

function buildKey(keyId: string, overrides: Record<string, unknown> = {}) {
  return {
    keyId,
    arn: `arn:aws:kms:us-east-1:000000000000:key/${keyId}`,
    aliases: [],
    keyState: 'Enabled',
    keySpec: 'SYMMETRIC_DEFAULT',
    ...overrides,
  };
}

function ControlledField({ onChange, ...props }: Omit<KmsKeyFieldProps, 'value'>) {
  const [value, setValue] = useState('');
  return (
    <KmsKeyField
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

function renderField(props: Omit<KmsKeyFieldProps, 'value'>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ControlledField {...props} />
    </QueryClientProvider>,
  );
}

describe('KmsKeyField', () => {
  it('should fill in the ARN of the chosen customer managed key', async () => {
    // Arrange
    mockApi({ [KEYS_URL]: { body: { keys: [buildKey('key-1', { aliases: ['orders'] })] } } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderField({ onChange });

    // Act
    await user.click(screen.getByRole('combobox', { name: 'AWS KMS key' }));
    await user.click(await screen.findByText('orders'));

    // Assert
    expect(onChange).toHaveBeenLastCalledWith('arn:aws:kms:us-east-1:000000000000:key/key-1');
  });

  it('should offer the AWS managed key by its alias', async () => {
    // Arrange
    mockApi({ [KEYS_URL]: { body: { keys: [] } } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderField({ onChange, awsManagedKey: 'aws/sns' });

    // Act
    await user.click(screen.getByRole('combobox', { name: 'AWS KMS key' }));
    await user.click(await screen.findByText('(Default) aws/sns'));

    // Assert
    expect(onChange).toHaveBeenLastCalledWith('alias/aws/sns');
  });

  it('should leave out keys that cannot encrypt data at rest', async () => {
    // Arrange
    const keys = [
      buildKey('usable'),
      buildKey('disabled', { keyState: 'Disabled' }),
      buildKey('signing', { keySpec: 'RSA_2048' }),
    ];
    mockApi({ [KEYS_URL]: { body: { keys } } });
    const user = userEvent.setup();
    renderField({ onChange: vi.fn() });

    // Act
    await user.click(screen.getByRole('combobox', { name: 'AWS KMS key' }));

    // Assert
    expect(await screen.findByText('usable')).toBeInTheDocument();
    expect(screen.queryByText('disabled')).not.toBeInTheDocument();
    expect(screen.queryByText('signing')).not.toBeInTheDocument();
  });

  it('should still accept a typed key when the keys cannot be loaded', async () => {
    // Arrange
    const failure = { error: { code: 'EMULATOR_UNREACHABLE', message: 'Not reachable.' } };
    mockApi({ [KEYS_URL]: { status: HTTP_UNAVAILABLE, body: failure } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderField({ onChange });

    // Act
    await screen.findByText(/couldn't be loaded: Not reachable\./);
    await user.type(screen.getByRole('combobox', { name: 'AWS KMS key' }), 'alias/mine');

    // Assert
    expect(onChange).toHaveBeenLastCalledWith('alias/mine');
  });
});
