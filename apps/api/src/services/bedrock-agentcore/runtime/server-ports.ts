import type { AllowedPort } from '@aws-sdk/client-bedrock-agentcore-control';
import { z } from 'zod';

const MIN_PORT = 8000;
const MAX_PORT = 12_000;
/** AgentCore uses it itself. The emulator accepts it. */
const RESERVED_PORT = 8443;
const MAX_ALLOWED_PORTS = 5;

const portSchema = z.number().int().min(MIN_PORT).max(MAX_PORT);

export const serverPortSchema = portSchema.refine(
  (port) => port !== RESERVED_PORT,
  `Port ${RESERVED_PORT} is reserved`,
);

export const serverPathSchema = z
  .string()
  .regex(/^\/[A-Za-z0-9\-._~/%]*$/, 'Expected a path such as /invocations');

/** A single port has the same start and end. */
const portRangeSchema = z
  .object({ from: portSchema, to: portSchema })
  .refine(({ from, to }) => from <= to, 'A range starts with its lower port')
  .refine(
    ({ from, to }) => from > RESERVED_PORT || to < RESERVED_PORT,
    `Port ${RESERVED_PORT} is reserved`,
  );

export type PortRangeDto = z.infer<typeof portRangeSchema>;

function hasNoOverlap(ranges: readonly PortRangeDto[]): boolean {
  const sorted = [...ranges].sort((first, second) => first.from - second.from);
  return sorted.every((range, index) => {
    const next = sorted[index + 1];
    return !next || range.to < next.from;
  });
}

export const allowedPortsSchema = z
  .array(portRangeSchema)
  .max(MAX_ALLOWED_PORTS)
  .refine(hasNoOverlap, 'Ports can be named only once');

export function toPortRangeDtos(allowedPorts: readonly AllowedPort[] | undefined): PortRangeDto[] {
  return (allowedPorts ?? []).flatMap(({ port, portRange }) => {
    if (port !== undefined) return [{ from: port, to: port }];
    return portRange ? [{ from: portRange.from ?? 0, to: portRange.to ?? 0 }] : [];
  });
}

/** Undefined without a port: the URL of a session then reaches none. */
export function toAllowedPorts(ranges: readonly PortRangeDto[]): AllowedPort[] | undefined {
  if (ranges.length === 0) return undefined;
  return ranges.map(({ from, to }) => (from === to ? { port: from } : { portRange: { from, to } }));
}
