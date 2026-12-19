import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';
import { graphSource, readGraphSource, type ClassicGraph } from './classic-graph';

const EDITOR_HEIGHT_PX = 360;

interface GraphSourceTabProps {
  graph: ClassicGraph;
  onChange: (graph: ClassicGraph) => void;
}

/**
 * The Source tab (built without a capture): the graph as the JSON of a dashboard metric widget.
 * Edits replace the graph when "Update graph" finds them valid. The parent remounts the tab when
 * the graph changes elsewhere, so the editor starts from the current graph.
 */
export function GraphSourceTab({ graph, onChange }: GraphSourceTabProps) {
  const [source, setSource] = useState(() => graphSource(graph));
  const [error, setError] = useState<string | null>(null);

  function update(): void {
    const result = readGraphSource(source);
    if (result.error !== undefined) {
      setError(result.error);
      return;
    }
    setError(null);
    onChange(result.graph);
  }

  return (
    <SpaceBetween size="s">
      <Box variant="p" color="text-body-secondary">
        The graph as the JSON of a dashboard metric widget. Paste it into a dashboard widget&apos;s
        source, or edit it here and update the graph.
      </Box>
      <JsonEditor
        value={source}
        onChange={(value) => {
          setSource(value);
          setError(null);
        }}
        ariaLabel="Graph source"
        height={EDITOR_HEIGHT_PX}
        errorText={error ?? undefined}
      />
      <SpaceBetween direction="horizontal" size="xs">
        <Button onClick={() => setSource(graphSource(graph))}>Reset</Button>
        <Button variant="primary" onClick={update}>
          Update graph
        </Button>
      </SpaceBetween>
    </SpaceBetween>
  );
}
