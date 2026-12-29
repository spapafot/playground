import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  CERTIFICATES_URL,
  certificateUrl,
  createCertificateDetail,
  createCertificateSummary,
  FIRST_ID,
  LOAD_BALANCER_ARN,
  SECOND_ID,
} from '../acm-test-data';
import type { CertificateSummary } from '../acm-types';

const LIST_PATH = '/acm/certificates';

const issued = createCertificateSummary();
const imported = createCertificateSummary({
  id: SECOND_ID,
  domainName: '*.shop.example.org',
  type: 'IMPORTED',
  status: 'EXPIRED',
  renewalEligibility: 'INELIGIBLE',
  keyAlgorithm: 'EC-prime256v1',
});

function listOf(...certificates: CertificateSummary[]) {
  return { [`GET ${CERTIFICATES_URL}`]: { body: { certificates } } };
}

function rowOf(certificateId: string): HTMLElement {
  const row = screen.getByRole('link', { name: certificateId }).closest('tr');
  if (!row) throw new Error(`No table row for ${certificateId}`);
  return row;
}

async function selectAndOpenDelete(user: ReturnType<typeof userEvent.setup>, names: RegExp[]) {
  for (const name of names) await user.click(await screen.findByRole('checkbox', { name }));
  await user.click(screen.getByRole('button', { name: 'More actions' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
  return screen.findByRole('dialog', { name: 'Delete selected certificates?' });
}

describe('CertificatesPage', () => {
  it('should offer to request a certificate when there is none', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(listOf());
    renderApp(LIST_PATH);
    expect(await screen.findByText('No certificates')).toBeInTheDocument();

    // Act
    const table = within(screen.getByRole('grid', { name: 'Certificates' }));
    await user.click(table.getByRole('link', { name: 'Request certificate' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Request public certificate' }),
    ).toBeInTheDocument();
  });

  it('should show every column in the words of the console', async () => {
    // Arrange
    mockApi(listOf({ ...issued, isInUse: true }, imported));

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: FIRST_ID })).toHaveAttribute(
      'href',
      `/acm/certificates/${FIRST_ID}`,
    );
    const first = within(rowOf(FIRST_ID));
    for (const text of ['www.example.net', 'Amazon Issued', 'Issued', 'Yes', 'Eligible']) {
      expect(first.getByText(text)).toBeInTheDocument();
    }
    expect(first.getByText('RSA 2048')).toBeInTheDocument();
    const second = within(rowOf(SECOND_ID));
    for (const text of ['Imported', 'Expired', 'No', 'Ineligible', 'ECDSA P 256']) {
      expect(second.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { level: 1, name: /Certificates/ })).toHaveTextContent(
      '(2)',
    );
    expect(screen.getByText(/^Last updated/)).toBeInTheDocument();
  });

  it('should show a dash for a certificate without a common name', async () => {
    // Arrange
    mockApi(listOf({ ...issued, domainName: '' }));

    // Act
    renderApp(LIST_PATH);

    // Assert
    await screen.findByRole('link', { name: FIRST_ID });
    expect(within(rowOf(FIRST_ID)).getByText('-')).toBeInTheDocument();
  });

  it('should find certificates by typed text', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(listOf(issued, imported));
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: FIRST_ID });

    // Act
    await user.type(screen.getByPlaceholderText('Search certificates'), 'shop');
    await user.click(await screen.findByRole('option', { name: 'Use: "shop"' }));

    // Assert
    await waitFor(() => expect(screen.queryByRole('link', { name: FIRST_ID })).toBeNull());
    expect(screen.getByRole('link', { name: SECOND_ID })).toBeInTheDocument();
  });

  it('should show why the list could not be loaded and load it again', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDown = true;
    mockApi({
      [`GET ${CERTIFICATES_URL}`]: () =>
        isDown
          ? { status: 500, body: errorBody('InternalFailure', 'The emulator broke.') }
          : { body: { certificates: [issued] } },
    });
    renderApp(LIST_PATH);
    expect(await screen.findByText('The emulator broke.')).toBeInTheDocument();
    expect(screen.queryByText('No certificates')).toBeNull();
    isDown = false;

    // Act
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Assert
    expect(await screen.findByRole('link', { name: FIRST_ID })).toBeInTheDocument();
  });

  it('should offer to reimport only one imported certificate', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(listOf(issued, imported));
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('checkbox', { name: /www\.example\.net/ }));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(await screen.findByRole('menuitem', { name: /Reimport certificate/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');

    // Act
    await user.click(screen.getByRole('checkbox', { name: /www\.example\.net/ }));
    await user.click(screen.getByRole('checkbox', { name: /shop\.example\.org/ }));
    await user.click(screen.getByRole('button', { name: 'More actions' }));

    // Assert
    expect(await screen.findByRole('menuitem', { name: 'Reimport certificate' })).toHaveAttribute(
      'href',
      `/acm/certificates/${SECOND_ID}/import`,
    );
  });

  describe('deleting certificates', () => {
    it('should delete the selected ones after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let certificates = [issued, imported];
      const fetchMock = mockApi({
        [`GET ${CERTIFICATES_URL}`]: () => ({ body: { certificates } }),
        [`DELETE ${certificateUrl(FIRST_ID)}`]: () => {
          certificates = [];
          return { status: 204 };
        },
        [`DELETE ${certificateUrl(SECOND_ID)}`]: { status: 204 },
        '/api/services': lateRoute({ body: { services: [] } }),
      });
      renderApp(LIST_PATH);
      const dialog = within(
        await selectAndOpenDelete(user, [/www\.example\.net/, /shop\.example\.org/]),
      );
      expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      await user.type(dialog.getByPlaceholderText('delete'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('2 certificates were deleted.')).toBeInTheDocument();
      expect(await screen.findByText('No certificates')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', certificateUrl(FIRST_ID))).toHaveLength(1);
      expect(getRequestBodies(fetchMock, 'DELETE', certificateUrl(SECOND_ID))).toHaveLength(1);
    });

    it('should name what uses a certificate instead of deleting it', async () => {
      // Arrange
      const user = userEvent.setup();
      const users = [LOAD_BALANCER_ARN, 'arn:aws:cloudfront::000000000000:distribution/ABC'];
      mockApi({
        ...listOf({ ...issued, isInUse: true }, imported),
        [certificateUrl(FIRST_ID)]: {
          body: { certificate: createCertificateDetail({ inUseBy: users }) },
        },
      });
      renderApp(LIST_PATH);

      // Act
      const dialog = within(
        await selectAndOpenDelete(user, [/www\.example\.net/, /shop\.example\.org/]),
      );

      // Assert
      expect(
        await dialog.findByText(/1 of the 2 selected certificates to delete is in use/),
      ).toBeInTheDocument();
      expect(dialog.getByRole('link', { name: LOAD_BALANCER_ARN })).toHaveAttribute(
        'href',
        '/ec2/load-balancers/shop',
      );
      expect(dialog.getByText(users[1] ?? '')).toBeInTheDocument();
      expect(dialog.queryByPlaceholderText('delete')).toBeNull();
      expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();
    });

    it('should let go of a certificate that nothing uses any more', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...listOf({ ...issued, isInUse: true }),
        [certificateUrl(FIRST_ID)]: { body: { certificate: createCertificateDetail() } },
      });
      renderApp(LIST_PATH);

      // Act
      const dialog = await selectAndOpenDelete(user, [/www\.example\.net/]);

      // Assert
      expect(dialog).toBeInTheDocument();
      expect(await screen.findByPlaceholderText('delete')).toBeInTheDocument();
    });

    it('should stay open until every deletion has its answer', async () => {
      // Arrange
      const user = userEvent.setup();
      let refuse: () => void = () => undefined;
      mockApi({
        ...listOf(issued, imported),
        [certificateUrl(FIRST_ID)]: { body: { certificate: createCertificateDetail() } },
        [`DELETE ${certificateUrl(FIRST_ID)}`]: async () => {
          await new Promise<void>((resolve) => {
            refuse = resolve;
          });
          return { status: 400, body: errorBody('ThrottlingException', 'Slow down.') };
        },
        [`DELETE ${certificateUrl(SECOND_ID)}`]: { status: 204 },
      });
      renderApp(LIST_PATH);
      const dialog = within(
        await selectAndOpenDelete(user, [/www\.example\.net/, /shop\.example\.org/]),
      );
      await user.type(dialog.getByPlaceholderText('delete'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Cancel' }));
      refuse();

      // Assert
      expect(await screen.findByText(`Certificate ${SECOND_ID} was deleted.`)).toBeInTheDocument();
      expect(await dialog.findByText('Slow down.')).toBeInTheDocument();
    });

    it('should keep the certificates that could not be deleted in the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      let certificates = [issued, imported];
      mockApi({
        [`GET ${CERTIFICATES_URL}`]: () => ({ body: { certificates } }),
        [certificateUrl(FIRST_ID)]: { body: { certificate: createCertificateDetail() } },
        [`DELETE ${certificateUrl(FIRST_ID)}`]: {
          status: 400,
          body: errorBody('ThrottlingException', 'Slow down.'),
        },
        [`DELETE ${certificateUrl(SECOND_ID)}`]: () => {
          certificates = [issued];
          return { status: 204 };
        },
      });
      renderApp(LIST_PATH);
      const dialog = await selectAndOpenDelete(user, [/www\.example\.net/, /shop\.example\.org/]);

      // Act
      await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Certificate ${SECOND_ID} was deleted.`)).toBeInTheDocument();
      const openDialog = within(
        screen.getByRole('dialog', { name: 'Delete selected certificates?' }),
      );
      expect(await openDialog.findByText('Slow down.')).toBeInTheDocument();
      expect(openDialog.getByRole('link', { name: FIRST_ID })).toBeInTheDocument();
      expect(openDialog.queryByRole('link', { name: SECOND_ID })).toBeNull();
    });
  });
});
