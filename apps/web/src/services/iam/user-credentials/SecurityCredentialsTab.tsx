import SpaceBetween from '@cloudscape-design/components/space-between';

import { AccessKeysContainer } from '../users/AccessKeysContainer';
import { ConsoleSignInContainer } from './ConsoleSignInContainer';
import {
  ApiKeysTable,
  ServiceCredentialsTable,
  SigningCertificatesTable,
  SshPublicKeysTable,
} from './CredentialTables';
import { MfaDevicesTable } from './MfaDevicesTable';

/** The user's Security credentials tab, in the console's order. */
export function SecurityCredentialsTab({ userName }: { userName: string }) {
  return (
    <SpaceBetween size="l">
      <ConsoleSignInContainer userName={userName} />
      <MfaDevicesTable userName={userName} />
      <AccessKeysContainer userName={userName} />
      <ApiKeysTable userName={userName} />
      <SshPublicKeysTable userName={userName} />
      <ServiceCredentialsTable userName={userName} service="codecommit" />
      <ServiceCredentialsTable userName={userName} service="cassandra" />
      <SigningCertificatesTable userName={userName} />
    </SpaceBetween>
  );
}
