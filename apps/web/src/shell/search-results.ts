import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import { searchServices, serviceRegistry } from '../services/registry';
import type { ServiceDefinition } from '../services/types';

/** A page that a service lists in its side navigation; the console calls these features. */
export interface FeatureResult {
  text: string;
  href: string;
  service: ServiceDefinition;
}

export interface SearchResults {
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

/** Lower is better: the name starts with the search text, contains its words, or neither. */
function rankFeature(feature: FeatureResult, words: readonly string[]): number {
  if (feature.text.toLowerCase().startsWith(words.join(' '))) {
    return 0;
  }
  return containsEveryWord(feature.text, words) ? 1 : 2;
}

/** A feature also matches by its service, so "sqs queues" and "lambda" find something. */
function searchFeatures(searchText: string): FeatureResult[] {
  const words = searchText.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }
  return FEATURES.filter(({ text, service }) =>
    containsEveryWord(`${text} ${service.name} ${service.fullName}`, words),
  ).sort((first, second) => rankFeature(first, words) - rankFeature(second, words));
}

export function searchConsole(searchText: string): SearchResults {
  return { services: searchServices(searchText), features: searchFeatures(searchText) };
}
