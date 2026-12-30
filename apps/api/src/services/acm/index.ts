import { ACMClient } from '@aws-sdk/client-acm';
import { Route53Client } from '@aws-sdk/client-route-53';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import { createRecordsService } from '../route53/records/records-service.js';
import type { ServiceModule } from '../service-module.js';
import { createAcmService } from './acm-service.js';
import { createDnsRecordsService } from './dns-records-service.js';
import { createAcmRoutes } from './routes.js';

export const acmModule: ServiceModule = {
  id: 'acm',
  name: 'Certificate Manager',
  resourceLabel: 'Certificates',
  create: ({ clients, config }) => {
    const service = createAcmService({
      getClient: clients.provider('acm', (baseConfig) => new ACMClient(baseConfig)),
      getAccountId: async () =>
        (await clients.sts().send(new GetCallerIdentityCommand({}))).Account ?? '',
      region: config.region,
    });
    const getRoute53 = clients.provider(
      'acm-route53',
      (baseConfig) => new Route53Client(baseConfig),
    );
    const dnsRecords = createDnsRecordsService(
      getRoute53,
      service.getCertificate,
      createRecordsService(getRoute53).listRecords,
    );
    return {
      routes: createAcmRoutes(service, dnsRecords),
      countResources: service.countCertificates,
    };
  },
};
