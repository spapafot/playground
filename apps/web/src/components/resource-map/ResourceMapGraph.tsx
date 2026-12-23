import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  connectedNodeIds,
  type GraphColumn,
  type GraphEdge,
  type GraphNode,
  groupNodes,
  type ResourceMapGraphModel,
} from './resource-map-graph';
import { ResourceMapNode } from './ResourceMapNode';
import './resource-map-graph.css';

interface ResourceMapGraphProps {
  model: ResourceMapGraphModel;
  /** The detail line and the status of each node. */
  showDetails?: boolean;
  /** Columns closer together, for a map that shares the page with a form. */
  isNarrow?: boolean;
  /** The columns share the width and long labels wrap, for a map with many columns. */
  fitsWidth?: boolean;
}

interface Line extends GraphEdge {
  path: string;
}

const NO_NODES: ReadonlySet<string> = new Set();

/** A curve from the right middle of one node to the left middle of the next column's node. */
function curveBetween(from: DOMRect, to: DOMRect, origin: DOMRect): string {
  const startX = from.right - origin.left;
  const startY = from.top + from.height / 2 - origin.top;
  const endX = to.left - origin.left;
  const endY = to.top + to.height / 2 - origin.top;
  const bend = (endX - startX) / 2;
  return `M ${startX} ${startY} C ${startX + bend} ${startY}, ${endX - bend} ${endY}, ${endX} ${endY}`;
}

interface MapColumnProps {
  column: GraphColumn;
  renderNode: (node: GraphNode) => ReactNode;
}

function MapColumn({ column, renderNode }: MapColumnProps) {
  const title = column.showCount ? `${column.title} (${column.nodes.length})` : column.title;
  return (
    <section className="playground-map-graph-column" aria-label={title}>
      <div className="playground-map-graph-column-header">
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <Box variant="h4" padding="n">
            {title}
          </Box>
          {column.titleAction}
        </SpaceBetween>
        {column.description && (
          <Box variant="small" color="text-body-secondary">
            {column.description}
          </Box>
        )}
      </div>
      {column.nodes.length === 0 && column.empty && (
        <Box color="text-body-secondary">{column.empty}</Box>
      )}
      {groupNodes(column.nodes).map(({ heading, nodes }) => (
        <div key={heading ?? ''} className="playground-map-graph-group">
          {heading && (
            <Box variant="h5" padding={{ bottom: 'xxs' }}>
              {heading}
            </Box>
          )}
          <ul className="playground-map-graph-nodes">{nodes.map(renderNode)}</ul>
        </div>
      ))}
    </section>
  );
}

/**
 * The console's resource map: columns of toggle-button nodes with curved connector lines.
 * Hovering, focusing or pressing a node highlights its chain (connectedNodeIds). The lines are
 * measured from the nodes' positions and drawn again when the map resizes.
 */
export function ResourceMapGraph({
  model,
  showDetails = true,
  isNarrow = false,
  fitsWidth = false,
}: ResourceMapGraphProps) {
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
    setLines(
      model.edges.flatMap((edge): Line[] => {
        const from = elementsRef.current.get(edge.from);
        const to = elementsRef.current.get(edge.to);
        if (!from || !to) return [];
        const path = curveBetween(from.getBoundingClientRect(), to.getBoundingClientRect(), origin);
        return [{ ...edge, path }];
      }),
    );
  }, [model]);

  // The details move the nodes, and the map itself keeps its size when another column is taller
  useLayoutEffect(() => {
    measureLines();
  }, [measureLines, showDetails]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    // jsdom has no ResizeObserver; the lines there are not drawn anyway
    if (!container || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measureLines);
    observer.observe(container);
    return () => observer.disconnect();
  }, [measureLines]);

  const activeId = hoveredId ?? focusedId ?? pressedId;
  const highlighted = useMemo(
    () => (activeId ? connectedNodeIds(model.edges, activeId) : NO_NODES),
    [model, activeId],
  );

  return (
    // The console keeps every node of a VPC on one line and lets the map scroll sideways
    <div className="playground-map-graph-scroll">
      <div
        className="playground-map-graph"
        ref={containerRef}
        data-active={activeId !== null}
        data-narrow={isNarrow}
        data-fits-width={fitsWidth}
      >
        <svg className="playground-map-graph-lines" aria-hidden="true">
          {lines.map((line) => (
            <path
              key={`${line.from}->${line.to}`}
              className="playground-map-graph-line"
              data-highlighted={highlighted.has(line.from) && highlighted.has(line.to)}
              data-only-highlighted={line.onlyWhenHighlighted === true}
              d={line.path}
            />
          ))}
        </svg>
        <div className="playground-map-graph-columns">
          {model.columns.map((column) => (
            <MapColumn
              key={column.title}
              column={column}
              renderNode={(node) => (
                <ResourceMapNode
                  key={node.id}
                  node={node}
                  isHighlighted={highlighted.has(node.id)}
                  isPressed={pressedId === node.id}
                  showDetails={showDetails}
                  registerElement={registerElement}
                  onHover={setHoveredId}
                  onFocusChange={setFocusedId}
                  onPress={setPressedId}
                />
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
