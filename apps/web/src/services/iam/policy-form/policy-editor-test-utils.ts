import { fireEvent, screen } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

/** The policy editor opens in Visual mode; most form tests type JSON. */
export async function openJsonPolicyEditor(): Promise<HTMLTextAreaElement> {
  fireEvent.click(await screen.findByRole('button', { name: 'JSON' }));
  return (await screen.findByLabelText('Policy editor')) as HTMLTextAreaElement;
}

/** A policy with a condition for the visual editor, and a statement that it leaves to JSON. */
export const CONDITION_POLICY_DOCUMENT = JSON.stringify({
  Statement: [
    {
      Effect: 'Allow',
      Action: 'sqs:SendMessage',
      Resource: '*',
      Condition: {
        IpAddress: { 'aws:SourceIp': '10.0.0.0/8' },
        Bool: { 'aws:SecureTransport': true },
      },
    },
    {
      Effect: 'Deny',
      Action: 'sqs:SendMessage',
      Resource: '*',
      Condition: { StringEquals: { 'aws:PrincipalTag/name': 'Doe, J' } },
    },
  ],
});

type User = ReturnType<typeof userEvent.setup>;

/** Edits of CONDITION_POLICY_DOCUMENT that would lose its first condition, and what stops them. */
export const LOSSY_CONDITION_EDITS: [string, (user: User) => Promise<void>, RegExp][] = [
  [
    'a condition repeats the operator and key of another one',
    async (user) => {
      await user.click(screen.getByRole('button', { name: 'Add condition' }));
      await user.click(screen.getByRole('button', { name: /Operator 3/ }));
      await user.click(await screen.findByRole('option', { name: 'IpAddress' }));
      await user.type(screen.getByRole('textbox', { name: 'Condition key 3' }), 'aws:SourceIp');
      await user.type(screen.getByRole('textbox', { name: 'Condition value 3' }), '192.168.0.0/16');
    },
    /^Another condition has this operator and key already\./,
  ],
  [
    'the value of a condition is empty',
    (user) => user.clear(screen.getByRole('textbox', { name: 'Condition value 1' })),
    /^Enter a value, or remove the condition\./,
  ],
];
