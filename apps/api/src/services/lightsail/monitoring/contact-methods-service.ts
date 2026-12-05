import {
  type ContactMethod,
  type ContactProtocol,
  CreateContactMethodCommand,
  DeleteContactMethodCommand,
  GetContactMethodsCommand,
  SendContactMethodVerificationCommand,
} from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import { toIso } from '../lightsail-mappers.js';

/**
 * Where alarm notifications go: one email address and one mobile number per Region. Creating a
 * second contact of a protocol replaces the first.
 */
export interface ContactMethodSummary {
  name: string;
  arn: string | null;
  /** Email or SMS. */
  protocol: string;
  contactEndpoint: string;
  /** PendingVerification (emails, until verified), Valid, Invalid. */
  status: string;
  createdAt: string | null;
}

export function toContactMethodSummary(contactMethod: ContactMethod): ContactMethodSummary {
  return {
    name: contactMethod.name ?? '',
    arn: contactMethod.arn ?? null,
    protocol: contactMethod.protocol ?? '',
    contactEndpoint: contactMethod.contactEndpoint ?? '',
    status: contactMethod.status ?? 'Invalid',
    createdAt: toIso(contactMethod.createdAt),
  };
}

export async function listContactMethods(
  context: LightsailContext,
): Promise<ContactMethodSummary[]> {
  const output = await context.lightsail().send(new GetContactMethodsCommand({}));
  return (output.contactMethods ?? []).map(toContactMethodSummary);
}

/**
 * An email contact starts PendingVerification (the emulator sends nothing, so it stays so); an
 * SMS contact is Valid at once. CreateContactMethod answers only its operation.
 */
export async function createContactMethod(
  context: LightsailContext,
  protocol: ContactProtocol,
  contactEndpoint: string,
): Promise<ContactMethodSummary> {
  await context.lightsail().send(new CreateContactMethodCommand({ protocol, contactEndpoint }));
  const output = await context
    .lightsail()
    .send(new GetContactMethodsCommand({ protocols: [protocol] }));
  return toContactMethodSummary(output.contactMethods?.[0] ?? { protocol, contactEndpoint });
}

export async function deleteContactMethod(
  context: LightsailContext,
  protocol: ContactProtocol,
): Promise<void> {
  await context.lightsail().send(new DeleteContactMethodCommand({ protocol }));
}

/** Only email contacts are verified (SMS contacts are valid when created). */
export async function sendEmailVerification(context: LightsailContext): Promise<void> {
  await context.lightsail().send(new SendContactMethodVerificationCommand({ protocol: 'Email' }));
}
