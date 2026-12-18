import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Icon from '@cloudscape-design/components/icon';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { SERVICE_ICONS, type ServiceIconRef } from '../../../components/service-icons';
import { useDestinations } from '../async-invocation/async-invocation-api';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import { describeResource } from '../resource-links';
import { describeTrigger } from '../triggers/describe-trigger';
import { useTriggers } from '../triggers/triggers-api';
import './function-detail.css';

const ICON_SIZE = 32;

/** The triggers or the destinations of one service share a box. */
interface ServiceGroup {
  serviceName: string;
  icon: ServiceIconRef | null;
  count: number;
}

function groupByService(
  resources: { serviceName: string; icon: ServiceIconRef | null }[],
): ServiceGroup[] {
  const groups = new Map<string, ServiceGroup>();
  for (const { serviceName, icon } of resources) {
    const count = (groups.get(serviceName)?.count ?? 0) + 1;
    groups.set(serviceName, { serviceName, icon, count });
  }
  return [...groups.values()];
}

interface ServiceColumnProps {
  groups: ServiceGroup[];
  href: string;
  addLabel: string;
  onAdd: () => void;
}

function ServiceColumn({ groups, href, addLabel, onAdd }: ServiceColumnProps) {
  return (
    <SpaceBetween size="xs">
      {groups.map(({ serviceName, icon, count }) => (
        <RouterLink key={serviceName} href={href}>
          <span className="lambda-diagram-box lambda-diagram-service">
            <span className="lambda-diagram-label">
              {icon && <ServiceIcon icon={icon} size={ICON_SIZE} />}
              <span>{serviceName}</span>
            </span>
            <span>({count})</span>
          </span>
        </RouterLink>
      ))}
      <Button iconName="add-plus" onClick={onAdd}>
        {addLabel}
      </Button>
    </SpaceBetween>
  );
}

interface ColumnProps {
  functionName: string;
  /** A published version shows its own triggers and destinations. */
  version: string | undefined;
}

function TriggerColumn({ functionName, version }: ColumnProps) {
  const navigate = useNavigate();
  const { triggers } = useTriggers(functionName, version);
  return (
    <ServiceColumn
      groups={groupByService(triggers.map(describeTrigger))}
      href={lambdaPaths.configuration(functionName, 'triggers', version)}
      addLabel="Add trigger"
      onAdd={() => navigate(lambdaPaths.addTrigger(functionName, version))}
    />
  );
}

function DestinationColumn({ functionName, version }: ColumnProps) {
  const navigate = useNavigate();
  const { data: destinations = [] } = useDestinations(functionName, version);
  const resources = destinations.map(
    ({ destinationArn }) =>
      describeResource(destinationArn) ?? { serviceName: 'Destination', icon: null },
  );
  return (
    <ServiceColumn
      groups={groupByService(resources)}
      href={lambdaPaths.configuration(functionName, 'destinations', version)}
      addLabel="Add destination"
      onAdd={() => navigate(lambdaPaths.addDestination(functionName, version))}
    />
  );
}

interface FunctionDiagramProps {
  functionDetail: FunctionDetail;
  /** The page shows a published version rather than the function. */
  isVersion: boolean;
}

export function FunctionDiagram({ functionDetail, isVersion }: FunctionDiagramProps) {
  const { functionName, layers, version } = functionDetail;
  const shownVersion = isVersion ? version : undefined;
  const codePath = isVersion
    ? lambdaPaths.version(functionName, version, 'code')
    : lambdaPaths.function(functionName, 'code');
  return (
    <div className="lambda-diagram" role="group" aria-label="Function diagram">
      <TriggerColumn functionName={functionName} version={shownVersion} />
      <div className="lambda-diagram-box lambda-diagram-function">
        <span className="lambda-diagram-label">
          <ServiceIcon icon={SERVICE_ICONS.lambda} size={ICON_SIZE} />
          <span>
            <Box variant="h3" margin="n">
              {functionName}
            </Box>
            {isVersion && (
              <Box variant="small" color="text-body-secondary">
                Version {version}
              </Box>
            )}
          </span>
        </span>
        {layers.length > 0 && (
          <span className="lambda-diagram-layers">
            <span className="lambda-diagram-label">
              <Icon name="multiscreen" />
              <RouterLink href={codePath}>Layers</RouterLink>
            </span>
            <span>({layers.length})</span>
          </span>
        )}
      </div>
      <DestinationColumn functionName={functionName} version={shownVersion} />
    </div>
  );
}
