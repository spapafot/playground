import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  CERTIFICATE_PEM,
  certificateUrl,
  createCertificateDetail,
  createImportedCertificate,
  FIRST_ID,
  IMPORT_URL,
  PRIVATE_KEY_PEM,
} from '../acm-test-data';

const IMPORT_PATH = '/acm/certificates/import';
const REIMPORT_PATH = `/acm/certificates/${FIRST_ID}/import`;
const REIMPORT_URL = certificateUrl(FIRST_ID, '/import');
const KEY_MISMATCH = 'The private key does not belong to the certificate.';

/** Several lines at once: userEvent would type them one key after the other. */
async function fill(label: RegExp, value: string): Promise<HTMLElement> {
  const field = await screen.findByRole('textbox', { name: label });
  fireEvent.change(field, { target: { value } });
  return field;
}

async function fillCertificateAndKey(): Promise<HTMLElement> {
  await fill(/Certificate body/, CERTIFICATE_PEM);
  return fill(/Certificate private key/, PRIVATE_KEY_PEM);
}

describe('ImportCertificatePage', () => {
  it('should import the certificate with its chain and tags and open its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${IMPORT_URL}`]: { status: 201, body: { certificate: { arn: 'arn', id: FIRST_ID } } },
      [certificateUrl(FIRST_ID)]: { body: { certificate: createImportedCertificate() } },
    });
    renderApp(IMPORT_PATH);
    await fillCertificateAndKey();
    await fill(/Certificate chain/, CERTIFICATE_PEM);
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');

    // Act
    await user.click(screen.getByRole('button', { name: 'Import certificate' }));

    // Assert
    expect(
      await screen.findByText(`Successfully imported certificate with ID ${FIRST_ID}.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('Imported at')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', IMPORT_URL)).toEqual([
      {
        certificateBody: CERTIFICATE_PEM,
        privateKey: PRIVATE_KEY_PEM,
        certificateChain: CERTIFICATE_PEM,
        tags: { team: '' },
      },
    ]);
  });

  it('should check the texts before it sends them', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(IMPORT_PATH);
    const body = await fill(/Certificate body/, 'not a certificate');
    await fill(/Certificate chain/, PRIVATE_KEY_PEM);

    // Act
    await user.click(screen.getByRole('button', { name: 'Import certificate' }));

    // Assert
    expect(await screen.findByText(/^Enter one PEM-encoded X\.509 certificate/)).toBeVisible();
    expect(screen.getByText(/^Enter one unencrypted PEM private key/)).toBeVisible();
    expect(screen.getByText(/^Enter only PEM-encoded X\.509 certificates/)).toBeVisible();
    await waitFor(() => expect(body).toHaveFocus());
    expect(getRequestBodies(fetchMock, 'POST', IMPORT_URL)).toEqual([]);
  });

  it('should show what the API found at its field until the field changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${IMPORT_URL}`]: {
        status: 400,
        body: errorBody('VALIDATION_ERROR', `privateKey: ${KEY_MISMATCH}`),
      },
    });
    renderApp(IMPORT_PATH);
    const privateKey = await fillCertificateAndKey();

    // Act
    await user.click(screen.getByRole('button', { name: 'Import certificate' }));

    // Assert
    expect(await screen.findByText(KEY_MISMATCH)).toBeVisible();
    await waitFor(() => expect(privateKey).toHaveFocus());
    fireEvent.change(privateKey, { target: { value: `${PRIVATE_KEY_PEM}\n` } });
    await waitFor(() => expect(screen.queryByText(KEY_MISMATCH)).toBeNull());
  });

  it('should import only once when a field changes while the import runs', async () => {
    // Arrange
    const user = userEvent.setup();
    let finishImport: () => void = () => undefined;
    const fetchMock = mockApi({
      [`POST ${IMPORT_URL}`]: async () => {
        await new Promise<void>((resolve) => {
          finishImport = resolve;
        });
        return { status: 201, body: { certificate: { arn: 'arn', id: FIRST_ID } } };
      },
      [certificateUrl(FIRST_ID)]: { body: { certificate: createImportedCertificate() } },
    });
    renderApp(IMPORT_PATH);
    const privateKey = await fillCertificateAndKey();
    const importButton = screen.getByRole('button', { name: 'Import certificate' });
    await user.click(importButton);

    // Act
    fireEvent.change(privateKey, { target: { value: `${PRIVATE_KEY_PEM}\n` } });
    await user.click(importButton);
    finishImport();

    // Assert
    expect(
      await screen.findByText(`Successfully imported certificate with ID ${FIRST_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', IMPORT_URL)).toHaveLength(1);
  });

  it('should show another refusal as a message and keep the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${IMPORT_URL}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The key has an unknown type.'),
      },
    });
    renderApp(IMPORT_PATH);
    const privateKey = await fillCertificateAndKey();

    // Act
    await user.click(screen.getByRole('button', { name: 'Import certificate' }));

    // Assert
    expect(await screen.findByText('The key has an unknown type.')).toBeInTheDocument();
    expect(privateKey).toHaveValue(PRIVATE_KEY_PEM);
  });
});

describe('ReimportCertificatePage', () => {
  it('should replace the certificate without sending tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [certificateUrl(FIRST_ID)]: { body: { certificate: createImportedCertificate() } },
      [`PUT ${REIMPORT_URL}`]: { status: 204 },
    });
    renderApp(REIMPORT_PATH);
    await fillCertificateAndKey();
    expect(screen.queryByRole('button', { name: 'Add new tag' })).toBeNull();

    // Act
    await user.click(screen.getByRole('button', { name: 'Reimport certificate' }));

    // Assert
    expect(
      await screen.findByText(`Successfully reimported certificate with ID ${FIRST_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', REIMPORT_URL)).toEqual([
      { certificateBody: CERTIFICATE_PEM, privateKey: PRIVATE_KEY_PEM },
    ]);
  });

  it('should not offer the form for a certificate that Amazon issued', async () => {
    // Arrange
    mockApi({ [certificateUrl(FIRST_ID)]: { body: { certificate: createCertificateDetail() } } });

    // Act
    renderApp(REIMPORT_PATH);

    // Assert
    expect(await screen.findByText(/Only an imported certificate can be replaced/)).toBeVisible();
    expect(screen.queryByRole('textbox', { name: /Certificate body/ })).toBeNull();
  });

  it('should say when the certificate is gone', async () => {
    // Arrange
    mockApi({
      [certificateUrl(FIRST_ID)]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Could not find certificate.'),
      },
    });

    // Act
    renderApp(REIMPORT_PATH);

    // Assert
    expect(await screen.findByText('Certificate not found')).toBeVisible();
  });
});
