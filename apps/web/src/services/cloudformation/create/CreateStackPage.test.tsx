import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  changeSetDetail,
  changeSetIdOf,
  stackApi,
  stackDetail,
  stackIdOf,
  templateParameter,
  templateSummary,
} from '../cloudformation-test-data';
import type { TemplateSummary } from '../cloudformation-types';

type User = ReturnType<typeof userEvent.setup>;

const CREATE_PATH = '/cloudformation/stacks/create';
const SUMMARY_API = '/api/cloudformation/template-summary';
const STACKS_API = '/api/cloudformation/stacks';
const TEMPLATES_API = '/api/cloudformation/templates';
const TEMPLATE = '# The shop\nResources:\n  Orders:\n    Type: AWS::SQS::Queue\n';
const TEMPLATE_URL = 'https://playground-cf-templates.s3.us-east-1.amazonaws.com/shop.yaml';
const LARGE_TEMPLATE_LENGTH = 51_201;
const TOKEN = expect.stringMatching(/^[0-9a-f-]{36}$/);

function routesFor(summary: TemplateSummary, routes: Parameters<typeof mockApi>[0] = {}) {
  const stack = stackDetail('shop', { status: 'CREATE_IN_PROGRESS' });
  return {
    [`POST ${SUMMARY_API}`]: { body: { summary } },
    [`GET ${STACKS_API}`]: { body: { stacks: [stack] } },
    [`POST ${STACKS_API}`]: { status: 201, body: { stack: { id: stack.id } } },
    [`GET ${stackApi('shop')}`]: { body: { stack } },
    [`GET ${stackApi('shop', '/events')}`]: { body: { events: [], hasOlderEvents: false } },
    [`GET ${stackApi('shop', '/resources')}`]: { body: { resources: [] } },
    'GET /api/cloudformation/service-roles': { body: { roles: [] } },
    'GET /api/sns/topics': { body: { topics: [] } },
    ...routes,
  };
}

function next(user: User): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Next' }));
}

async function uploadTemplate(user: User, text = TEMPLATE): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: /Upload a template file/ }));
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('There is no field for a file');
  await user.upload(input, new File([text], 'shop.yaml'));
}

/** Goes to the review of a stack with the name "shop". */
async function goToReview(user: User): Promise<void> {
  await uploadTemplate(user);
  await next(user);
  await user.type(await screen.findByRole('textbox', { name: 'Stack name' }), 'shop');
  await next(user);
  await screen.findByRole('heading', { level: 1, name: 'Configure stack options' });
  await next(user);
  await screen.findByRole('heading', { name: 'Step 3: Configure stack options' });
}

describe('CreateStackPage', () => {
  it('should ask for a template before anything else', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routesFor(templateSummary()));
    renderApp(CREATE_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Create stack' });

    await next(user);
    expect(screen.getByText('Enter the Amazon S3 URL of a template.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Upload a template file/ }));
    expect(screen.getByText('Choose a template file.')).toBeInTheDocument();

    expect(getRequestBodies(fetchMock, 'POST', SUMMARY_API)).toHaveLength(0);
  });

  it('should send the file unchanged with the parameters and options', async () => {
    const user = userEvent.setup();
    const summary = templateSummary({
      parameters: [
        templateParameter('Stage', { defaultValue: 'dev', allowedValues: ['dev', 'test'] }),
        templateParameter('Capacity', { type: 'Number' }),
        templateParameter('ApiKey', { noEcho: true }),
      ],
      capabilities: ['CAPABILITY_IAM'],
      capabilitiesReason: 'The following resource(s) require capabilities: [AWS::IAM::Role]',
    });
    const fetchMock = mockApi(routesFor(summary));
    renderApp(CREATE_PATH);
    await uploadTemplate(user);
    await next(user);

    await user.type(await screen.findByRole('textbox', { name: 'Stack name' }), 'shop');
    await next(user);
    expect(screen.getAllByText('Enter a value.')).toHaveLength(2);
    await user.type(screen.getByRole('textbox', { name: 'Capacity' }), '3');
    const secret = screen.getByLabelText('ApiKey');
    expect(secret).toHaveAttribute('type', 'password');
    await user.type(secret, 'secret-value');
    await next(user);

    await user.click(await screen.findByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: /^Key/ }), 'team');
    await user.type(screen.getByRole('textbox', { name: /^Value/ }), 'web');
    await user.click(screen.getByRole('radio', { name: /Disable rollback/ }));
    await next(user);
    expect(screen.getByText('Select every checkbox to continue.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /I acknowledge/ }));
    await next(user);

    expect(await screen.findByText('shop.yaml')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('secret-value');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(
      await screen.findByText(`Create initiated for ${stackIdOf('shop')}`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SUMMARY_API)).toEqual([
      { template: { kind: 'body', body: TEMPLATE } },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', STACKS_API)).toEqual([
      {
        name: 'shop',
        template: { kind: 'body', body: TEMPLATE },
        parameters: [
          { key: 'ApiKey', value: 'secret-value' },
          { key: 'Capacity', value: '3' },
          { key: 'Stage', value: 'dev' },
        ],
        tags: { team: 'web' },
        capabilities: ['CAPABILITY_IAM'],
        notificationArns: [],
        rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
        disableRollback: true,
        retainExceptOnCreate: false,
        terminationProtection: false,
        clientRequestToken: TOKEN,
      },
    ]);
    expect(await screen.findByRole('tab', { name: 'Events' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should send the additional settings', async () => {
    const user = userEvent.setup();
    const topicArn = 'arn:aws:sns:us-east-1:000000000000:operations';
    const alarmArn = 'arn:aws:cloudwatch:us-east-1:000000000000:alarm:errors';
    const fetchMock = mockApi(routesFor(templateSummary()));
    renderApp(CREATE_PATH);
    await uploadTemplate(user);
    await next(user);
    await user.type(await screen.findByRole('textbox', { name: 'Stack name' }), 'shop');
    await next(user);

    await user.click(await screen.findByRole('button', { name: /^Stack policy/ }));
    await user.click(screen.getByRole('radio', { name: 'Enter stack policy' }));
    fireEvent.change(await screen.findByLabelText('Stack policy document'), {
      target: { value: '{"Statement":[]}' },
    });
    await user.click(screen.getByRole('button', { name: /^Rollback configuration/ }));
    await user.type(screen.getByRole('textbox', { name: /^Monitoring time/ }), '5');
    await user.type(screen.getByRole('textbox', { name: /^CloudWatch alarm/ }), topicArn);
    await user.click(screen.getByRole('button', { name: /^Stack creation options/ }));
    await user.type(screen.getByRole('textbox', { name: /^Timeout/ }), '30');
    await user.click(screen.getByRole('radio', { name: 'Activated' }));
    await next(user);
    expect(screen.getByText(/is not the ARN of a CloudWatch alarm/)).toBeInTheDocument();
    const alarm = screen.getByRole('textbox', { name: /^CloudWatch alarm/ });
    await user.clear(alarm);
    await user.type(alarm, alarmArn);
    await next(user);
    await user.click(await screen.findByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', STACKS_API)[0]).toMatchObject({
        stackPolicy: '{"Statement":[]}',
        rollbackConfiguration: {
          monitoringTimeInMinutes: 5,
          triggers: [{ arn: alarmArn, type: 'AWS::CloudWatch::Alarm' }],
        },
        timeoutInMinutes: 30,
        terminationProtection: true,
      }),
    );
  });

  it('should keep a closed section of the options open while its error is corrected', async () => {
    const user = userEvent.setup();
    mockApi(routesFor(templateSummary()));
    renderApp(CREATE_PATH);
    await uploadTemplate(user);
    await next(user);
    await user.type(await screen.findByRole('textbox', { name: 'Stack name' }), 'shop');
    await next(user);
    const section = await screen.findByRole('button', { name: /^Stack creation options/ });
    await user.click(section);
    const timeout = screen.getByRole('textbox', { name: /^Timeout/ });
    await user.type(timeout, '0');
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    await next(user);
    expect(section).toHaveAttribute('aria-expanded', 'true');

    await user.type(timeout, '{Backspace}5');
    expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  it('should never show the default of a NoEcho parameter and leave the parameter out', async () => {
    const user = userEvent.setup();
    const summary = templateSummary({
      parameters: [templateParameter('ApiKey', { noEcho: true, hasDefault: true })],
    });
    const fetchMock = mockApi(routesFor(summary));
    renderApp(CREATE_PATH);

    await goToReview(user);
    expect(screen.getByText('Default of the template')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', STACKS_API)[0]).toMatchObject({ parameters: [] }),
    );
  });

  it('should store a large file in Amazon S3 once and say so', async () => {
    const user = userEvent.setup();
    const body = `${TEMPLATE}#${'x'.repeat(LARGE_TEMPLATE_LENGTH)}`;
    const fetchMock = mockApi(
      routesFor(templateSummary(), {
        [`POST ${TEMPLATES_API}`]: {
          status: 201,
          body: { template: { url: TEMPLATE_URL, bucket: 'templates', key: 'shop.yaml' } },
        },
      }),
    );
    renderApp(CREATE_PATH);

    await uploadTemplate(user, body);
    expect(screen.getByText('Playground stores this file in Amazon S3')).toBeInTheDocument();
    await next(user);
    await screen.findByRole('textbox', { name: 'Stack name' });
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByText(`S3 URL: ${TEMPLATE_URL}`)).toBeInTheDocument();
    await next(user);
    await screen.findByRole('textbox', { name: 'Stack name' });

    expect(getRequestBodies(fetchMock, 'POST', TEMPLATES_API)).toEqual([
      { fileName: 'shop.yaml', body },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', SUMMARY_API)).toEqual([
      { template: { kind: 'url', url: TEMPLATE_URL } },
    ]);
  });

  it('should stay at the template that CloudFormation refuses', async () => {
    const user = userEvent.setup();
    const message = 'Template format error: At least one Resources member must be defined.';
    mockApi(
      routesFor(templateSummary(), {
        [`POST ${SUMMARY_API}`]: { status: 400, body: errorBody('ValidationError', message) },
      }),
    );
    renderApp(CREATE_PATH);
    await uploadTemplate(user);

    await next(user);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Create stack' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Amazon S3 URL/ }));
    expect(screen.queryByText(message)).toBeNull();
  });

  it('should keep the review open with the reason of a refusal', async () => {
    const user = userEvent.setup();
    const message = 'Stack [shop] already exists';
    mockApi(
      routesFor(templateSummary(), {
        [`POST ${STACKS_API}`]: { status: 409, body: errorBody('AlreadyExistsException', message) },
      }),
    );
    renderApp(CREATE_PATH);
    await goToReview(user);

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByText('Failed to create shop')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
  });

  it('should create a change set for the new stack instead', async () => {
    const user = userEvent.setup();
    const path = '/api/cloudformation/change-sets';
    const detailPath = stackApi(
      'shop',
      `/change-sets/${encodeURIComponent(changeSetIdOf('first'))}`,
    );
    const fetchMock = mockApi(
      routesFor(templateSummary(), {
        [`POST ${path}`]: {
          status: 201,
          body: { changeSet: { id: changeSetIdOf('first'), stackId: stackIdOf('shop') } },
        },
        [`GET ${detailPath}`]: { body: { changeSet: changeSetDetail('shop', 'first') } },
      }),
    );
    renderApp(CREATE_PATH);
    await goToReview(user);

    await user.click(screen.getByRole('button', { name: 'Create change set' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Create change set' }));
    const name = dialog.getByRole('textbox', { name: 'Change set name' });
    expect((name as HTMLInputElement).value).toMatch(/^shop-/);
    await user.clear(name);
    await user.type(name, 'first');
    await user.click(dialog.getByRole('button', { name: 'Create change set' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'first' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', path)).toEqual([
      expect.objectContaining({
        stackName: 'shop',
        name: 'first',
        template: { kind: 'body', body: TEMPLATE },
        includeNestedStacks: false,
        clientRequestToken: TOKEN,
      }),
    ]);
    expect(getRequestBodies(fetchMock, 'POST', STACKS_API)).toHaveLength(0);
  });
});
