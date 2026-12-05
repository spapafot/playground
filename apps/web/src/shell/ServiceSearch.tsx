import Autosuggest from '@cloudscape-design/components/autosuggest';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { serviceIconUrl } from '../components/service-icons';
import { findServiceById, searchServices } from '../services/registry';

export function ServiceSearch() {
  const [searchText, setSearchText] = useState('');
  const navigate = useNavigate();

  const options = searchServices(searchText).map((service) => ({
    value: service.id,
    label: service.name,
    description: service.description,
    labelTag: service.fullName,
    iconUrl: serviceIconUrl(service.icon),
    iconAlt: '',
  }));

  function jumpToService(serviceId: string): void {
    const service = findServiceById(serviceId);
    if (!service) {
      return;
    }
    setSearchText('');
    navigate(service.homePath);
  }

  return (
    <Autosuggest
      value={searchText}
      options={options}
      // The registry search also matches descriptions, which the built-in filter ignores.
      filteringType="manual"
      hideEnteredTextOption
      placeholder="Search"
      ariaLabel="Search services"
      empty="No matching services"
      onChange={({ detail }) => setSearchText(detail.value)}
      onSelect={({ detail }) => jumpToService(detail.value)}
    />
  );
}
