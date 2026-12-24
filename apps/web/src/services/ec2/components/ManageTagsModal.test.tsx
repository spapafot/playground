import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
} from '../../../test/test-utils';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { renderWithProviders } from './ec2-component-test-utils';
import { ManageTagsModal } from './ManageTagsModal';

const VOLUME_ID = 'vol-0abc';
const TAGS_PATH = `/api/ec2/tags/${VOLUME_ID}`;

function renderModal(onDismiss = vi.fn(), reservedTags: Ec2Tag[] = []) {
  renderWithProviders(
    <ManageTagsModal
      resourceId={VOLUME_ID}
      tags={[...reservedTags, { key: 'Name', value: 'data' }]}
      invalidates={['volumes']}
      onDismiss={onDismiss}
    />,
  );
  return onDismiss;
}

describe('ManageTagsModal', () => {
  it('should save the edited tag set and close', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [`PUT ${TAGS_PATH}`]: { status: 204 } });
    const onDismiss = renderModal();
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    const keyInputs = screen.getAllByPlaceholderText('Enter key');
    fireEvent.change(keyInputs[1] as HTMLElement, { target: { value: ' stage ' } });
    const valueInputs = screen.getAllByPlaceholderText('Enter value');
    fireEvent.change(valueInputs[1] as HTMLElement, { target: { value: 'dev' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() => expect(onDismiss).toHaveBeenCalled());
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_PATH)).toEqual([
      {
        loaded: [{ key: 'Name', value: 'data' }],
        tags: [
          { key: 'Name', value: 'data' },
          { key: 'stage', value: 'dev' },
        ],
      },
    ]);
  });

  it('should show the tags of AWS read-only and leave them out of the save', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [`PUT ${TAGS_PATH}`]: { status: 204 } });
    const templateTag = { key: 'aws:ec2launchtemplate:id', value: 'lt-0abc' };
    const onDismiss = renderModal(vi.fn(), [templateTag]);
    expect(screen.getByText(templateTag.key)).toBeInTheDocument();
    expect(screen.getByText(templateTag.value)).toBeInTheDocument();
    expect(screen.getAllByPlaceholderText('Enter key')).toHaveLength(1);

    // Act
    const [value] = screen.getAllByPlaceholderText('Enter value');
    fireEvent.change(value as HTMLElement, { target: { value: 'logs' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() => expect(onDismiss).toHaveBeenCalled());
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_PATH)).toEqual([
      { loaded: [{ key: 'Name', value: 'data' }], tags: [{ key: 'Name', value: 'logs' }] },
    ]);
  });

  it('should show key errors after the first save and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderModal();
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Enter a tag key.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_PATH)).toHaveLength(0);
  });

  it('should show why a save was refused and keep the edited tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = `The tags of ${VOLUME_ID} changed since you opened this page.`;
    mockApi({
      [`PUT ${TAGS_PATH}`]: { status: 409, body: errorBody('ChangedSinceOpened', message) },
    });
    const onDismiss = renderModal();
    const value = screen.getByPlaceholderText('Enter value');
    fireEvent.change(value, { target: { value: 'logs' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await expectErrorInDialog('Manage tags', { header: 'Failed to save tags', message });
    expect(value).toHaveValue('logs');
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
