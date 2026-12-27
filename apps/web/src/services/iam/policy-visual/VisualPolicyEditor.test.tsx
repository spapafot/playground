import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createCustomerPolicy, iamApiUrls } from '../iam-test-data';
import { CATALOG_ROUTE } from './policy-actions-test-data';

const CREATE_POLICY_PATH = '/iam/policies/create';
const ordersPolicy = createCustomerPolicy('orders-policy');

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  label: RegExp,
  option: string,
) {
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${option}`) }));
}

describe('VisualPolicyEditor', () => {
  it('should build a statement from a service, actions, resources and a condition', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...CATALOG_ROUTE,
      [`POST ${iamApiUrls.policies}`]: { status: 201, body: { policy: ordersPolicy } },
    });
    renderApp(CREATE_POLICY_PATH);
    await screen.findByRole('button', { name: /Statement 1/ });

    // Act
    await chooseOption(user, /Choose a service/, 'SQS');
    await user.click(screen.getByRole('button', { name: /Choose actions/ }));
    await user.click(await screen.findByRole('option', { name: 'SendMessage' }));
    await user.click(screen.getByRole('option', { name: 'ReceiveMessage' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Add ARN' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Resource ARN 1' }),
      'arn:aws:sqs:us-east-1:000000000000:orders',
    );
    await user.click(screen.getByRole('button', { name: 'Add condition' }));
    await user.type(screen.getByRole('textbox', { name: 'Condition key 1' }), 'aws:SourceIp');
    await chooseOption(user, /Operator 1/, 'IpAddress');
    await user.type(
      screen.getByRole('textbox', { name: 'Condition value 1' }),
      '10.0.0.0/8, 192.168.0.0/16',
    );
    await user.click(screen.getByRole('button', { name: 'JSON' }));

    // Assert
    const editor = (await screen.findByLabelText('Policy editor')) as HTMLTextAreaElement;
    expect(JSON.parse(editor.value)).toEqual({
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'Statement1',
          Effect: 'Allow',
          Action: ['sqs:SendMessage', 'sqs:ReceiveMessage'],
          Resource: ['arn:aws:sqs:us-east-1:000000000000:orders'],
          Condition: { IpAddress: { 'aws:SourceIp': ['10.0.0.0/8', '192.168.0.0/16'] } },
        },
      ],
    });
    expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.policies)).toEqual([]);
  });

  it('should add a statement for all actions on all resources and summarize it on review', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(CATALOG_ROUTE);
    renderApp(CREATE_POLICY_PATH);
    await screen.findByRole('button', { name: /Statement 1/ });
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add more permissions' }));
    await chooseOption(user, /Choose a service/, 'CloudWatch Logs');
    await user.click(screen.getByRole('checkbox', { name: /All CloudWatch Logs actions/ }));
    await user.click(screen.getByRole('radio', { name: 'All' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    const summary = await screen.findByRole('table', { name: 'Allow (1 of 2 services)' });
    const row = within(summary).getByText('CloudWatch Logs').closest('tr');
    expect(within(row as HTMLElement).getByText('Full access')).toBeVisible();
    expect(within(row as HTMLElement).getByText('All resources')).toBeVisible();
  });

  it('should keep a statement it cannot show and say why', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(CATALOG_ROUTE);
    renderApp(CREATE_POLICY_PATH);
    fireEvent.click(await screen.findByRole('button', { name: 'JSON' }));
    fireEvent.change(await screen.findByLabelText('Policy editor'), {
      target: {
        value: JSON.stringify({
          Version: '2012-10-17',
          Statement: [{ Effect: 'Deny', NotAction: 'iam:*', Resource: '*' }],
        }),
      },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Visual' }));

    // Assert
    expect(
      await screen.findByText(
        /The visual editor does not show this statement, because it uses NotAction/,
      ),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add more permissions' })).toBeVisible();
  });

  it('should leave a policy that has a key twice to JSON', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(CATALOG_ROUTE);
    renderApp(CREATE_POLICY_PATH);
    fireEvent.click(await screen.findByRole('button', { name: 'JSON' }));
    fireEvent.change(await screen.findByLabelText('Policy editor'), {
      target: {
        value:
          '{"Statement":[{"Effect":"Allow","Action":"sqs:*","Resource":"*","Condition":{"StringEquals":{"aws:a":"1"},"StringEquals":{"aws:b":"2"}}}]}',
      },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Visual' }));

    // Assert
    expect(
      await screen.findByText(/^The JSON has the key StringEquals twice in the same place/),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add more permissions' })).not.toBeInTheDocument();
  });

  it('should ask for valid JSON before showing the visual editor', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(CATALOG_ROUTE);
    renderApp(CREATE_POLICY_PATH);
    fireEvent.click(await screen.findByRole('button', { name: 'JSON' }));
    fireEvent.change(await screen.findByLabelText('Policy editor'), { target: { value: '{' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Visual' }));

    // Assert
    await waitFor(() =>
      expect(screen.getByText('The visual editor needs a valid policy')).toBeVisible(),
    );
  });
});
