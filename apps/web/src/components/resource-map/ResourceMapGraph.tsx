import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import ToggleButton from '@cloudscape-design/components/toggle-button';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useFollowLink } from '../RouterLink';
import {
  connectedNodeIds,
  type GraphColumn,
  type GraphNode,
  type ResourceMapGraphModel,
} from './resource-map-graph';
import './resource-map-graph.css';

interface Line {
  from: string;
  to: string;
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

interface MapNodeProps {
  node: GraphNode;
  highlighted: boolean;
  pressed: boolean;
  registerElement: (id: string, element: HTMLDivElement | null) => void;
  onActiveChange: (id: string | null) => void;
  onPress: (pressed: boolean) => void;
}

function MapNode({
  node,
  highlighted,
  pressed,
  registerElement,
  onActiveChange,
  onPress,
}: MapNodeProps) {
  const followLink = useFollowLink();
  return (
    <li
      className="playground-map-graph-node"
      data-highlighted={highlighted}
      data-status={node.status?.type}
      onMouseEnter={() => onActiveChange(node.id)}
      onMouseLeave={() => onActiveChange(null)}
      onFocus={() => onActiveChange(node.id)}
      onBlur={() => onActiveChange(null)}
    >
      <div
        className="playground-map-graph-node-control"
        ref={(element) => registerElement(node.id, element)}
      >
        <ToggleButton pressed={pressed} onChange={({ detail }) => onPress(detail.pressed)}>
          {node.label}
        </ToggleButton>
        {node.href && (
          <Button
            variant="inline-icon"
            iconName="arrow-right"
            href={node.href}
            ariaLabel={`Open ${node.label}`}
            onFollow={followLink}
          />
        )}
      </div>
      {(node.status || node.detail) && (
        <div className="playground-map-graph-node-detail">
          {node.status && (
            <StatusIndicator type={node.status.type}>{node.status.text}</StatusIndicator>
          )}
          {node.detail && (
            <Box variant="small" color="text-body-secondary" display="block">
              {node.detail}
            </Box>
          )}
        </div>
      )}
    </li>
  );
}

function ColumnHeader({ column }: { column: GraphColumn }) {
  return (
    <SpaceBetween size="xxs">
      <Box variant="h4" padding="n">
        {column.title} ({column.nodes.length})
      </Box>
      {column.description && (
        <Box variant="small" color="text-body-secondary">
          {column.description}
        </Box>
      )}
    </SpaceBetween>
  );
}

/**
 * Columns of toggle-button nodes with curved connector lines. Hovering, focusing or pressing a
 * node highlights its chain. The lines are measured from the nodes' positions and drawn again
 * when the map resizes.
 */
export function ResourceMapGraph({ model }: { model: ResourceMapGraphModel }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const elementsRef = useRef(new Map<string, HTMLDivElement>());
  const [lines, setLines] = useState<Line[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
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

  useLayoutEffect(() => {
    measureLines();
    const container = containerRef.current;
    // jsdom has no ResizeObserver; the lines there are not drawn anyway
    if (!container || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measureLines);
    observer.observe(container);
    return () => observer.disconnect();
  }, [measureLines]);

  const activeId = hoveredId ?? pressedId;
  const highlighted = useMemo(
    () => (activeId ? connectedNodeIds(model.edges, activeId) : NO_NODES),
    [model, activeId],
  );

  return (
    // The console keeps every node on one line and lets the map scroll sideways
    <div className="playground-map-graph-scroll">
      <div className="playground-map-graph" ref={containerRef} data-active={activeId !== null}>
        <svg className="playground-map-graph-lines" aria-hidden="true">
          {lines.map((line) => (
            <path
              key={`${line.from}->${line.to}`}
              className="playground-map-graph-line"
              data-highlighted={highlighted.has(line.from) && highlighted.has(line.to)}
              d={line.path}
            />
          ))}
        </svg>
        <div
          className="playground-map-graph-columns"
          style={{
            gridTemplateColumns: `repeat(${model.columns.length}, minmax(184px, max-content))`,
          }}
        >
          {model.columns.map((column) => (
            <section
              key={column.title}
              className="playground-map-graph-column"
              aria-label={column.title}
            >
              <ColumnHeader column={column} />
              {column.nodes.length === 0 ? (
                <Box color="text-body-secondary" padding={{ top: 's' }}>
                  {column.empty}
                </Box>
              ) : (
                <ul className="playground-map-graph-nodes">
                  {column.nodes.map((node) => (
                    <MapNode
                      key={node.id}
                      node={node}
                      highlighted={highlighted.has(node.id)}
                      pressed={pressedId === node.id}
                      registerElement={registerElement}
                      onActiveChange={setHoveredId}
                      onPress={(pressed) => setPressedId(pressed ? node.id : null)}
                    />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
