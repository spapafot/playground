import { EMPTY_VALUE } from '../../../config';
import { formatMemory, formatVcpus } from '../lightsail-format';
import type { ContainerPower } from '../lightsail-types';
import type { ContainerPowerName, ContainerProtocol } from './containers-types';

export const MIN_SCALE = 1;
export const MAX_SCALE = 20;
export const DEFAULT_POWER: ContainerPowerName = 'micro';
export const CONTAINER_PROTOCOLS: readonly ContainerProtocol[] = ['HTTP', 'HTTPS', 'TCP', 'UDP'];
/** Only these can serve the public endpoint (convention: AWS routes HTTPS traffic to them). */
export const PUBLIC_ENDPOINT_PROTOCOLS: ReadonlySet<string> = new Set(['HTTP', 'HTTPS']);

const POWER_NAMES: readonly ContainerPowerName[] = [
  'nano',
  'micro',
  'small',
  'medium',
  'large',
  'xlarge',
];

// The power tiles' badges, as captured
const POWER_BADGES: Record<ContainerPowerName, string> = {
  nano: 'Na',
  micro: 'Mi',
  small: 'Sm',
  medium: 'Md',
  large: 'Lg',
  xlarge: 'Xl',
};

const amountFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export function isPowerName(name: string | null | undefined): name is ContainerPowerName {
  return POWER_NAMES.some((powerName) => powerName === name);
}

/** "micro" -> "Micro", as the tiles and the summary name a power. */
export function formatPowerName(name: string | null | undefined): string {
  if (!name) return EMPTY_VALUE;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function powerBadge(name: string): string {
  return isPowerName(name) ? POWER_BADGES[name] : formatPowerName(name).slice(0, 2);
}

/** The powers in the catalog's order of size, smallest first. */
export function sortPowers(powers: readonly ContainerPower[]): ContainerPower[] {
  return [...powers].sort(
    (first, second) => first.price - second.price || first.ramSizeInGb - second.ramSizeInGb,
  );
}

/** "× 1 node", "× 3 nodes". */
export function formatNodes(scale: number): string {
  return `× ${scale} ${scale === 1 ? 'node' : 'nodes'}`;
}

/**
 * The summary line: "Micro (1 GB RAM, 0.25 vCPUs) × 1 node". Without the catalog entry only
 * the power name and scale are known.
 */
export function formatCapacity(
  powerName: string | null,
  scale: number,
  power: ContainerPower | undefined,
): string {
  const name = formatPowerName(powerName);
  const resources = power
    ? ` (${formatMemory(power.ramSizeInGb)} RAM, ${formatVcpus(power.cpuCount)})`
    : '';
  return `${name}${resources} ${formatNodes(scale)}`;
}

/** The captured cost line writes "$ 10 USD", with a space after the dollar sign. */
export function formatMonthlyCost(price: number, scale: number): string {
  return `$ ${amountFormatter.format(price * scale)} USD`;
}

const WHITESPACE = /\s/;
const NEEDS_QUOTES = /[\s"']/;

/**
 * Splits a launch command the way a shell does for simple cases: on whitespace, with single or
 * double quotes keeping spaces in a part (`nginx -g "daemon off;"`). There are no escapes.
 * Returns null when a quote is not closed.
 */
export function parseCommand(text: string): string[] | null {
  const parts: string[] = [];
  let current = '';
  let hasPart = false;
  let quote: string | null = null;
  for (const character of text) {
    if (quote) {
      if (character === quote) quote = null;
      else current += character;
    } else if (character === '"' || character === "'") {
      quote = character;
      hasPart = true;
    } else if (WHITESPACE.test(character)) {
      if (hasPart) parts.push(current);
      current = '';
      hasPart = false;
    } else {
      current += character;
      hasPart = true;
    }
  }
  if (quote) return null;
  if (hasPart) parts.push(current);
  return parts;
}

/** The inverse of parseCommand: parts with spaces or quotes are quoted. */
export function formatCommand(parts: readonly string[]): string {
  return parts
    .map((part) => {
      if (part !== '' && !NEEDS_QUOTES.test(part)) return part;
      return part.includes('"') ? `'${part}'` : `"${part}"`;
    })
    .join(' ');
}
