import Autosuggest, { type AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { serviceIconUrl } from '../components/service-icons';
import type { ServiceDefinition } from '../services/types';
import { searchConsole, type FeatureResult } from './search-results';

/** Keeps the list short for a text that matches almost every page, such as one letter. */
const MAX_LISTED_FEATURES = 20;

interface SearchOption extends AutosuggestProps.Option {
  value: string;
  path: string;
}

interface SearchOptionGroup {
  label: string;
  options: SearchOption[];
}

/**
 * Several results can lead to one path (a service and its first page, or a page that two services
 * link to), so the value of an option also names the group and the service.
 */
function toOptionValue(group: 'service' | 'feature', serviceId: string, path: string): string {
  return `${group}:${serviceId}:${path}`;
}

function toServiceOption(service: ServiceDefinition): SearchOption {
  return {
    value: toOptionValue('service', service.id, service.homePath),
    path: service.homePath,
    label: service.name,
    description: service.description,
    labelTag: service.fullName,
    iconUrl: serviceIconUrl(service.icon),
    iconAlt: '',
  };
}

function toFeatureOption({ text, href, service }: FeatureResult): SearchOption {
  return {
    value: toOptionValue('feature', service.id, href),
    path: href,
    label: text,
    description: `${service.name} feature`,
    iconUrl: serviceIconUrl(service.icon),
    iconAlt: '',
  };
}

function toOptions(searchText: string): SearchOptionGroup[] {
  const { services, features } = searchConsole(searchText);
  const featureCount =
    features.length > MAX_LISTED_FEATURES
      ? `first ${MAX_LISTED_FEATURES} of ${features.length}`
      : features.length;
  return [
    { label: `Services (${services.length})`, options: services.map(toServiceOption) },
    {
      label: `Features (${featureCount})`,
      options: features.slice(0, MAX_LISTED_FEATURES).map(toFeatureOption),
    },
  ].filter((group) => group.options.length > 0);
}

/** Search of the top bar: services, and the pages of their side navigations. */
export function ServiceSearch() {
  const [searchText, setSearchText] = useState('');
  const navigate = useNavigate();
  const options = toOptions(searchText);
  const results = options.flatMap((group) => group.options);

  /** Without a chosen option, Enter hands over the typed text; it then opens the first result. */
  function openResult(value: string): void {
    const chosen = results.find((option) => option.value === value);
    const result = chosen ?? (searchText.trim() ? results[0] : undefined);
    if (!result) return;
    setSearchText('');
    navigate(result.path);
  }

  return (
    <Autosuggest
      value={searchText}
      options={options}
      // The search also matches names that an option does not show, which the built-in filter ignores
      filteringType="manual"
      hideEnteredTextOption
      placeholder="Search"
      ariaLabel="Search services and features"
      // "empty" shows only while nothing is typed
      finishedText={options.length === 0 ? 'No matching services or features' : undefined}
      onChange={({ detail }) => setSearchText(detail.value)}
      onSelect={({ detail }) => openResult(detail.value)}
    />
  );
}
