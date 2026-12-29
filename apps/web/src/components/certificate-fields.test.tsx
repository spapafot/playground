import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { mockApi } from '../test/test-utils';
import { CertificateActions } from './CertificateActions';
import { CertificateArn } from './CertificateArn';
import { CertificateSelect } from './CertificateSelect';

const OPTIONS_URL = '/api/apigateway/domain-names/certificates';
const ACM_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/4b5a-6978';

function renderWithApp(content: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{content}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CertificateArn', () => {
  it('should lead to the page of a certificate in ACM', () => {
    renderWithApp(<CertificateArn arn={ACM_ARN} />);

    expect(screen.getByRole('link', { name: ACM_ARN })).toHaveAttribute(
      'href',
      '/acm/certificates/4b5a-6978',
    );
    expect(screen.getByRole('button', { name: 'Copy Certificate ARN' })).toBeInTheDocument();
  });

  it('should show a server certificate of IAM without a link', () => {
    const arn = 'arn:aws:iam::000000000000:server-certificate/web';
    renderWithApp(<CertificateArn arn={arn} />);

    expect(screen.getByText(arn)).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('should show a dash without a certificate', () => {
    renderWithApp(<CertificateArn arn={null} />);

    expect(screen.getByText('-')).toBeInTheDocument();
  });
});

describe('CertificateActions', () => {
  it.each([
    ['Request certificate', '/acm/certificates/request'],
    ['Import certificate', '/acm/certificates/import'],
  ])('should open "%s" in a new tab, so the form keeps its values', (label, href) => {
    mockApi({ [OPTIONS_URL]: { body: { certificates: [] } } });
    renderWithApp(<CertificateActions />);

    const link = screen.getByRole('link', { name: new RegExp(`^${label}`) });
    expect(link).toHaveAttribute('href', href);
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('should offer a certificate from the other tab after a refresh', async () => {
    // Arrange
    const user = userEvent.setup();
    let certificates: unknown[] = [];
    mockApi({ [OPTIONS_URL]: () => ({ body: { certificates } }) });
    renderWithApp(
      <>
        <CertificateSelect certificateArn={null} onChange={() => undefined} />
        <CertificateActions />
      </>,
    );
    await user.click(screen.getByRole('button', { name: /^ACM certificate/ }));
    expect(await screen.findByText('No certificates in ACM')).toBeInTheDocument();
    certificates = [{ arn: ACM_ARN, domainName: 'www.example.com', status: 'ISSUED' }];

    // Act
    await user.click(screen.getByRole('button', { name: 'Refresh certificates' }));
    await user.click(screen.getByRole('button', { name: /^ACM certificate/ }));

    // Assert
    expect(await screen.findByText('www.example.com')).toBeInTheDocument();
  });
});
