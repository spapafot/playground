import { useNavigate } from 'react-router-dom';

import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { endpointServicePaths } from '../vpc-paths';
import {
  AcceptanceDialog,
  AddressTypesDialog,
  DeleteDialog,
  PrivateDnsDialog,
  VerifyDomainDialog,
} from './endpoint-service-dialogs';
import { loadBalancerTypeOf } from './endpoint-service-format';
import { LOAD_BALANCERS_SEGMENT, LOAD_BALANCERS_TITLE } from './endpoint-service-pages';
import type { EndpointServiceSummary } from './endpoint-services-api';

function getPrivateDnsDisabledReason(service: EndpointServiceSummary): string | undefined {
  return loadBalancerTypeOf(service) === 'gateway'
    ? 'Only a service on Network Load Balancers has a private DNS name.'
    : undefined;
}

function getVerifyDisabledReason(service: EndpointServiceSummary): string | undefined {
  const reason = getPrivateDnsDisabledReason(service);
  if (reason) return reason;
  if (!service.privateDnsName) return 'The service has no private DNS name.';
  return service.privateDnsVerification?.state === 'verified'
    ? 'The domain is verified already.'
    : undefined;
}

export function useEndpointServiceActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<EndpointServiceSummary>> {
  const navigate = useNavigate();
  return [
    {
      id: 'load-balancers',
      text: LOAD_BALANCERS_TITLE,
      onSelect: ({ serviceId }) =>
        navigate(endpointServicePaths.subpage(serviceId, LOAD_BALANCERS_SEGMENT)),
    },
    {
      id: 'acceptance',
      text: 'Modify endpoint acceptance setting',
      renderDialog: (service, close) => <AcceptanceDialog service={service} onDismiss={close} />,
    },
    {
      id: 'private-dns-name',
      text: 'Modify private DNS name',
      getDisabledReason: getPrivateDnsDisabledReason,
      renderDialog: (service, close) => <PrivateDnsDialog service={service} onDismiss={close} />,
    },
    {
      id: 'verify-domain',
      text: 'Verify domain ownership for private DNS name',
      getDisabledReason: getVerifyDisabledReason,
      renderDialog: (service, close) => <VerifyDomainDialog service={service} onDismiss={close} />,
    },
    {
      id: 'address-types',
      text: 'Modify supported IP address types',
      renderDialog: (service, close) => <AddressTypesDialog service={service} onDismiss={close} />,
    },
    manageTagsAction((service) => service.serviceId, ['endpoint-services']),
    {
      id: 'delete',
      text: 'Delete endpoint service',
      renderDialog: (service, close) => (
        <DeleteDialog service={service} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
