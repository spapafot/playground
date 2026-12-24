import Button from '@cloudscape-design/components/button';
import { useMemo, type ReactNode } from 'react';

import type {
  GraphNode,
  ResourceMapGraphModel,
} from '../../../../components/resource-map/resource-map-graph';
import { ResourceMapGraph } from '../../../../components/resource-map/ResourceMapGraph';
import type { ResourceMapModel, ResourceMapNode } from './resource-map-model';

/** "details": the VPC details tab and split panel; "preview": Create VPC's Preview. */
export type ResourceMapVariant = 'details' | 'preview';

interface ResourceMapProps {
  model: ResourceMapModel;
  variant: ResourceMapVariant;
  showDetails: boolean;
  /** Preview only: the "Show details" link button next to the VPC column title. */
  onShowDetailsChange?: (showDetails: boolean) => void;
}

function toGraphNode({ id, label, detail, href }: ResourceMapNode): GraphNode {
  return { id, label, detail, href, linkName: id };
}

function toGraphModel(
  model: ResourceMapModel,
  variant: ResourceMapVariant,
  titleAction: ReactNode,
): ResourceMapGraphModel {
  const isDetails = variant === 'details';
  const describe = (text: string) => (isDetails ? text : undefined);
  return {
    columns: [
      {
        title: 'VPC',
        description: describe('Your AWS virtual network'),
        titleAction,
        nodes: [toGraphNode(model.vpc)],
      },
      {
        title: 'Subnets',
        showCount: true,
        description: describe('Subnets within this VPC'),
        nodes: model.zoneGroups.flatMap(({ zone, zoneLetter, subnets }) =>
          subnets.map((subnet) => ({
            ...toGraphNode(subnet),
            group: zone,
            badge: { text: zoneLetter.toUpperCase(), kind: subnet.subnetKind ?? 'public' },
          })),
        ),
      },
      {
        title: 'Route tables',
        showCount: true,
        description: describe('Route network traffic to resources'),
        nodes: model.routeTables.map(toGraphNode),
      },
      {
        // As captured: only the details tab capitalises "Connections"
        title: isDetails ? 'Network Connections' : 'Network connections',
        showCount: true,
        description: describe('Connections to other networks'),
        nodes: model.connections.map(toGraphNode),
      },
    ],
    // As captured, the lines from the VPC to its subnets show only in a highlighted chain
    edges: model.edges.map((edge) => ({
      ...edge,
      onlyWhenHighlighted: edge.from === model.vpc.id,
    })),
  };
}

/** The console's resource map of a VPC, or of the VPC that the form will create. */
export function ResourceMap({
  model,
  variant,
  showDetails,
  onShowDetailsChange,
}: ResourceMapProps) {
  const graph = useMemo(
    () =>
      toGraphModel(
        model,
        variant,
        onShowDetailsChange && (
          <Button
            variant="inline-link"
            formAction="none"
            onClick={() => onShowDetailsChange(!showDetails)}
          >
            {showDetails ? 'Hide details' : 'Show details'}
          </Button>
        ),
      ),
    [model, variant, showDetails, onShowDetailsChange],
  );
  return (
    <ResourceMapGraph model={graph} showDetails={showDetails} isNarrow={variant === 'preview'} />
  );
}
