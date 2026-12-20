import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { graphTimeWindow, type GraphTimeRange } from '../../time-range/graph-time-range';
import type { JsonObject } from '../json-values';
import { MarkdownText } from '../widgets/MarkdownText';
import { callCustomWidget, widgetTimeRange, type CustomWidgetResult } from './custom-widget';
import { paramsFromDocumentation } from './documentation-params';

/** The widget id the console's add-widget flow sends, as Preview does. */
const EDITOR_WIDGET_ID = 'widget-preview';

interface CustomWidgetDocumentationProps {
  /** A valid function name or ARN. */
  endpoint: string;
  range: GraphTimeRange;
  /** The parameters the documentation's YAML example gives. */
  onParams: (params: JsonObject) => void;
}

/**
 * Get documentation: calls the function with `{ "describe": true }` and shows the Markdown it
 * returns. Its first ```yaml block fills in the parameters, as in the console.
 */
export function CustomWidgetDocumentation({
  endpoint,
  range,
  onParams,
}: CustomWidgetDocumentationProps) {
  const dashboardName = useParams().dashboard ?? '';
  const describe = useMutation<CustomWidgetResult, ApiError, string>({
    mutationFn: (functionEndpoint) =>
      callCustomWidget({
        endpoint: functionEndpoint,
        params: { describe: true },
        widgetContext: {
          dashboardName,
          widgetId: EDITOR_WIDGET_ID,
          title: '',
          timeRange: widgetTimeRange(range),
          period: graphTimeWindow(range).period,
          isAutoPeriod: true,
          width: 0,
          height: 0,
        },
      }),
    onSuccess: (result) => {
      const params = documentationText(result);
      const example = params === null ? null : paramsFromDocumentation(params);
      if (example !== null) onParams(example);
    },
  });
  // Documentation of a function chosen before stays hidden once another one is chosen
  const isCurrent = describe.variables === endpoint;

  return (
    <SpaceBetween size="s">
      <Button loading={describe.isPending} onClick={() => describe.mutate(endpoint)}>
        Get documentation
      </Button>
      {isCurrent && describe.error !== null && (
        <Alert type="error" header="The function could not be called.">
          {describe.error.message}
        </Alert>
      )}
      {isCurrent && describe.data !== undefined && <DocumentationView result={describe.data} />}
    </SpaceBetween>
  );
}

/** The Markdown a function answered; a function without a describe answer returns its HTML. */
function documentationText(result: CustomWidgetResult): string | null {
  return result.kind === 'html' || result.kind === 'markdown' ? result.content : null;
}

function DocumentationView({ result }: { result: CustomWidgetResult }) {
  if (result.kind === 'error') {
    return (
      <Alert type="error" header="The function returned an error.">
        {result.errorType ? `${result.errorType}: ${result.message}` : result.message}
      </Alert>
    );
  }
  const text = documentationText(result);
  const hasExample = text !== null && paramsFromDocumentation(text) !== null;
  return (
    <Container header={<Header variant="h3">Documentation</Header>}>
      <SpaceBetween size="s">
        {text === null ? (
          <pre className="lc-cw-custom-widget-json">{result.content}</pre>
        ) : text.trim() === '' ? (
          <Box color="text-body-secondary">The function returned no documentation.</Box>
        ) : (
          <MarkdownText markdown={text} />
        )}
        {hasExample ? (
          <Box color="text-body-secondary">
            The parameters were filled in from the documentation&apos;s example.
          </Box>
        ) : null}
      </SpaceBetween>
    </Container>
  );
}
