import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../test/test-utils';
import { LambdaFunctionField, type LambdaFunctionFieldProps } from './LambdaFunctionField';

const ORDERS_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler';
const FUNCTIONS = [
  { functionName: 'orders-handler', functionArn: ORDERS_ARN, runtime: 'nodejs22.x' },
];

function ControlledField({
  onChange,
  valueAs,
}: Pick<LambdaFunctionFieldProps, 'onChange' | 'valueAs'>) {
  const [value, setValue] = useState('');
  return (
    <LambdaFunctionField
      value={value}
      valueAs={valueAs}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

function renderField(props: Pick<LambdaFunctionFieldProps, 'onChange' | 'valueAs'>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ControlledField {...props} />
    </QueryClientProvider>,
  );
}

describe('LambdaFunctionField', () => {
  it('should fill in the ARN of the chosen function by default', async () => {
    // Arrange
    mockApi({ '/api/lambda/functions': { body: { functions: FUNCTIONS } } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderField({ onChange });

    // Act
    await user.click(screen.getByRole('combobox', { name: 'Lambda function' }));
    await user.click(await screen.findByRole('option', { name: /orders-handler/ }));

    // Assert
    expect(onChange).toHaveBeenLastCalledWith(ORDERS_ARN);
  });

  it('should fill in the function name when asked for names', async () => {
    // Arrange
    mockApi({ '/api/lambda/functions': { body: { functions: FUNCTIONS } } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderField({ onChange, valueAs: 'name' });

    // Act
    await user.click(screen.getByRole('combobox', { name: 'Lambda function' }));
    await user.click(await screen.findByRole('option', { name: /orders-handler/ }));

    // Assert
    expect(onChange).toHaveBeenLastCalledWith('orders-handler');
  });

  it('should still accept a typed name when the function list has an unknown shape', async () => {
    // Arrange
    mockApi({ '/api/lambda/functions': { body: { items: [] } } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderField({ onChange });

    // Act
    await user.type(screen.getByRole('combobox', { name: 'Lambda function' }), 'typed');

    // Assert
    expect(
      await screen.findByText(
        /Lambda functions couldn't be loaded: .*Enter a function name or ARN\./,
      ),
    ).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith('typed');
  });
});
