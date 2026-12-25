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
  /** Every match, best first. The search box shows only the first ones. */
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

const FEATURES: readonly FeatureResult[] = serviceRegistry.flatMap((service) => {
  const linksByHref = new Map(collectLinks(service.navItems).map((link) => [link.href, link]));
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
