import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ecrPaths } from '../ecr-paths';
import { createRepository, digestOf, repositoryApiUrl } from '../ecr-test-data';

const NAME = 'team/app';
const POLICY_API_PATH = repositoryApiUrl(NAME, '/lifecycle-policy');
const UNTAGGED_RULE = {
  rulePriority: 1,
  description: 'Untagged builds',
  selection: {
    tagStatus: 'untagged',
    countType: 'sinceImagePushed',
    countUnit: 'days',
    countNumber: 14,
  },
  action: { type: 'expire' },
};
const COUNT_RULE = {
  rulePriority: 2,
  selection: { tagStatus: 'any', countType: 'imageCountMoreThan', countNumber: 5 },
  action: { type: 'expire' },
};

function routes(
  rules: unknown[] | null,
  extra: Parameters<typeof mockApi>[0] = {},
): Parameters<typeof mockApi>[0] {
  return {
    [repositoryApiUrl(NAME)]: { body: { repository: createRepository(NAME) } },
    [POLICY_API_PATH]: { body: { policy: rules && JSON.stringify({ rules }) } },
    [`PUT ${POLICY_API_PATH}`]: { status: 204 },
    [`DELETE ${POLICY_API_PATH}`]: { status: 204 },
    [`POST ${POLICY_API_PATH}/preview`]: { status: 204 },
    ...extra,
  };
}

function openTab(): void {
  renderApp(ecrPaths.repository(NAME, 'lifecycle'));
}

function savedRules(fetchMock: ReturnType<typeof mockApi>): unknown[] {
  return getRequestBodies(fetchMock, 'PUT', POLICY_API_PATH).map((body) => {
    const { policy } = body as { policy: string };
    return (JSON.parse(policy) as { rules: unknown }).rules;
  });
}

describe('LifecyclePolicyTab', () => {
  it('should list the rules of the policy', async () => {
    // Arrange
    mockApi(routes([UNTAGGED_RULE, COUNT_RULE]));

    // Act
    openTab();

    // Assert
    const row = (await screen.findByText('Untagged builds')).closest('tr');
    if (!row) throw new Error('No rule row');
    expect(within(row).getByText('Untagged')).toBeInTheDocument();
    expect(within(row).getByText('14 days since pushed')).toBeInTheDocument();
    expect(within(row).getByText('Expire')).toBeInTheDocument();
    expect(screen.getByText('More than 5')).toBeInTheDocument();
    expect(
      screen.getByText(/does not run them, so no image expires or is archived/),
    ).toBeInTheDocument();
  });

  it('should create the first rule after checking the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes(null));
    openTab();
    await screen.findByText('No lifecycle policy');

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Create rule' })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Create lifecycle rule' });
    const days = within(dialog).getByRole('spinbutton', { name: 'Days' });
    await user.clear(days);
    await user.click(within(dialog).getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(
      await within(dialog).findByText('Enter a whole number of 1 or more.'),
    ).toBeInTheDocument();
    expect(savedRules(fetchMock)).toHaveLength(0);

    // Act
    await user.type(days, '30');
    await user.click(within(dialog).getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Lifecycle rule 1 was created.')).toBeInTheDocument();
    expect(savedRules(fetchMock)).toEqual([
      [
        {
          rulePriority: 1,
          selection: { ...UNTAGGED_RULE.selection, countNumber: 30 },
          action: { type: 'expire' },
        },
      ],
    ]);
  });

  it('should save an edited rule together with the others', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes([UNTAGGED_RULE, COUNT_RULE]));
    openTab();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select rule 1' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit lifecycle rule' });
    const description = within(dialog).getByRole('textbox', {
      name: 'Rule description - optional',
    });
    expect(description).toHaveValue('Untagged builds');
    await user.clear(description);
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Lifecycle rule 1 was updated.')).toBeInTheDocument();
    const { rulePriority, selection, action } = UNTAGGED_RULE;
    expect(savedRules(fetchMock)).toEqual([[{ rulePriority, selection, action }, COUNT_RULE]]);
  });

  it('should create a rule that archives images', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes(null));
    openTab();
    await screen.findByText('No lifecycle policy');
    await user.click(screen.getAllByRole('button', { name: 'Create rule' })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Create lifecycle rule' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: /^Rule action/ }));
    await user.click(await screen.findByRole('option', { name: 'Archive' }));
    expect(
      within(dialog).getByText('Selected images that are older are archived.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Lifecycle rule 1 was created.')).toBeInTheDocument();
    expect(savedRules(fetchMock)).toEqual([
      [
        {
          rulePriority: 1,
          selection: UNTAGGED_RULE.selection,
          action: { type: 'transition', targetStorageClass: 'archive' },
        },
      ],
    ]);
  });

  it('should keep the archive action of a rule that is edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const archiveRule = {
      ...COUNT_RULE,
      action: { type: 'transition', targetStorageClass: 'archive' },
    };
    const fetchMock = mockApi(routes([archiveRule]));
    openTab();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select rule 2' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit lifecycle rule' });
    expect(within(dialog).getByText(/and the others are archived\./)).toBeInTheDocument();
    const count = within(dialog).getByRole('spinbutton', { name: 'Image count' });
    await user.clear(count);
    await user.type(count, '9');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Lifecycle rule 2 was updated.')).toBeInTheDocument();
    expect(savedRules(fetchMock)).toEqual([
      [{ ...archiveRule, selection: { ...COUNT_RULE.selection, countNumber: 9 } }],
    ]);
  });

  it('should delete one rule and keep the policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes([UNTAGGED_RULE, COUNT_RULE]));
    openTab();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select rule 1' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lifecycle rule' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Lifecycle rule 1 was deleted.')).toBeInTheDocument();
    expect(savedRules(fetchMock)).toEqual([[COUNT_RULE]]);
  });

  it('should delete the policy with its last rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes([COUNT_RULE]));
    openTab();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select rule 2' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lifecycle rule' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Lifecycle rule 2 was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', POLICY_API_PATH)).toHaveLength(1);
    expect(savedRules(fetchMock)).toHaveLength(0);
  });

  describe('when the policy changed since the page loaded it', () => {
    const ELSEWHERE_RULE = { ...COUNT_RULE, rulePriority: 9 };

    /** The first change is refused, and the page then reads the new policy. */
    function changedElsewhere(before: unknown[], after: unknown[]) {
      let hasChanged = false;
      const answerChange = () => {
        if (hasChanged) return { status: 204 };
        hasChanged = true;
        return {
          status: 409,
          body: errorBody('ChangedSinceOpened', 'It changed since you opened this page.'),
        };
      };
      return mockApi(
        routes(null, {
          [POLICY_API_PATH]: () => ({
            body: { policy: JSON.stringify({ rules: hasChanged ? after : before }) },
          }),
          [`PUT ${POLICY_API_PATH}`]: answerChange,
          [`DELETE ${POLICY_API_PATH}`]: answerChange,
        }),
      );
    }

    async function describeRule(user: ReturnType<typeof userEvent.setup>, description: string) {
      openTab();
      await user.click(await screen.findByRole('radio', { name: 'Select rule 1' }));
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit lifecycle rule' });
      const field = within(dialog).getByRole('textbox', { name: 'Rule description - optional' });
      await user.clear(field);
      await user.type(field, description);
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await within(dialog).findByText('The lifecycle policy changed since you opened this page');
      return dialog;
    }

    it('should save the edit into the new policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = changedElsewhere([UNTAGGED_RULE], [UNTAGGED_RULE, ELSEWHERE_RULE]);
      const dialog = await describeRule(user, 'Mine');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('Lifecycle rule 1 was updated.');
      expect(savedRules(fetchMock)[1]).toEqual([
        { ...UNTAGGED_RULE, description: 'Mine' },
        ELSEWHERE_RULE,
      ]);
      const [, secondSave] = getRequestBodies(fetchMock, 'PUT', POLICY_API_PATH);
      expect(secondSave).toMatchObject({
        loaded: JSON.stringify({ rules: [UNTAGGED_RULE, ELSEWHERE_RULE] }),
      });
    });

    it('should say when the edited rule itself is gone or another one', async () => {
      // Arrange
      const user = userEvent.setup();
      changedElsewhere([UNTAGGED_RULE], [{ ...UNTAGGED_RULE, description: 'Theirs' }]);

      // Act
      const dialog = await describeRule(user, 'Mine');

      // Assert
      expect(within(dialog).getByText(/Rule 1 changed too/)).toBeInTheDocument();
    });

    it('should delete nothing and show the new policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = changedElsewhere([UNTAGGED_RULE], [UNTAGGED_RULE, ELSEWHERE_RULE]);
      openTab();
      await user.click(await screen.findByRole('radio', { name: 'Select rule 1' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete lifecycle rule' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Failed to delete lifecycle rule')).toBeInTheDocument();
      expect(await screen.findByRole('radio', { name: 'Select rule 9' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', POLICY_API_PATH)).toEqual([
        { loaded: JSON.stringify({ rules: [UNTAGGED_RULE] }) },
      ]);
    });

    it('should keep the typed JSON and show the stored policy', async () => {
      // Arrange
      const user = userEvent.setup();
      changedElsewhere([UNTAGGED_RULE], [ELSEWHERE_RULE]);
      openTab();
      await screen.findByText('Untagged builds');
      await user.click(screen.getByRole('button', { name: 'Edit JSON' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit lifecycle policy JSON' });
      const typed = JSON.stringify({ rules: [COUNT_RULE] });
      fireEvent.change(within(dialog).getByLabelText('Lifecycle policy'), {
        target: { value: typed },
      });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await within(dialog).findByText('The lifecycle policy changed since you opened this page');
      expect(within(dialog).getByLabelText('Lifecycle policy')).toHaveValue(typed);
      expect(within(dialog).getByLabelText('Stored lifecycle policy')).toHaveTextContent(
        '"rulePriority": 9',
      );
    });
  });

  it('should check the JSON and show why ECR refuses it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      routes([COUNT_RULE], {
        [`PUT ${POLICY_API_PATH}`]: {
          status: 400,
          body: errorBody('InvalidParameterException', 'Duplicate priority in multiple rules'),
        },
      }),
    );
    openTab();

    // Act
    await screen.findByText('More than 5');
    await user.click(screen.getByRole('button', { name: 'Edit JSON' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit lifecycle policy JSON' });
    const editor = within(dialog).getByLabelText('Lifecycle policy');
    fireEvent.change(editor, { target: { value: '{"rules":[]}' } });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await within(dialog).findByText('The policy needs at least one rule in "rules".'),
    ).toBeInTheDocument();

    // Act
    fireEvent.change(editor, { target: { value: JSON.stringify({ rules: [COUNT_RULE] }) } });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Failed to save lifecycle policy')).toBeInTheDocument();
    expect(screen.getByText('Duplicate priority in multiple rules')).toBeInTheDocument();
  });

  it('should preview the images that the policy selects', async () => {
    // Arrange
    const user = userEvent.setup();
    const image = {
      digest: digestOf('d'),
      tags: ['v1'],
      pushedAt: '2026-11-20T15:03:43.481Z',
      action: 'EXPIRE',
      rulePriority: 2,
    };
    mockApi(
      routes([COUNT_RULE], {
        [`${POLICY_API_PATH}/preview`]: {
          body: { preview: { status: 'COMPLETE', images: [image] } },
        },
      }),
    );
    openTab();
    await screen.findByText('More than 5');

    // Act
    await user.click(screen.getByRole('button', { name: 'Preview' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'v1' })).toHaveAttribute(
      'href',
      ecrPaths.image(NAME, image.digest),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: /^Images matching lifecycle rules/ }),
      ).toHaveTextContent('(1)'),
    );
    expect(screen.queryByText(/any of a rule's prefixes or patterns/)).not.toBeInTheDocument();
  });

  it('should say at the preview how a rule with two prefixes selects images', async () => {
    // Arrange
    const user = userEvent.setup();
    const selection = { ...COUNT_RULE.selection, tagStatus: 'tagged', tagPrefixList: ['a', 'b'] };
    mockApi(
      routes([{ ...COUNT_RULE, selection }], {
        [`${POLICY_API_PATH}/preview`]: { body: { preview: { status: 'COMPLETE', images: [] } } },
      }),
    );
    openTab();
    await screen.findByText('More than 5');

    // Act
    await user.click(screen.getByRole('button', { name: 'Preview' }));

    // Assert
    expect(await screen.findByText(/any of a rule's prefixes or patterns/)).toBeInTheDocument();
  });
});
