import {
  ACMClient,
  AddTagsToCertificateCommand,
  DeleteCertificateCommand,
  DescribeCertificateCommand,
  ImportCertificateCommand,
  ListCertificatesCommand,
  ListTagsForCertificateCommand,
  RemoveTagsFromCertificateCommand,
  RequestCertificateCommand,
} from '@aws-sdk/client-acm';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAcmService } from './acm-service.js';

const CERTIFICATE_ID = '11111111-2222-4333-8444-555555555555';
const ARN_PREFIX = 'arn:aws:acm:us-east-1:000000000000:certificate/';
const CERTIFICATE_ARN = `${ARN_PREFIX}${CERTIFICATE_ID}`;

const acm = mockClient(ACMClient);
const service = createAcmService({
  getClient: () => new ACMClient({}),
  getAccountId: async () => '000000000000',
  region: 'us-east-1',
});

function decode(bytes: Uint8Array | undefined): string {
  return new TextDecoder().decode(bytes);
}

beforeEach(() => acm.reset());

describe('createAcmService', () => {
  describe('listCertificates', () => {
    it('should read every page, ask for all key types and put the newest first', async () => {
      // Arrange
      acm
        .on(ListCertificatesCommand)
        .resolvesOnce({
          NextToken: 'page-2',
          CertificateSummaryList: [
            {
              CertificateArn: CERTIFICATE_ARN,
              DomainName: 'www.example.net',
              Status: 'ISSUED',
              Type: 'AMAZON_ISSUED',
              InUse: true,
              RenewalEligibility: 'ELIGIBLE',
              KeyAlgorithm: 'RSA_2048',
              CreatedAt: new Date('2026-12-01T10:00:00Z'),
            },
          ],
        })
        .resolvesOnce({
          CertificateSummaryList: [
            {
              CertificateArn: `${ARN_PREFIX}second`,
              CreatedAt: new Date('2026-12-02T10:00:00Z'),
            },
          ],
        });

      // Act
      const certificates = await service.listCertificates();

      // Assert
      expect(certificates).toEqual([
        {
          arn: `${ARN_PREFIX}second`,
          id: 'second',
          domainName: '',
          status: '',
          type: null,
          isInUse: false,
          renewalEligibility: null,
          keyAlgorithm: null,
          createdAt: '2026-12-02T10:00:00.000Z',
        },
        {
          arn: CERTIFICATE_ARN,
          id: CERTIFICATE_ID,
          domainName: 'www.example.net',
          status: 'ISSUED',
          type: 'AMAZON_ISSUED',
          isInUse: true,
          renewalEligibility: 'ELIGIBLE',
          keyAlgorithm: 'RSA_2048',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      ]);
      expect(
        acm.commandCalls(ListCertificatesCommand)[0]?.args[0].input.Includes?.keyTypes,
      ).toEqual(
        expect.arrayContaining(['RSA_4096', 'EC_prime256v1', 'EC_secp384r1', 'EC_secp521r1']),
      );
    });
  });

  describe('countCertificates', () => {
    it('should count the listed certificates', async () => {
      // Arrange
      acm.on(ListCertificatesCommand).resolves({ CertificateSummaryList: [{}, {}] });

      // Act
      const count = await service.countCertificates();

      // Assert
      expect(count).toBe(2);
    });
  });

  describe('getCertificate', () => {
    it('should return the validation records with the renewal status and the tags', async () => {
      // Arrange
      acm.on(ListTagsForCertificateCommand).resolves({ Tags: [{ Key: 'team' }] });
      acm.on(DescribeCertificateCommand, { CertificateArn: CERTIFICATE_ARN }).resolves({
        Certificate: {
          CertificateArn: CERTIFICATE_ARN,
          DomainName: 'example.net',
          SubjectAlternativeNames: ['example.net', 'www.example.net'],
          Status: 'ISSUED',
          Type: 'AMAZON_ISSUED',
          CertificateKeyPairOrigin: 'AWS_MANAGED',
          Options: { Export: 'DISABLED' },
          CreatedAt: new Date('2026-12-01T10:00:00Z'),
          InUseBy: ['arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/web'],
          DomainValidationOptions: [
            {
              DomainName: 'example.net',
              ValidationStatus: 'SUCCESS',
              ValidationMethod: 'DNS',
              ResourceRecord: {
                Name: '_a.example.net.',
                Type: 'CNAME',
                Value: '_b.validations.aws.',
              },
            },
            {
              DomainName: 'www.example.net',
              ValidationStatus: 'SUCCESS',
              ValidationMethod: 'DNS',
            },
          ],
          RenewalSummary: {
            RenewalStatus: 'PENDING_VALIDATION',
            UpdatedAt: new Date('2026-12-02T10:00:00Z'),
            DomainValidationOptions: [
              { DomainName: 'example.net', ValidationStatus: 'PENDING_VALIDATION' },
            ],
          },
        },
      });

      // Act
      const certificate = await service.getCertificate(CERTIFICATE_ID);

      // Assert
      expect(certificate).toMatchObject({
        id: CERTIFICATE_ID,
        alternativeNames: ['example.net', 'www.example.net'],
        keyPairOrigin: 'AWS_MANAGED',
        exportOption: 'DISABLED',
        validationMethod: 'DNS',
        createdAt: '2026-12-01T10:00:00.000Z',
        issuedAt: null,
        inUseBy: ['arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/web'],
        tags: { team: '' },
      });
      expect(certificate.domainValidations).toEqual([
        {
          domainName: 'example.net',
          status: 'SUCCESS',
          renewalStatus: 'PENDING_VALIDATION',
          record: { name: '_a.example.net.', type: 'CNAME', value: '_b.validations.aws.' },
        },
        { domainName: 'www.example.net', status: 'SUCCESS', renewalStatus: null, record: null },
      ]);
    });

    it('should leave out the validation of an imported certificate', async () => {
      // Arrange
      acm.on(ListTagsForCertificateCommand).resolves({});
      acm.on(DescribeCertificateCommand).resolves({
        Certificate: {
          CertificateArn: CERTIFICATE_ARN,
          Type: 'IMPORTED',
          DomainValidationOptions: [{ DomainName: 'example.net' }],
        },
      });

      // Act
      const certificate = await service.getCertificate(CERTIFICATE_ID);

      // Assert
      expect(certificate.domainValidations).toEqual([]);
      expect(certificate.validationMethod).toBeNull();
    });
  });

  describe('requestCertificate', () => {
    it('should send the first name as the common name and the others as alternatives', async () => {
      // Arrange
      acm.on(RequestCertificateCommand).resolves({ CertificateArn: CERTIFICATE_ARN });

      // Act
      const created = await service.requestCertificate({
        domainNames: ['example.net', '*.example.net'],
        keyAlgorithm: 'EC_prime256v1',
        allowsExport: true,
        tags: { team: 'web' },
      });

      // Assert
      expect(created).toEqual({ arn: CERTIFICATE_ARN, id: CERTIFICATE_ID });
      expect(acm.commandCalls(RequestCertificateCommand)[0]?.args[0].input).toEqual({
        DomainName: 'example.net',
        SubjectAlternativeNames: ['*.example.net'],
        ValidationMethod: 'DNS',
        KeyAlgorithm: 'EC_prime256v1',
        Options: { Export: 'ENABLED' },
        Tags: [{ Key: 'team', Value: 'web' }],
      });
    });

    it('should leave out alternatives and tags when there are none', async () => {
      // Arrange
      acm.on(RequestCertificateCommand).resolves({ CertificateArn: CERTIFICATE_ARN });

      // Act
      await service.requestCertificate({
        domainNames: ['example.net'],
        keyAlgorithm: 'RSA_2048',
        allowsExport: false,
        tags: {},
      });

      // Assert
      const input = acm.commandCalls(RequestCertificateCommand)[0]?.args[0].input;
      expect(input?.SubjectAlternativeNames).toBeUndefined();
      expect(input?.Tags).toBeUndefined();
      expect(input?.Options).toEqual({ Export: 'DISABLED' });
    });
  });

  describe('importCertificate', () => {
    it('should send the PEM texts as bytes with the tags', async () => {
      // Arrange
      acm.on(ImportCertificateCommand).resolves({ CertificateArn: CERTIFICATE_ARN });

      // Act
      const created = await service.importCertificate({
        certificateBody: 'body',
        privateKey: 'key',
        certificateChain: 'chain',
        tags: { team: 'web' },
      });

      // Assert
      const input = acm.commandCalls(ImportCertificateCommand)[0]?.args[0].input;
      expect(decode(input?.Certificate)).toBe('body');
      expect(decode(input?.PrivateKey)).toBe('key');
      expect(decode(input?.CertificateChain)).toBe('chain');
      expect(input?.CertificateArn).toBeUndefined();
      expect(input?.Tags).toEqual([{ Key: 'team', Value: 'web' }]);
      expect(created).toEqual({ arn: CERTIFICATE_ARN, id: CERTIFICATE_ID });
    });
  });

  describe('reimportCertificate', () => {
    it('should replace the certificate of the ARN without tags, which ACM refuses', async () => {
      // Arrange
      acm.on(ImportCertificateCommand).resolves({ CertificateArn: CERTIFICATE_ARN });

      // Act
      await service.reimportCertificate(CERTIFICATE_ID, {
        certificateBody: 'body',
        privateKey: 'key',
      });

      // Assert
      const input = acm.commandCalls(ImportCertificateCommand)[0]?.args[0].input;
      expect(input?.CertificateArn).toBe(CERTIFICATE_ARN);
      expect(input?.CertificateChain).toBeUndefined();
      expect(input).not.toHaveProperty('Tags');
    });
  });

  describe('deleteCertificate', () => {
    it('should delete the certificate by its ARN', async () => {
      // Arrange
      acm.on(DeleteCertificateCommand).resolves({});

      // Act
      await service.deleteCertificate(CERTIFICATE_ID);

      // Assert
      expect(acm.commandCalls(DeleteCertificateCommand)[0]?.args[0].input).toEqual({
        CertificateArn: CERTIFICATE_ARN,
      });
    });
  });

  describe('setTags', () => {
    it('should save only the difference and keep a tag that was added elsewhere', async () => {
      // Arrange
      acm.on(ListTagsForCertificateCommand).resolves({
        Tags: [
          { Key: 'team', Value: 'web' },
          { Key: 'old', Value: 'x' },
          { Key: 'added-elsewhere', Value: 'y' },
        ],
      });
      acm.on(RemoveTagsFromCertificateCommand).resolves({});
      acm.on(AddTagsToCertificateCommand).resolves({});

      // Act
      await service.setTags(CERTIFICATE_ID, {
        tags: { team: 'api' },
        loaded: { team: 'web', old: 'x' },
      });

      // Assert
      expect(acm.commandCalls(RemoveTagsFromCertificateCommand)[0]?.args[0].input).toEqual({
        CertificateArn: CERTIFICATE_ARN,
        Tags: [{ Key: 'old' }],
      });
      expect(acm.commandCalls(AddTagsToCertificateCommand)[0]?.args[0].input).toEqual({
        CertificateArn: CERTIFICATE_ARN,
        Tags: [{ Key: 'team', Value: 'api' }],
      });
    });
  });
});
