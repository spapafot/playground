import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import ToggleButton from '@cloudscape-design/components/toggle-button';

import { useFollowLink } from '../RouterLink';
import type { GraphNode } from './resource-map-graph';

interface ResourceMapNodeProps {
  node: GraphNode;
  isHighlighted: boolean;
  isPressed: boolean;
  showDetails: boolean;
  /** The lines of the map start and end at this element. */
  registerElement: (id: string, element: HTMLDivElement | null) => void;
  onHover: (id: string | null) => void;
  onFocusChange: (id: string | null) => void;
  onPress: (id: string | null) => void;
}

function NodeDetails({ node }: { node: GraphNode }) {
  if (!node.status && !node.detail) return null;
  return (
    <div className="playground-map-graph-node-detail">
      {node.status && (
        <div>
          <StatusIndicator type={node.status.type}>{node.status.text}</StatusIndicator>
        </div>
      )}
      {node.detail && (
        <Box variant="small" color="text-body-secondary">
          {node.detail}
        </Box>
      )}
    </div>
  );
}

/** One resource of the map: a toggle button, the link to its page and its details. */
export function ResourceMapNode({
  node,
  isHighlighted,
  isPressed,
  showDetails,
  registerElement,
  onHover,
  onFocusChange,
  onPress,
}: ResourceMapNodeProps) {
  const followLink = useFollowLink();
  return (
    <li
      className="playground-map-graph-node"
      data-highlighted={isHighlighted}
      data-status={node.status?.type}
      data-testid={`resource-map-node-${node.id}`}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={({ target }) => {
        onFocusChange(node.id);
        // The browser leaves a node alone that the map shows in part. A press must not move it
        if (target.matches(':focus-visible')) {
          target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }}
      onBlur={() => onFocusChange(null)}
    >
      <div
        className="playground-map-graph-node-control"
        ref={(element) => registerElement(node.id, element)}
      >
        <ToggleButton
          pressed={isPressed}
          onChange={({ detail }) => onPress(detail.pressed ? node.id : null)}
        >
          {node.badge && (
            <span
              className="playground-map-graph-badge"
              data-kind={node.badge.kind}
              aria-hidden="true"
            >
              {node.badge.text}
            </span>
          )}
          {node.label}
        </ToggleButton>
        {node.href && (
          <Button
            variant="inline-icon"
            iconName="arrow-right"
            href={node.href}
            ariaLabel={`Open ${node.linkName ?? node.label}`}
            onFollow={followLink}
          />
        )}
      </div>
      {showDetails && <NodeDetails node={node} />}
    </li>
  );
}
