import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventBusSummary,
  createQueueOption,
  createRuleDetail,
  createSqsTarget,
  EVENTBRIDGE_API_PATH,
  ruleApiPath,
} from '../eventbridge-test-data';

const RULE_API_PATH = ruleApiPath('orders-bus', 'order-created');
const EDIT_RULE_PATH = '/eventbridge/rules/orders-bus/order-created/edit';
const STEP_COUNT = 5;
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';

const rule = createRuleDetail({
  eventBusName: 'orders-bus',
  description: 'New orders',
  tags: { team: 'checkout' },
});

function mockEditApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`${EVENTBRIDGE_API_PATH}/buses`]: {
      body: {
        eventBuses: [createEventBusSummary(), createEventBusSummary({ name: 'orders-bus' })],
      },
    },
    '/api/sqs/queues': { body: { queues: [createQueueOption('orders')] } },
    [RULE_API_PATH]: { body: { rule } },
    ...extraRoutes,
  });
}

describe('EditRulePage', () => {
  it('should prefill the rule and lock its name and event bus', async () => {
    // Arrange
    mockEditApi();

    // Act
    renderApp(EDIT_RULE_PATH);

    // Assert
    const nameInput = await screen.findByPlaceholderText('Enter rule name');
    expect(nameInput).toHaveValue('order-created');
    expect(nameInput).toBeDisabled();
    expect(screen.getByDisplayValue('New orders')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /orders-bus/ })).toBeDisabled();
  });

  it('should open at the targets step when the step query asks for it', async () => {
    // Arrange
    mockEditApi();

    // Act
    renderApp(`${EDIT_RULE_PATH}?step=3`);

    // Assert
    expect(await screen.findByRole('button', { name: /Target type 1/ })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'SQS queue' })).toHaveValue(QUEUE_ARN);
  });

  it('should send the edited rule with the one it was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi({
      [`PUT ${RULE_API_PATH}`]: { body: { arn: rule.arn } },
    });
    renderApp(EDIT_RULE_PATH);
    const description = await screen.findByDisplayValue('New orders');
    await user.clear(description);
    await user.type(description, 'Paid orders');

    // Act
    for (let step = 1; step < STEP_COUNT; step += 1) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    await user.click(await screen.findByRole('button', { name: 'Update rule' }));

    // Assert
    const loaded = {
      description: 'New orders',
      state: 'ENABLED',
      eventPattern: '{"source":["my.application"]}',
      targets: [
        {
          id: 'Target1',
          arn: QUEUE_ARN,
          maximumRetryAttempts: 185,
          maximumEventAgeInSeconds: 86_400,
        },
      ],
      tags: { team: 'checkout' },
    };
    expect(
      await screen.findByText('Rule order-created was updated successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RULE_API_PATH)).toEqual([
      { ...loaded, description: 'Paid orders', loaded },
    ]);
  });

  it('should send nothing for an unchanged rule and keep its AWS tags out of the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const tags = { team: 'checkout', 'aws:cloudformation:stack-name': 'orders' };
    const fetchMock = mockEditApi({ [RULE_API_PATH]: { body: { rule: { ...rule, tags } } } });
    renderApp(`${EDIT_RULE_PATH}?step=4`);
    expect(await screen.findByText(/aws:cloudformation:stack-name/)).toBeInTheDocument();
    expect(screen.getAllByPlaceholderText('Enter key')).toHaveLength(1);

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Update rule' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'order-created' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RULE_API_PATH)).toEqual([]);
  });

  it('should keep the typed pattern and take over the rest when the rule changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const added = createSqsTarget({ id: 'Target2', arn: `${QUEUE_ARN}-two` });
    const after = {
      ...rule,
      eventPattern: '{"source":["elsewhere"]}',
      targets: [...rule.targets, added],
      tags: { ...rule.tags, owner: 'elsewhere' },
    };
    const fetchMock = mockEditApi(
      changedElsewhere({
        read: RULE_API_PATH,
        save: `PUT ${RULE_API_PATH}`,
        before: { rule },
        after: { rule: after },
        saved: { status: 200, body: { arn: rule.arn } },
      }),
    );
    renderApp(`${EDIT_RULE_PATH}?step=2`);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Event pattern' }), {
      target: { value: '{"source":["mine"]}' },
    });
    for (let step = 2; step < STEP_COUNT; step += 1) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    await user.click(await screen.findByRole('button', { name: 'Update rule' }));
    await screen.findByText('The rule changed since you opened this page');

    // Act
    await user.click(screen.getByRole('button', { name: 'Update rule' }));

    // Assert
    await screen.findByText('Rule order-created was updated successfully.');
    const [first, second] = getRequestBodies(fetchMock, 'PUT', RULE_API_PATH) as Array<
      Record<string, unknown>
    >;
    const delivery = { maximumRetryAttempts: 185, maximumEventAgeInSeconds: 86_400 };
    const loaded = {
      description: 'New orders',
      state: 'ENABLED',
      eventPattern: after.eventPattern,
      targets: [
        { id: 'Target1', arn: QUEUE_ARN, ...delivery },
        { id: 'Target2', arn: added.arn, ...delivery },
      ],
      tags: after.tags,
    };
    expect(first).toMatchObject({ eventPattern: '{"source":["mine"]}', tags: rule.tags });
    expect(second).toEqual({ ...loaded, eventPattern: '{"source":["mine"]}', loaded });
  });

  describe('when a target changed elsewhere', () => {
    const NEW_QUEUE_ARN = `${QUEUE_ARN}-new`;
    const DEAD_LETTER_ARN = `${QUEUE_ARN}-failed`;
    const delivery = { maximumRetryAttempts: 185, maximumEventAgeInSeconds: 86_400 };

    /** Opens the target step, picks another queue, and saves for the first time. */
    async function saveOtherQueue(
      user: ReturnType<typeof userEvent.setup>,
      targets: ReturnType<typeof createSqsTarget>[],
    ) {
      const fetchMock = mockEditApi(
        changedElsewhere({
          read: RULE_API_PATH,
          save: `PUT ${RULE_API_PATH}`,
          before: { rule },
          after: { rule: { ...rule, targets } },
          saved: { status: 200, body: { arn: rule.arn } },
        }),
      );
      renderApp(`${EDIT_RULE_PATH}?step=3`);
      fireEvent.change(await screen.findByRole('combobox', { name: 'SQS queue' }), {
        target: { value: NEW_QUEUE_ARN },
      });
      await user.click(screen.getByRole('button', { name: 'Next' }));
      await user.click(screen.getByRole('button', { name: 'Next' }));
      await user.click(await screen.findByRole('button', { name: 'Update rule' }));
      await screen.findByText('The rule changed since you opened this page');
      return fetchMock;
    }

    async function secondTargets(
      user: ReturnType<typeof userEvent.setup>,
      fetchMock: ReturnType<typeof mockApi>,
    ): Promise<unknown> {
      await user.click(screen.getByRole('button', { name: 'Update rule' }));
      await screen.findByText('Rule order-created was updated successfully.');
      const [, second] = getRequestBodies(fetchMock, 'PUT', RULE_API_PATH) as Array<{
        targets: unknown;
      }>;
      return second?.targets;
    }

    it('should give another resource none of the settings that were made for the old one', async () => {
      // Arrange
      const user = userEvent.setup();
      const changed = createSqsTarget({
        maximumRetryAttempts: 3,
        maximumEventAgeInSeconds: 5400,
        deadLetterQueueArn: DEAD_LETTER_ARN,
      });

      // Act
      const fetchMock = await saveOtherQueue(user, [changed]);

      // Assert
      expect(
        screen.getByText(
          `The target ${QUEUE_ARN} was changed. Saving again replaces these stored settings: ` +
            'Maximum age of event: 1 hour 30 minutes; ' +
            `Retry attempts: 3; Dead-letter queue: ${DEAD_LETTER_ARN}.`,
        ),
      ).toBeVisible();
      expect(await secondTargets(user, fetchMock)).toEqual([
        { id: 'Target1', arn: NEW_QUEUE_ARN, ...delivery },
      ]);
    });

    it('should say that the target was removed before it adds it again', async () => {
      // Arrange
      const user = userEvent.setup();

      // Act
      const fetchMock = await saveOtherQueue(user, []);

      // Assert
      expect(
        screen.getByText(`The target ${QUEUE_ARN} was removed. Saving again adds it again.`),
      ).toBeVisible();
      expect(screen.getAllByRole('cell', { name: 'Matched event' })).toHaveLength(1);
      expect(await secondTargets(user, fetchMock)).toEqual([
        { id: 'Target1', arn: NEW_QUEUE_ARN, ...delivery },
      ]);
    });

    it('should name the target that took its place', async () => {
      // Arrange
      const user = userEvent.setup();
      const otherArn = `${QUEUE_ARN}-other`;

      // Act
      await saveOtherQueue(user, [createSqsTarget({ arn: otherArn })]);

      // Assert
      expect(
        screen.getByText(
          `The target ${QUEUE_ARN} was replaced with ${otherArn}. ` +
            `Saving again puts ${NEW_QUEUE_ARN} in its place.`,
        ),
      ).toBeVisible();
    });

    it('should name the added targets and say that there are too many', async () => {
      // Arrange
      const user = userEvent.setup();
      const added = [2, 3, 4, 5, 6].map((number) =>
        createSqsTarget({ id: `Target${number}`, arn: `${QUEUE_ARN}-${number}` }),
      );
      const fetchMock = await saveOtherQueue(user, [...rule.targets, ...added]);
      expect(screen.getByText(`The target ${QUEUE_ARN}-6 was added.`)).toBeVisible();

      // Act
      await user.click(screen.getByRole('button', { name: 'Update rule' }));

      // Assert
      expect(await screen.findByText('A rule can have up to 5 targets')).toBeVisible();
      expect(screen.getByText(/Remove 1 of these 6 targets/)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', RULE_API_PATH)).toHaveLength(1);
    });
  });

  it.each([
    ['no targets', []],
    ['a FIFO queue without a message group', [createSqsTarget({ arn: `${QUEUE_ARN}.fifo` })]],
  ])('should save another setting of a stored rule with %s', async (_case, targets) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi({
      [RULE_API_PATH]: { body: { rule: { ...rule, targets } } },
      [`PUT ${RULE_API_PATH}`]: { body: { arn: rule.arn } },
    });
    renderApp(EDIT_RULE_PATH);
    await user.type(await screen.findByDisplayValue('New orders'), ' only');

    // Act
    for (let step = 1; step < STEP_COUNT; step += 1) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    await user.click(await screen.findByRole('button', { name: 'Update rule' }));

    // Assert
    await screen.findByText('Rule order-created was updated successfully.');
    expect(getRequestBodies(fetchMock, 'PUT', RULE_API_PATH)).toEqual([
      expect.objectContaining({
        description: 'New orders only',
        targets: targets.map(({ id, arn }) => expect.objectContaining({ id, arn }) as unknown),
      }),
    ]);
  });

  it('should show the not-found state for a rule that does not exist', async () => {
    // Arrange
    mockEditApi({
      [RULE_API_PATH]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Rule order-created does not exist.'),
      },
    });

    // Act
    renderApp(EDIT_RULE_PATH);

    // Assert
    expect(await screen.findByText('Rule not found')).toBeInTheDocument();
    expect(
      screen.getByText(/Rule order-created doesn't exist on event bus orders-bus\./),
    ).toBeInTheDocument();
  });
});
