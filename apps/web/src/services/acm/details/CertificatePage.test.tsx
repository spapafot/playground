import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { downloadTextFile } from '../../../utils/download-text-file';
import {
  CERTIFICATES_URL,
  certificateUrl,
  createCertificateDetail,
  createImportedCertificate,
  FIRST_ID,
  LOAD_BALANCER_ARN,
} from '../acm-test-data';
import type { CertificateDetail } from '../acm-types';

vi.mock('../../../utils/download-text-file', () => ({ downloadTextFile: vi.fn() }));

const PAGE_PATH = `/acm/certificates/${FIRST_ID}`;
const DETAIL_URL = certificateUrl(FIRST_ID);
const TAGS_URL = certificateUrl(FIRST_ID, '/tags');

function showing(certificate: CertificateDetail) {
  return { [`GET ${DETAIL_URL}`]: { body: { certificate } } };
}

function valueOf(label: string): HTMLElement {
  const definition = screen.getByText(label, { selector: 'dt *, dt' }).closest('dt')?.nextSibling;
  if (!(definition instanceof HTMLElement)) throw new Error(`No value for ${label}`);
  return definition;
}

function createNewRequest(): CertificateDetail {
  return createCertificateDetail({
    status: 'PENDING_VALIDATION',
    createdAt: new Date().toISOString(),
    issuedAt: null,
  });
}

describe('CertificatePage', () => {
  it('should show the status, details, validity and records of an issued certificate', async () => {
    // Arrange
    mockApi(showing(createCertificateDetail({ inUseBy: [LOAD_BALANCER_ARN] })));

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: FIRST_ID })).toBeInTheDocument();
    expect(await screen.findByText('Certificate status')).toBeInTheDocument();
    expect(valueOf('Status')).toHaveTextContent('Issued');
    expect(valueOf('In use')).toHaveTextContent('Yes');
    expect(valueOf('Key source')).toHaveTextContent('AWS managed');
    expect(valueOf('Subject alternative names')).toHaveTextContent('www.example.net, example.net');
    expect(valueOf('Signature algorithm')).toHaveTextContent('SHA-256 with RSA');
    expect(valueOf('Owning account')).toHaveTextContent('000000000000');
    expect(valueOf('Region of issuance')).toHaveTextContent('us-east-1');
    expect(valueOf('Issued at')).toHaveTextContent('December 1, 2026');
    const validations = within(screen.getByRole('table', { name: 'Domain validation' }));
    expect(validations.getByText('_a2.example.net.')).toBeInTheDocument();
    expect(validations.getByText('_b2.validations.example.')).toBeInTheDocument();
    expect(validations.getByText('Pending validation')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: LOAD_BALANCER_ARN })).toHaveAttribute(
      'href',
      '/ec2/load-balancers/shop',
    );
    expect(document.title).toBe(
      `Certificate details | ${FIRST_ID} | Certificate Manager | us-east-1`,
    );
    expect(screen.queryByRole('link', { name: 'Reimport certificate' })).toBeNull();
  });

  it('should explain the status in a popover', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(showing(createCertificateDetail()));
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: /Issued/ }));

    // Assert
    expect(await screen.findByText(/services that work with ACM can use/)).toBeInTheDocument();
  });

  it('should show an imported certificate without a validation and offer to reimport it', async () => {
    // Arrange
    mockApi(showing(createImportedCertificate()));

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'Reimport certificate' })).toHaveAttribute(
      'href',
      `${PAGE_PATH}/import`,
    );
    expect(valueOf('Imported at')).toHaveTextContent('December 1, 2026');
    expect(valueOf('Validation method')).toHaveTextContent('-');
    expect(screen.queryByText('Requested at')).toBeNull();
    expect(screen.queryByRole('table', { name: 'Domain validation' })).toBeNull();
    expect(screen.getByText('No associated resources')).toBeInTheDocument();
    expect(screen.getByText('No tags')).toBeInTheDocument();
  });

  it('should follow a new request until ACM has decided and say why it failed', async () => {
    // Arrange
    let answers = 0;
    mockApi({
      [`GET ${DETAIL_URL}`]: () => {
        answers += 1;
        const certificate = createCertificateDetail({
          status: answers < 2 ? 'PENDING_VALIDATION' : 'FAILED',
          failureReason: answers < 2 ? null : 'ADDITIONAL_VERIFICATION_REQUIRED',
          createdAt: new Date().toISOString(),
          issuedAt: null,
        });
        return { body: { certificate } };
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(
      await screen.findByText('This certificate waits for its CNAME records'),
    ).toBeInTheDocument();
    expect(await screen.findByText('The certificate request failed')).toBeInTheDocument();
    expect(screen.getByText(/ACM needs more proof for one of the domain names/)).toBeVisible();
    expect(screen.queryByText('This certificate waits for its CNAME records')).toBeNull();
  });

  it.each([
    { kind: 'email validation', overrides: { validationMethod: 'EMAIL' } },
    { kind: 'a private certificate', overrides: { type: 'PRIVATE' as const } },
  ])('should not promise that $kind will complete', async ({ overrides }) => {
    // Arrange
    mockApi(
      showing(
        createCertificateDetail({ status: 'PENDING_VALIDATION', issuedAt: null, ...overrides }),
      ),
    );

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('This certificate stays pending')).toBeInTheDocument();
    expect(screen.queryByText('This certificate waits for its CNAME records')).toBeNull();
  });

  it('should stop asking about a pending certificate that was deleted elsewhere', async () => {
    // Arrange
    let answers = 0;
    mockApi({
      [`GET ${DETAIL_URL}`]: () => {
        answers += 1;
        return answers === 1
          ? { body: { certificate: createNewRequest() } }
          : { status: 404, body: errorBody('ResourceNotFoundException', 'Not found.') };
      },
    });
    renderApp(PAGE_PATH);
    expect(await screen.findByText('Certificate status')).toBeInTheDocument();
    expect(
      await screen.findByText('Certificate not found', {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    const answersWhenGone = answers;

    // Act
    await new Promise((resolve) => setTimeout(resolve, 2500));

    // Assert
    expect(answers).toBe(answersWhenGone);
  }, 10_000);

  it('should export the records to a CSV file', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(showing(createCertificateDetail()));
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Export to CSV' }));

    // Assert
    expect(downloadTextFile).toHaveBeenCalledWith(
      `${FIRST_ID}.csv`,
      [
        '\ufeffDomain Name,Record Name,Record Type,Record Value',
        'www.example.net,_a1.www.example.net.,CNAME,_b1.validations.example.',
        'example.net,_a2.example.net.,CNAME,_b2.validations.example.',
      ].join('\r\n'),
      'text/csv;charset=utf-8',
    );
  });

  it('should say when the certificate does not exist', async () => {
    // Arrange
    mockApi({
      [DETAIL_URL]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Could not find certificate.'),
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('Certificate not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to certificates' })).toHaveAttribute(
      'href',
      '/acm/certificates',
    );
  });

  it('should load the page again after an error', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDown = true;
    mockApi({
      [`GET ${DETAIL_URL}`]: () =>
        isDown
          ? { status: 500, body: errorBody('InternalFailure', 'The emulator broke.') }
          : { body: { certificate: createCertificateDetail() } },
    });
    renderApp(PAGE_PATH);
    expect(await screen.findByText('The emulator broke.')).toBeInTheDocument();
    isDown = false;

    // Act
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Assert
    expect(await screen.findByText('Certificate status')).toBeInTheDocument();
  });

  describe('Manage tags', () => {
    it('should save the tags with those the dialog was opened with', async () => {
      // Arrange
      const user = userEvent.setup();
      const tags = { team: 'web', 'aws:owner': 'x' };
      const fetchMock = mockApi({
        ...showing(createCertificateDetail({ tags })),
        [`PUT ${TAGS_URL}`]: { status: 204 },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Tags' }));
      expect(dialog.queryByDisplayValue('aws:owner')).toBeNull();
      expect(dialog.getByText('You can add up to 48 more tags.')).toBeInTheDocument();

      // Act
      await user.click(dialog.getByRole('button', { name: 'Add new tag' }));
      await user.type(dialog.getAllByPlaceholderText('Enter key')[1] as HTMLElement, 'env');
      await user.click(dialog.getByRole('button', { name: 'Submit' }));

      // Assert
      expect(
        await screen.findByText(`Tags of certificate ${FIRST_ID} updated.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', TAGS_URL)).toEqual([
        { tags: { team: 'web', env: '' }, loaded: tags },
      ]);
    });

    it('should show a refusal in the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...showing(createCertificateDetail()),
        [`PUT ${TAGS_URL}`]: {
          status: 400,
          body: errorBody('InvalidTagException', 'The tag is not valid.'),
        },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Tags' }));
      await user.click(dialog.getByRole('button', { name: 'Add new tag' }));
      await user.type(dialog.getByPlaceholderText('Enter key'), 'team');

      // Act
      await user.click(dialog.getByRole('button', { name: 'Submit' }));

      // Assert
      await expectErrorInDialog('Tags', {
        header: 'Failed to update the tags',
        message: 'The tag is not valid.',
      });
    });
  });

  describe('Delete', () => {
    it('should delete the certificate and go back to the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...showing(createCertificateDetail()),
        [`GET ${CERTIFICATES_URL}`]: { body: { certificates: [] } },
        [`DELETE ${DETAIL_URL}`]: { status: 204 },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete certificate?' }));

      // Act
      await user.type(dialog.getByPlaceholderText('delete'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Certificate ${FIRST_ID} was deleted.`)).toBeInTheDocument();
      expect(await screen.findByText('No certificates')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'GET', DETAIL_URL)).toHaveLength(1);
    });

    it('should report the deletion when the page learns of it first', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      let pollsAfterDeletion = 0;
      let finishDeletion: () => void = () => undefined;
      mockApi({
        [`GET ${DETAIL_URL}`]: () => {
          if (!isDeleted) return { body: { certificate: createNewRequest() } };
          pollsAfterDeletion += 1;
          return { status: 404, body: errorBody('ResourceNotFoundException', 'Not found.') };
        },
        [`GET ${CERTIFICATES_URL}`]: { body: { certificates: [] } },
        [`DELETE ${DETAIL_URL}`]: async () => {
          isDeleted = true;
          await new Promise<void>((resolve) => {
            finishDeletion = resolve;
          });
          return { status: 204 };
        },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete certificate?' }));
      await user.type(dialog.getByPlaceholderText('delete'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Act
      await waitFor(() => expect(pollsAfterDeletion).toBeGreaterThan(0), { timeout: 4000 });
      expect(screen.getByRole('dialog', { name: 'Delete certificate?' })).toBeInTheDocument();
      finishDeletion();

      // Assert
      expect(await screen.findByText(`Certificate ${FIRST_ID} was deleted.`)).toBeInTheDocument();
      expect(await screen.findByText('No certificates')).toBeInTheDocument();
    }, 10_000);

    it('should ask again what uses the certificate instead of trusting the page', async () => {
      // Arrange
      const user = userEvent.setup();
      let answers = 0;
      let answerAgain: () => void = () => undefined;
      mockApi({
        [`GET ${DETAIL_URL}`]: async () => {
          answers += 1;
          if (answers === 1) {
            const inUseBy = [LOAD_BALANCER_ARN];
            return { body: { certificate: createCertificateDetail({ inUseBy }) } };
          }
          await new Promise<void>((resolve) => {
            answerAgain = resolve;
          });
          return { body: { certificate: createCertificateDetail() } };
        },
      });
      renderApp(PAGE_PATH);
      await screen.findByRole('link', { name: LOAD_BALANCER_ARN });

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Checking what uses the certificate')).toBeInTheDocument();
      expect(screen.queryByText('Certificate in use')).toBeNull();
      answerAgain();
      expect(await screen.findByPlaceholderText('delete')).toBeInTheDocument();
    });

    it('should name the resource that took the certificate meanwhile', async () => {
      // Arrange
      const user = userEvent.setup();
      let inUseBy: string[] = [];
      mockApi({
        [`GET ${DETAIL_URL}`]: () => ({
          body: { certificate: createCertificateDetail({ inUseBy }) },
        }),
        [`GET ${CERTIFICATES_URL}`]: { body: { certificates: [] } },
        [`DELETE ${DETAIL_URL}`]: () => {
          inUseBy = [LOAD_BALANCER_ARN];
          return {
            status: 409,
            body: errorBody('ResourceInUseException', 'The certificate is in use.'),
          };
        },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete certificate?' });

      // Act
      await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Certificate in use')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByPlaceholderText('delete')).toBeNull());
      const blocked = within(screen.getByRole('dialog', { name: 'Delete certificate?' }));
      expect(blocked.getByRole('link', { name: LOAD_BALANCER_ARN })).toBeInTheDocument();
    });
  });
});
