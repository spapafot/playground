import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import { serviceRegistry } from '../services/registry';
import type { ServiceDefinition } from '../services/types';

/** A page that a service lists in its side navigation; the console calls these features. */
export interface FeatureResult {
  text: string;
  href: string;
  service: ServiceDefinition;
}

export interface SearchResults {
  /** Every match, best first; every service while nothing is typed. */
  services: ServiceDefinition[];
  /** Every match, best first. */
  features: FeatureResult[];
}

interface NavigationLink {
  text: string;
  href: string;
}

function collectLinks(items: ReadonlyArray<SideNavigationProps.Item>): NavigationLink[] {
  return items.flatMap((item) => [
    ...('href' in item ? [{ text: item.text, href: item.href }] : []),
    ...('items' in item ? collectLinks(item.items) : []),
  ]);
}

/** A link to the home page of another service leads to that service, not to a feature. */
function isLinkToOtherService({ href }: NavigationLink, service: ServiceDefinition): boolean {
  return serviceRegistry.some((other) => other.id !== service.id && other.homePath === href);
}

const FEATURES: readonly FeatureResult[] = serviceRegistry.flatMap((service) => {
  const links = collectLinks(service.navItems).filter(
    (link) => !isLinkToOtherService(link, service),
  );
  const linksByHref = new Map(links.map((link) => [link.href, link]));
  return [...linksByHref.values()].map((link) => ({ ...link, service }));
});

function containsEveryWord(text: string, words: readonly string[]): boolean {
  const normalizedText = text.toLowerCase();
  return words.every((word) => normalizedText.includes(word));
}

/** Lower is better: a name starts with the search text, contains its words, or neither. */
function rankNames(names: readonly string[], words: readonly string[]): number {
  if (names.some((name) => name.toLowerCase().startsWith(words.join(' ')))) {
    return 0;
  }
  return names.some((name) => containsEveryWord(name, words)) ? 1 : 2;
}

/** What the short names of these services stand for. The pages of the console never write it out. */
const WRITTEN_OUT_NAMES: Readonly<Record<string, string>> = {
  ec2: 'Elastic Compute Cloud',
  iam: 'Identity and Access Management',
  rds: 'Relational Database Service',
  s3: 'Simple Storage Service',
  vpc: 'Virtual Private Cloud',
};

/** The short name, the one of the breadcrumbs, and the one of the Services menu and the titles. */
function serviceNames(service: ServiceDefinition): string[] {
  const writtenOutName = WRITTEN_OUT_NAMES[service.id];
  return [
    service.name,
    service.fullName,
    service.documentTitleName,
    ...(writtenOutName ? [writtenOutName] : []),
  ];
}

function searchServices(words: readonly string[]): ServiceDefinition[] {
  return serviceRegistry
    .filter((service) =>
      containsEveryWord([...serviceNames(service), service.description].join(' '), words),
    )
    .sort(
      (first, second) =>
        rankNames(serviceNames(first), words) - rankNames(serviceNames(second), words),
    );
}

/** A feature also matches by its service, so "sqs queues" and "lambda" find something. */
function searchFeatures(words: readonly string[]): FeatureResult[] {
  if (words.length === 0) {
    return [];
  }
  return FEATURES.filter(({ text, service }) =>
    containsEveryWord([text, ...serviceNames(service)].join(' '), words),
  ).sort((first, second) => rankNames([first.text], words) - rankNames([second.text], words));
}

export function searchConsole(searchText: string): SearchResults {
  const words = searchText.toLowerCase().split(/\s+/).filter(Boolean);
  return { services: searchServices(words), features: searchFeatures(words) };
}

const MAX_TOP_FEATURES = 5;

/** The first pages of a service's side navigation, without the one that the service opens on. */
export function topFeatures(service: ServiceDefinition): FeatureResult[] {
  return FEATURES.filter(
    (feature) => feature.service.id === service.id && feature.href !== service.homePath,
  ).slice(0, MAX_TOP_FEATURES);
}

export type SearchGroupId = 'services' | 'features';

/** A result as the search panel lists it. */
export interface SearchOption {
  /**
   * Several results can lead to one path (a service and its first page, or a page that two services
   * link to), so the key also names the group and the service.
   */
  key: string;
  path: string;
  name: string;
  description: string;
  service: ServiceDefinition;
}

export interface SearchGroup {
  id: SearchGroupId;
  label: string;
  /** Every match, best first. */
  options: SearchOption[];
}

function toServiceOption(service: ServiceDefinition): SearchOption {
  return {
    key: `service:${service.id}`,
    path: service.homePath,
    name: service.documentTitleName,
    description: service.description,
    service,
  };
}

function toFeatureOption({ text, href, service }: FeatureResult): SearchOption {
  return {
    key: `feature:${service.id}:${href}`,
    path: href,
    name: text,
    description: `${service.documentTitleName} feature`,
    service,
  };
}

/** The results in the groups of the console; a group without a match is left out. */
export function searchGroups(searchText: string): SearchGroup[] {
  const { services, features } = searchConsole(searchText);
  const groups: SearchGroup[] = [
    { id: 'services', label: 'Services', options: services.map(toServiceOption) },
    { id: 'features', label: 'Features', options: features.map(toFeatureOption) },
  ];
  return groups.filter(({ options }) => options.length > 0);
}
