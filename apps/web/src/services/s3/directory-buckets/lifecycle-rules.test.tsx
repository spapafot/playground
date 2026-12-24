import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { DirectoryLifecycleRule } from './lifecycle-rule-form';

const NAME = 'demo--use1-az4--x-s3';
const DETAIL_PATH = `/api/s3/directory-buckets/${NAME}`;
const LIFECYCLE_PATH = `${DETAIL_PATH}/lifecycle`;
const BUCKET = {
  name: NAME,
  arn: `arn:aws:s3express:us-east-1:000000000000:bucket/${NAME}`,
  region: 'us-east-1',
  availabilityZoneId: 'use1-az4',
  creationDate: null,
  encryption: { type: 'AES256', kmsKeyId: null },
  policy: null,
  tags: {},
};
const LOGS_RULE: DirectoryLifecycleRule = {
  id: 'logs',
  isEnabled: true,
  prefix: 'logs/',
  objectSizeGreaterThan: null,
  objectSizeLessThan: null,
  expirationDays: 7,
  abortIncompleteUploadDays: null,
};
const UPLOADS_RULE: DirectoryLifecycleRule = {
  ...LOGS_RULE,
  id: 'uploads',
  prefix: '',
  expirationDays: null,
  abortIncompleteUploadDays: 3,
};

function mockRules(rules: DirectoryLifecycleRule[]) {
  return mockApi({
    [DETAIL_PATH]: { body: { bucket: BUCKET } },
    [LIFECYCLE_PATH]: { body: { rules } },
    [`PUT ${LIFECYCLE_PATH}`]: { status: 204 },
  });
}

describe('Directory bucket lifecycle rules', () => {
  it('should list the rules on the Management tab', async () => {
    mockRules([LOGS_RULE, UPLOADS_RULE]);
    renderApp(`/s3/directory-buckets/${NAME}?tab=management`);

    const row = (await screen.findByRole('rowheader', { name: 'logs' })).closest('tr');
    expect(within(row as HTMLElement).getByText('Prefix logs/')).toBeInTheDocument();
    expect(
      within(row as HTMLElement).getByText('7 days after object creation'),
    ).toBeInTheDocument();
    expect(screen.getByText('Entire bucket')).toBeInTheDocument();
  });

  it('should add a rule for all objects to the existing ones', async () => {
    const user = userEvent.setup();
    const fetchMock = mockRules([LOGS_RULE]);
    renderApp(`/s3/directory-buckets/${NAME}/lifecycle/create`);

    await user.type(await screen.findByRole('textbox', { name: 'Lifecycle rule name' }), 'uploads');
    await user.click(screen.getByRole('radio', { name: 'Apply to all objects in the bucket' }));
    await user.click(screen.getByRole('checkbox', { name: 'Delete incomplete multipart uploads' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Number of days' }), '3');
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', LIFECYCLE_PATH)).toEqual([
        { rules: [LOGS_RULE, UPLOADS_RULE], loaded: [LOGS_RULE] },
      ]);
    });
  });

  it('should not send a rule without an action or with a taken name', async () => {
    const user = userEvent.setup();
    const fetchMock = mockRules([LOGS_RULE]);
    renderApp(`/s3/directory-buckets/${NAME}/lifecycle/create`);

    await user.type(await screen.findByRole('textbox', { name: 'Lifecycle rule name' }), 'logs');
    await user.type(screen.getByRole('textbox', { name: 'Prefix' }), 'tmp/');
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    expect(
      await screen.findByText('Another lifecycle rule of this bucket has this name.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Choose at least one lifecycle rule action.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', LIFECYCLE_PATH)).toEqual([]);
  });

  it('should send an edited rule with the rules as they were loaded', async () => {
    const user = userEvent.setup();
    const fetchMock = mockRules([LOGS_RULE, UPLOADS_RULE]);
    renderApp(`/s3/directory-buckets/${NAME}/lifecycle/logs/edit`);

    const days = await screen.findByRole('spinbutton', { name: 'Days after object creation' });
    await user.clear(days);
    await user.type(days, '30');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', LIFECYCLE_PATH)).toEqual([
        {
          rules: [UPLOADS_RULE, { ...LOGS_RULE, expirationDays: 30 }],
          loaded: [LOGS_RULE, UPLOADS_RULE],
        },
      ]);
    });
  });

  it('should say that nothing was saved when the rule changed elsewhere', async () => {
    const user = userEvent.setup();
    mockApi({
      [DETAIL_PATH]: { body: { bucket: BUCKET } },
      ...changedElsewhere({
        read: `GET ${LIFECYCLE_PATH}`,
        save: `PUT ${LIFECYCLE_PATH}`,
        before: { rules: [LOGS_RULE] },
        after: { rules: [{ ...LOGS_RULE, expirationDays: 90 }] },
      }),
    });
    renderApp(`/s3/directory-buckets/${NAME}?tab=management`);
    await user.click(await screen.findByRole('radio', { name: 'Select logs' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    await user.click(await screen.findByRole('menuitem', { name: 'Disable' }));

    expect(
      await screen.findByText('Lifecycle rule "logs" changed since you opened this page'),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Nothing was saved\./)).toBeInTheDocument();
    expect(await screen.findByText('90 days after object creation')).toBeInTheDocument();
  });

  it('should keep the focus on the Actions menu while a rule is saved', async () => {
    const user = userEvent.setup();
    mockApi({
      [DETAIL_PATH]: { body: { bucket: BUCKET } },
      [LIFECYCLE_PATH]: { body: { rules: [LOGS_RULE] } },
      [`PUT ${LIFECYCLE_PATH}`]: () => new Promise(() => {}),
    });
    renderApp(`/s3/directory-buckets/${NAME}?tab=management`);
    await user.click(await screen.findByRole('radio', { name: 'Select logs' }));
    const actions = screen.getByRole('button', { name: 'Actions' });
    await user.click(actions);

    await user.click(await screen.findByRole('menuitem', { name: 'Disable' }));

    await waitFor(() => expect(actions).toHaveAttribute('aria-disabled', 'true'));
    expect(actions).toBeEnabled();
    expect(actions).toHaveFocus();
  });

  it('should disable the selected rule and delete it after the confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = mockRules([LOGS_RULE, UPLOADS_RULE]);
    renderApp(`/s3/directory-buckets/${NAME}?tab=management`);

    await user.click(await screen.findByRole('radio', { name: 'Select logs' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Disable' }));
    // The bucket's own Delete button comes first in the header
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1) as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'logs');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', LIFECYCLE_PATH)).toEqual([
        {
          rules: [{ ...LOGS_RULE, isEnabled: false }, UPLOADS_RULE],
          loaded: [LOGS_RULE, UPLOADS_RULE],
        },
        { rules: [UPLOADS_RULE], loaded: [LOGS_RULE, UPLOADS_RULE] },
      ]);
    });
  });
});
