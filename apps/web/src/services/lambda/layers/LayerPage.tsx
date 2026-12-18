import { Navigate, useParams } from 'react-router-dom';

import { QueryState, ResourceNotFound } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { useLayerVersions } from './layers-api';

/** A layer has no page of its own: its address opens the newest version, as the list does. */
export function LayerPage() {
  const { layer: layerName = '' } = useParams();
  const query = useLayerVersions(layerName);
  return (
    <QueryState query={query} resourceLabel="layer">
      {(versions) => {
        if (versions.length === 0) {
          return (
            <ResourceNotFound
              resourceLabel="layer"
              target={{ name: layerName, backHref: lambdaPaths.layers, backText: 'Go to Layers' }}
            />
          );
        }
        const newest = Math.max(...versions.map((item) => item.version));
        return <Navigate replace to={lambdaPaths.layerVersion(layerName, newest)} />;
      }}
    </QueryState>
  );
}
