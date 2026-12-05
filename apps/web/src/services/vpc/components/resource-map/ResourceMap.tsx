import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import ToggleButton from '@cloudscape-design/components/toggle-button';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useFollowLink } from '../../../../components/RouterLink';
import {
  connectedNodeIds,
  isEdgeHighlighted,
  type ResourceMapModel,
  type ResourceMapNode,
  subnetCount,
} from './resource-map-model';
import './resource-map.css';

/** "details": the VPC details tab and split panel; "preview": Create VPC's Preview. */
export type ResourceMapVariant = 'details' | 'preview';

interface ResourceMapProps {
  model: ResourceMapModel;
  variant: ResourceMapVariant;
  showDetails: boolean;
  /** Preview only: the "Show details" link button next to the VPC column title. */
  onShowDetailsChange?: (showDetails: boolean) => void;
}

interface Line {
  key: string;
  from: string;
  to: string;
  path: string;
}

const EMPTY_HIGHLIGHT: ReadonlySet<string> = new Set();

/** The column titles as captured: 03 capitalises "Network Connections", the Preview does not. */
function columnTitles(model: ResourceMapModel, variant: ResourceMapVariant) {
  return {
    subnets: `Subnets (${subnetCount(model)})`,
    routeTables: `Route tables (${model.routeTables.length})`,
    connections: `${variant === 'details' ? 'Network Connections' : 'Network connections'} (${
      model.connections.length
    })`,
  };
}

/** A curve from the right middle of one node to the left middle of the next column's node. */
function curveBetween(from: DOMRect, to: DOMRect, origin: DOMRect): string {
  const startX = from.right - origin.left;
  const startY = from.top + from.height / 2 - origin.top;
  const endX = to.left - origin.left;
  const endY = to.top + to.height / 2 - origin.top;
  const bend = (endX - startX) / 2;
  return `M ${startX} ${startY} C ${startX + bend} ${startY}, ${endX - bend} ${endY}, ${endX} ${endY}`;
}

interface NodeProps {
  node: ResourceMapNode;
  badge?: string;
  highlighted: boolean;
  pressed: boolean;
  showDetails: boolean;
  registerElement: (id: string, element: HTMLDivElement | null) => void;
  onHover: (id: string | null) => void;
  onFocusChange: (id: string | null) => void;
  onPress: (id: string, pressed: boolean) => void;
}

function MapNode({
  node,
  badge,
  highlighted,
  pressed,
  showDetails,
  registerElement,
  onHover,
  onFocusChange,
  onPress,
}: NodeProps) {
  const followLink = useFollowLink();
  return (
    <div
      className="playground-resource-map-node"
      data-highlighted={highlighted}
      data-testid={`resource-map-node-${node.id}`}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onFocusChange(node.id)}
      onBlur={() => onFocusChange(null)}
    >
      <div
        className="playground-resource-map-node-control"
        ref={(element) => registerElement(node.id, element)}
      >
        <ToggleButton pressed={pressed} onChange={({ detail }) => onPress(node.id, detail.pressed)}>
          {badge && (
            <span
              className="playground-resource-map-zone-badge"
              data-kind={node.subnetKind ?? 'public'}
              aria-hidden="true"
            >
              {badge.toUpperCase()}
            </span>
          )}
          {node.label}
        </ToggleButton>
        {node.href && (
          <Button
            variant="inline-icon"
            iconName="arrow-right"
            href={node.href}
            ariaLabel={`Open ${node.id}`}
            onFollow={followLink}
          />
        )}
      </div>
      {showDetails && node.detail && (
        <div className="playground-resource-map-node-detail">
          <Box variant="small" color="text-body-secondary">
            {node.detail}
          </Box>
        </div>
      )}
    </div>
  );
}

interface ColumnProps {
  title: string;
  description?: string;
  titleAction?: ReactNode;
  children: ReactNode;
}

function Column({ title, description, titleAction, children }: ColumnProps) {
  return (
    <section className="playground-resource-map-column" aria-label={title}>
      <div className="playground-resource-map-column-header">
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <Box variant="h4" padding="n">
            {title}
          </Box>
          {titleAction}
        </SpaceBetween>
        {description && (
          <Box variant="small" color="text-body-secondary">
            {description}
          </Box>
        )}
      </div>
      {children}
    </section>
  );
}

/**
 * The console's resource map: four columns of toggle-button nodes with curved connector lines.
 * Hovering, focusing or pressing a node highlights its chain (connectedNodeIds). The lines are
 * measured from the nodes' positions and redrawn when the map resizes.
 */
export function ResourceMap({
  model,
  variant,
  showDetails,
  onShowDetailsChange,
}: ResourceMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const elementsRef = useRef(new Map<string, HTMLDivElement>());
  const [lines, setLines] = useState<Line[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [pressedId, setPressedId] = useState<string | null>(null);

  const registerElement = useCallback((id: string, element: HTMLDivElement | null) => {
    if (element) elementsRef.current.set(id, element);
    else elementsRef.current.delete(id);
  }, []);

  const measureLines = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const origin = container.getBoundingClientRect();
    const measured = model.edges.flatMap((edge): Line[] => {
      const from = elementsRef.current.get(edge.from);
      const to = elementsRef.current.get(edge.to);
      if (!from || !to) return [];
      const path = curveBetween(from.getBoundingClientRect(), to.getBoundingClientRect(), origin);
      return [{ key: `${edge.from}->${edge.to}`, from: edge.from, to: edge.to, path }];
    });
    setLines(measured);
  }, [model]);

  useLayoutEffect(() => {
    measureLines();
  }, [measureLines, showDetails]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    // jsdom has no ResizeObserver; the lines there are not drawn anyway
    if (!container || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measureLines());
    observer.observe(container);
    return () => observer.disconnect();
  }, [measureLines]);

  const activeId = hoveredId ?? focusedId ?? pressedId;
  const highlighted = useMemo(
    () => (activeId ? connectedNodeIds(model, activeId) : EMPTY_HIGHLIGHT),
    [model, activeId],
  );

  function renderNode(node: ResourceMapNode, badge?: string) {
    return (
      <MapNode
        key={node.id}
        node={node}
        badge={badge}
        highlighted={highlighted.has(node.id)}
        pressed={pressedId === node.id}
        showDetails={showDetails}
        registerElement={registerElement}
        onHover={setHoveredId}
        onFocusChange={setFocusedId}
        onPress={(id, pressed) => setPressedId(pressed ? id : null)}
      />
    );
  }

  const titles = columnTitles(model, variant);
  const isDetails = variant === 'details';

  return (
    // The console keeps every node on one line and lets the map scroll sideways
    <div className="playground-resource-map-scroll">
      <div
        className="playground-resource-map"
        ref={containerRef}
        data-active={activeId !== null}
        data-variant={variant}
      >
        <svg className="playground-resource-map-lines" aria-hidden="true">
          {lines.map((line) => (
            <path
              key={line.key}
              className="playground-resource-map-line"
              data-highlighted={isEdgeHighlighted(line, highlighted)}
              data-from-vpc={line.from === model.vpc.id}
              d={line.path}
            />
          ))}
        </svg>
        <div className="playground-resource-map-columns">
          <Column
            title="VPC"
            description={isDetails ? 'Your AWS virtual network' : undefined}
            titleAction={
              onShowDetailsChange && (
                <Button
                  variant="inline-link"
                  formAction="none"
                  onClick={() => onShowDetailsChange(!showDetails)}
                >
                  {showDetails ? 'Hide details' : 'Show details'}
                </Button>
              )
            }
          >
            <div className="playground-resource-map-nodes">{renderNode(model.vpc)}</div>
          </Column>
          <Column
            title={titles.subnets}
            description={isDetails ? 'Subnets within this VPC' : undefined}
          >
            {model.zoneGroups.map((group) => (
              <div key={group.zone} className="playground-resource-map-zone">
                <Box variant="h5" padding={{ bottom: 'xxs' }}>
                  {group.zone}
                </Box>
                <div className="playground-resource-map-nodes">
                  {group.subnets.map((subnet) => renderNode(subnet, group.zoneLetter))}
                </div>
              </div>
            ))}
          </Column>
          <Column
            title={titles.routeTables}
            description={isDetails ? 'Route network traffic to resources' : undefined}
          >
            <div className="playground-resource-map-nodes">
              {model.routeTables.map((table) => renderNode(table))}
            </div>
          </Column>
          <Column
            title={titles.connections}
            description={isDetails ? 'Connections to other networks' : undefined}
          >
            <div className="playground-resource-map-nodes">
              {model.connections.map((connection) => renderNode(connection))}
            </div>
          </Column>
        </div>
      </div>
    </div>
  );
}
