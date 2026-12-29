import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  CERTIFICATES_URL,
  certificateUrl,
  createCertificateDetail,
  FIRST_ID,
} from '../acm-test-data';

const REQUEST_PATH = '/acm/certificates/request';
const CREATED = { certificate: { arn: 'arn', id: FIRST_ID } };

describe('RequestCertificatePage', () => {
  it('should request a certificate and open its page with the records', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${CERTIFICATES_URL}`]: { status: 201, body: CREATED },
      [certificateUrl(FIRST_ID)]: {
        body: {
          certificate: createCertificateDetail({ status: 'PENDING_VALIDATION', issuedAt: null }),
        },
      },
    });
    renderApp(REQUEST_PATH);
    await user.type(
      await screen.findByRole('textbox', { name: /Fully qualified domain name/ }),
      ' shop.example.net ',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Add another name to this certificate' }));
    await user.type(
      screen.getAllByRole('textbox', { name: /Fully qualified domain name/ })[1] as HTMLElement,
      '*.shop.example.net',
    );
    await user.click(screen.getByRole('radio', { name: /Enable export/ }));
    await user.click(screen.getByRole('radio', { name: /ECDSA P 384/ }));
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'web');
    await user.click(screen.getByRole('button', { name: 'Request' }));

    // Assert
    expect(
      await screen.findByText(`Successfully requested certificate with ID ${FIRST_ID}.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('_a1.www.example.net.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CERTIFICATES_URL)).toEqual([
      {
        domainNames: ['shop.example.net', '*.shop.example.net'],
        keyAlgorithm: 'EC_secp384r1',
        allowsExport: true,
        tags: { team: 'web' },
      },
    ]);
  });

  it('should start with one name, no export, DNS validation and RSA 2048', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(REQUEST_PATH);

    // Assert
    expect(await screen.findByRole('radio', { name: /Disable export/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /DNS validation/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /RSA 2048/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Email validation/ })).toBeNull();
    expect(screen.getAllByRole('textbox', { name: /Fully qualified domain name/ })).toHaveLength(1);
    expect(screen.getByText('You can add up to 50 tags.')).toBeInTheDocument();
  });

  it('should show what is wrong at the names and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(REQUEST_PATH);
    const firstName = await screen.findByRole('textbox', { name: /Fully qualified domain name/ });
    await user.type(firstName, 'localhost');
    await user.click(screen.getByRole('button', { name: 'Add another name to this certificate' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Request' }));

    // Assert
    expect(await screen.findByText(/Enter a fully qualified domain name such as/)).toBeVisible();
    expect(screen.getByText('Enter a domain name.')).toBeVisible();
    await waitFor(() => expect(firstName).toHaveFocus());
    expect(getRequestBodies(fetchMock, 'POST', CERTIFICATES_URL)).toEqual([]);
  });

  it('should keep the form when ACM refuses the request', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${CERTIFICATES_URL}`]: {
        status: 400,
        body: errorBody('LimitExceededException', 'Too many certificates.'),
      },
    });
    renderApp(REQUEST_PATH);
    const name = await screen.findByRole('textbox', { name: /Fully qualified domain name/ });
    await user.type(name, 'shop.example.net');

    // Act
    await user.click(screen.getByRole('button', { name: 'Request' }));

    // Assert
    expect(await screen.findByText('Too many certificates.')).toBeInTheDocument();
    expect(name).toHaveValue('shop.example.net');
  });

  it('should keep the focus in the list when a name is removed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(REQUEST_PATH);
    const addButton = await screen.findByRole('button', {
      name: 'Add another name to this certificate',
    });
    await user.click(addButton);
    await user.click(addButton);
    const names = screen.getAllByRole('textbox', { name: /Fully qualified domain name/ });
    await user.type(names[1] as HTMLElement, 'b.example.net');
    await user.type(names[2] as HTMLElement, 'c.example.net');

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove c.example.net' }));

    // Assert
    const lastRemove = screen.getByRole('button', { name: 'Remove b.example.net' });
    await waitFor(() => expect(lastRemove).toHaveFocus());

    // Act
    await user.click(lastRemove);

    // Assert
    await waitFor(() => expect(addButton).toHaveFocus());
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
  });

  it('should explain an Info link in the help panel', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(REQUEST_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Info: Validation method' }));

    // Assert
    expect(await screen.findByText(/only at its own Route 53/)).toBeVisible();
  });
});
