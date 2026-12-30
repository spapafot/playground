import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/acm/latest/userguide/acm-overview.html',
  topics: {
    'Fully qualified domain name': `
      The names that clients use to reach your site. The first one is the common name of the
      certificate and can have up to 64 characters.

      An asterisk stands for one part of a name: *.example.com covers www.example.com, but neither
      example.com nor a.b.example.com. Add example.com as another name to cover it too.

      In the emulator, a request for a name that nobody can own, such as example.com or a name that
      ends in .test, fails after a few seconds unless the emulator's Route 53 already has a public
      hosted zone for it.
    `,
    'Allow export': `
      Whether you can take the certificate and its private key out of ACM, to use them on a server
      of your own. Without export, only services that work with ACM can use the certificate.

      Playground has no action for the export. Run aws acm export-certificate against the emulator
      once the certificate is issued.
    `,
    'Validation method': `
      ACM issues a public certificate only to the owner of its domain names. For DNS validation, ACM
      gives you a CNAME record for each name, and you add it to the DNS of the domain.

      The emulator does not look at the DNS of the internet, only at its own Route 53. It issues the
      certificate a few seconds after the records are in the public hosted zone that answers for the
      domain. That is the zone nearest the root, or one below it that an NS record leads to. The
      domain also has to be registered in the emulator's Route 53 Domains, unless it is a name that
      nobody can own, such as example.com. The request ends after 72 hours without the records.
    `,
    'Key algorithm': `
      The type of the key pair that ACM makes for the certificate. Every service takes RSA 2048. An
      elliptic curve key (ECDSA) is smaller and faster at the same strength, but not every service
      and client takes one.
    `,
    'Certificate details': `
      A certificate from outside ACM with its private key, both as PEM text. The key must belong to
      the certificate and must not have a passphrase. A self-signed certificate works too, which is
      the fastest way to an issued certificate in the emulator.

      ACM does not renew an imported certificate. Reimport a new one before the old one expires.
    `,
    'Certificate chain': `
      The certificates between yours and the root certificate of the authority that signed it, one
      after the other. Clients need them to trust your certificate. Leave the field empty for a
      self-signed certificate.
    `,
  },
};
