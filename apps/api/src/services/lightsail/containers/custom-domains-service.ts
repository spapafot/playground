import { UpdateContainerServiceCommand } from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import { getContainerService, listContainerServices } from './container-services-service.js';
import type { DomainAssignmentInput } from './containers-schemas.js';

/** Lightsail's limit for one container service. */
const MAX_CUSTOM_DOMAINS = 4;

/** Certificate name -> the custom domains of the service that it serves. */
type PublicDomainNames = Record<string, string[]>;

let lastChange: Promise<void> = Promise.resolve();

/** Each change reads the domains and then replaces all of them, so two at once would lose one. */
function afterOtherChanges(change: () => Promise<void>): Promise<void> {
  const result = lastChange.then(change);
  lastChange = result.catch(() => undefined);
  return result;
}

/**
 * UpdateContainerService replaces all certificates and domains of a service at once. Each change
 * here is made to the state as it is now, so that the others stay as they are.
 */
async function changePublicDomainNames(
  context: LightsailContext,
  serviceName: string,
  change: (current: PublicDomainNames) => PublicDomainNames | Promise<PublicDomainNames>,
): Promise<void> {
  await afterOtherChanges(async () => {
    const service = await getContainerService(context, serviceName);
    const current = Object.fromEntries(
      service.publicDomainNames.map(({ certificateName, domainNames }) => [
        certificateName,
        domainNames,
      ]),
    );
    const publicDomainNames = await change(current);
    await context
      .lightsail()
      .send(new UpdateContainerServiceCommand({ serviceName, publicDomainNames }));
  });
}

/** The emulator accepts one domain on several services, and only one of them can answer for it. */
async function assertDomainIsFree(context: LightsailContext, domainName: string): Promise<void> {
  const services = await listContainerServices(context);
  const owner = services.find(({ publicDomainNames }) =>
    publicDomainNames.some(({ domainNames }) =>
      domainNames.some((name) => name.toLowerCase() === domainName),
    ),
  );
  if (!owner) return;
  throw new LightsailRequestError(
    'OperationFailureException',
    `The container service ${owner.name} already has the domain ${domainName}.`,
  );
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
  await changePublicDomainNames(context, serviceName, async (current) => {
    const domainNames = current[certificateName];
    // Adding the domain would attach a certificate again that was detached meanwhile
    if (!domainNames) {
      throw new LightsailRequestError(
        'OperationFailureException',
        `The certificate ${certificateName} is not attached to ${serviceName}. Attach it first.`,
      );
    }
    if (domainNames.includes(domainName)) return current;
    if (Object.values(current).flat().length >= MAX_CUSTOM_DOMAINS) {
      throw new LightsailRequestError(
        'OperationFailureException',
        `${serviceName} has ${MAX_CUSTOM_DOMAINS} custom domains, and a container service can have no more. Remove one first.`,
      );
    }
    await assertDomainIsFree(context, domainName);
    return { ...current, [certificateName]: [...domainNames, domainName] };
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
