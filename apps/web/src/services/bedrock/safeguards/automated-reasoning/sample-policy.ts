import type { CreatePolicyInput, StartBuildInput } from '../safeguards-types';
import { encodeUtf8Base64 } from './policy-form';

const SAMPLE_NAME = 'Sample remote work policy';
const SAMPLE_DOCUMENT_NAME = 'remote-work-policy.txt';

/** Playground's own text; the console's sample was not captured. */
const SAMPLE_DOCUMENT = `Remote work policy

1. An employee may work remotely after 3 months of employment.
2. A contractor may not work remotely.
3. Working remotely on more than 3 days a week needs the approval of a manager.
`;

/** The rules of the text above, as the emulator reads no document. */
const SAMPLE_DEFINITION: NonNullable<CreatePolicyInput['policyDefinition']> = {
  version: '1.0',
  types: [
    {
      name: 'WorkerType',
      description: 'How the person works for the company.',
      values: [
        { value: 'EMPLOYEE', description: 'Has an employment contract with the company.' },
        { value: 'CONTRACTOR', description: 'Works for the company under a service contract.' },
      ],
    },
  ],
  variables: [
    {
      name: 'workerType',
      type: 'WorkerType',
      description: 'Whether the person is an employee or a contractor.',
    },
    {
      name: 'monthsEmployed',
      type: 'INT',
      description: 'The number of full months since the person started. One year is 12.',
    },
    {
      name: 'mayWorkRemotely',
      type: 'BOOL',
      description: 'Whether the person is allowed to work from outside the office.',
    },
    {
      name: 'remoteDaysPerWeek',
      type: 'INT',
      description: 'The number of days in a week on which the person works remotely.',
    },
    {
      name: 'needsManagerApproval',
      type: 'BOOL',
      description: 'Whether a manager has to approve the remote work.',
    },
  ],
  rules: [
    {
      id: 'REMOTEWORK01',
      expression: '(=> (and (= workerType EMPLOYEE) (>= monthsEmployed 3)) mayWorkRemotely)',
      alternateExpression:
        'If the person is an employee and has been employed for at least 3 months, then the person may work remotely.',
    },
    {
      id: 'REMOTEWORK02',
      expression: '(=> (= workerType CONTRACTOR) (not mayWorkRemotely))',
      alternateExpression: 'If the person is a contractor, then the person may not work remotely.',
    },
    {
      id: 'REMOTEWORK03',
      expression: '(=> (and mayWorkRemotely (> remoteDaysPerWeek 3)) needsManagerApproval)',
      alternateExpression:
        'If the person may work remotely and does so on more than 3 days a week, then a manager has to approve it.',
    },
  ],
};

/** "Sample remote work policy", or with the first number that makes the name free. */
export function sampleName(takenNames: readonly string[]): string {
  const taken = new Set(takenNames);
  let name = SAMPLE_NAME;
  for (let number = 2; taken.has(name); number += 1) name = `${SAMPLE_NAME} ${number}`;
  return name;
}

export function samplePolicy(takenNames: readonly string[]): CreatePolicyInput {
  return {
    name: sampleName(takenNames),
    description: 'A small policy to try Automated Reasoning with.',
    policyDefinition: SAMPLE_DEFINITION,
  };
}

export function sampleBuild(): StartBuildInput {
  return {
    type: 'INGEST_CONTENT',
    document: {
      name: SAMPLE_DOCUMENT_NAME,
      contentType: 'txt',
      contentBase64: encodeUtf8Base64(SAMPLE_DOCUMENT),
      description: 'A numbered list. Each number is one rule.',
    },
  };
}
