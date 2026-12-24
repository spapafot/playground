import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { routeServerPaths } from '../vpc-paths';
import { parseAsn } from './route-server-form';
import { useCreateRouteServer } from './route-servers-queries';
import { AsnField, PersistRoutesFields } from './RouteServerFields';

export function CreateRouteServerPage() {
  const [asn, setAsn] = useState('');
  const [persistRoutesDuration, setPersistRoutesDuration] = useState<number | null>(null);

  function toSettings() {
    const amazonSideAsn = parseAsn(asn);
    return amazonSideAsn === null ? null : { amazonSideAsn, persistRoutesDuration };
  }

  return (
    <CreateResourceForm
      resourceType="route server"
      description="A route server learns routes from the network appliances of a VPC and puts them into its route tables."
      paths={routeServerPaths}
      emulatorLimit="route-servers"
      namePlaceholder="my-route-server-01"
      creation={useCreateRouteServer()}
      toSettings={toSettings}
      getId={(routeServer) => routeServer.routeServerId}
    >
      {(showErrors) => [
        <AsnField
          key="asn"
          label="Amazon side ASN"
          value={asn}
          placeholder="65001"
          showErrors={showErrors}
          onChange={setAsn}
        />,
        <PersistRoutesFields
          key="persist-routes"
          duration={persistRoutesDuration}
          onChange={setPersistRoutesDuration}
        />,
      ]}
    </CreateResourceForm>
  );
}
