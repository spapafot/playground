import { UpdateContainerServiceCommand } from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import { getContainerService } from './container-services-service.js';
import type { DomainAssignmentInput } from './containers-schemas.js';

/** Certificate name -> the custom domains of the service that it serves. */
type PublicDomainNames = Record<string, string[]>;

/**
 * UpdateContainerService replaces all certificates and domains of a service at once. Each change
 * here is made to the state as it is now, so that the others stay as they are.
 */
async function changePublicDomainNames(
  context: LightsailContext,
  serviceName: string,
  change: (current: PublicDomainNames) => PublicDomainNames,
): Promise<void> {
  const service = await getContainerService(context, serviceName);
  const current = Object.fromEntries(
    service.publicDomainNames.map(({ certificateName, domainNames }) => [
      certificateName,
      domainNames,
    ]),
  );
  await context
    .lightsail()
    .send(new UpdateContainerServiceCommand({ serviceName, publicDomainNames: change(current) }));
}

/** Attaches an ISSUED certificate without a domain; the emulator refuses any other. */
export async function attachServiceCertificate(
  context: LightsailContext,
  serviceName: string,
  certificateName: string,
): Promise<void> {
  await changePublicDomainNames(context, serviceName, (current) => ({
    ...current,
    [certificateName]: current[certificateName] ?? [],
  }));
}

/**
 * Detaches a certificate and with it all of its domains. `loaded` holds the domains that the
 * user was told about.
 */
export async function detachServiceCertificate(
  context: LightsailContext,
  serviceName: string,
  certificateName: string,
  loaded: string[] | undefined,
): Promise<void> {
  await changePublicDomainNames(context, serviceName, (current) => {
    const { [certificateName]: domainNames, ...others } = current;
    if (!domainNames) return current;
    assertLoadedState(`The domains of the certificate ${certificateName}`, loaded, domainNames);
    return others;
  });
}

/** Adds one domain to a certificate that is attached. */
export async function addServiceDomain(
  context: LightsailContext,
  serviceName: string,
  { certificateName, domainName }: DomainAssignmentInput,
): Promise<void> {
  await changePublicDomainNames(context, serviceName, (current) => {
    const domainNames = current[certificateName];
    // Adding the domain would attach a certificate again that was detached meanwhile
    if (!domainNames) {
      throw new LightsailRequestError(
        'OperationFailureException',
        `The certificate ${certificateName} is not attached to ${serviceName}. Attach it first.`,
      );
    }
    return { ...current, [certificateName]: [...new Set([...domainNames, domainName])] };
  });
}

/** Removes one domain; its certificate stays attached. */
export async function removeServiceDomain(
  context: LightsailContext,
  serviceName: string,
  { certificateName, domainName }: DomainAssignmentInput,
): Promise<void> {
  await changePublicDomainNames(context, serviceName, (current) => {
    const domainNames = current[certificateName];
    if (!domainNames) return current;
    return { ...current, [certificateName]: domainNames.filter((name) => name !== domainName) };
  });
}
