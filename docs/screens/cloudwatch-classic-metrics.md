# CloudWatch Classic metrics: math, queries, options and source

Metrics > Classic metrics beyond browsing (the page itself, its Browse tab and the namespace cards are in [cloudwatch.md](cloudwatch.md), "Metrics"). Everything here was built without a capture, from the console's conventions; this file replaces the "Left out" list and the y axis unit note of that section.

## Graph

- Header: the graph title ("Untitled graph", the metric name when one metric and nothing else is graphed, or the Source tab's `title`), the time range ("1h 3h 12h 1d 3d 1w" and "Custom" for an absolute range in UTC), "UTC timezone" and "Refresh".
- Drawn in the Options tab's graph type: Line, Stacked area, Number (latest value of each series), Bar (latest values) or Pie (latest values as shares).
- Y axis title: the Options tab's label, else the unit the graphed metrics share ("Milliseconds") when "Show units" is on. Only a graph of metrics alone shows a unit: a visible math, SEARCH, Metrics Insights or data source row hides it, and metrics with different units show none.
- Notes CloudWatch returns with a series (a data source's "Access denied", dropped points) show above the graph in a warning: "Some queries returned messages", one line "<label>: <message>" each.

## Tabs

"Browse (n)" | "Multi source query" | "Graphed metrics (n)" | "Options" | "Source". The Graphed metrics count is the number of rows, expressions included.

### Browse

- Beside the search: "Graph with SQL" and "Graph search".
- "Graph with SQL" opens "Add Metrics Insights query" with the builder filled in from the view: its namespace, its metric when the view holds one metric name, and Group by its dimension set.
- "Graph search" adds a SEARCH row for the view and opens Graphed metrics: `SEARCH('{"<namespace>","<dimension>"} <search text>', 'Average', 300)` in a dimension set, `SEARCH('Namespace="<namespace>" <search text>', 'Average', 300)` in a namespace, the search text alone at the top. Disabled without a namespace or text ("Open a namespace or enter a search first.") and when the text has a single quote ("A search can't hold a single quote.").

### Multi source query

- Description: "Graph data from a Lambda function. CloudWatch invokes it with the time range, the period and the arguments, and graphs the timestamps and values it returns. Playground adds the policy statement that lets CloudWatch invoke the function."
- "Data source" (Lambda function picker, "The Lambda function that returns the data."; error "Choose a Lambda function."), "Period" (1 minute to 1 day, 5 minutes first).
- "Arguments - optional" ("Passed to the function in order, with their types."): rows of Type (String, Number, Boolean) and Value; "Add argument", "Remove". Errors: "Enter a number, such as 5 or 2.5.", "Arguments cannot hold a single quote."
- "Label - optional" ("The function's own labels are used when this is empty."), "Query" (the LAMBDA expression, read-only), primary "Graph query".
- "Graph query" checks the function's resource-based policy and adds statement `playground-cloudwatch-data-source` (principal `lambda.datasource.cloudwatch.amazonaws.com`, `lambda:InvokeFunction`) when no statement allows that principal, then adds the row `LAMBDA('<function>', <arguments>)` and opens Graphed metrics. A failure shows the flash "The function could not be set up as a data source".

### Graphed metrics

- Header "Graphed metrics" with "Add math" and "Add query" (button dropdowns).
- "Add math": "Start with empty expression", then "Common": "Sum of all metrics: SUM", "Average of all metrics: AVG", "Minimum of all metrics: MIN", "Maximum of all metrics: MAX", "Standard deviation of all metrics: STDDEV", "Percentage of the first metric in the first two: m1 * 100 / (m1 + m2)" (needs two metrics), "Rate of change per second: RATE", "Difference from the previous value: DIFF", "Running sum: RUNNING_SUM", "Fill missing values with 0: FILL". Items that need a metric are disabled until one is graphed ("Graph a metric first."). New rows get the next free id "e1", "e2"...
- "Add query": "Metrics Insights query" opens the dialog below.
- Columns: Visible (checkbox "Show <label>") | Id | Label | Details | Statistic | Period | Actions (remove icon "Remove <label>"). Expression rows come first, then metrics ("m1", "m2"... in the order they were selected).
- Id, Label and Details are edited in place (pencil, "Submit edit", "Cancel edit"). Metric ids and details are fixed ("Metric ids stay as they are; expressions use them.", "Choose other metrics on the Browse tab."). An empty label falls back to the metric name (with dimension values when two metrics share a name) or the expression id.
- Details: the metric ("Lambda • Duration • FunctionName: orders") or the expression in code font. A row with an invalid or taken id or an empty expression shows a warning ("Enter an expression.", "Start with a lowercase letter; use letters, numbers and underscores.", "Another row uses this id.") and stays off the graph until fixed. Expressions can have up to 2,048 characters.
- Statistic and Period: selects for metrics; Period also for Metrics Insights and data source rows (5 minutes when added); "-" for math and SEARCH.

### Add Metrics Insights query dialog

- Header "Add Metrics Insights query". Segmented "Builder" / "Editor" (as Query Studio: the builder's query moves to an empty editor).
- Builder: Query Studio's builder (Namespace, Metric name, Statistic, Filter by, Group by, Order by, Limit) and the generated "SQL". Editor: "SQL query" ("A Metrics Insights SELECT statement..."); errors "Enter a query.", "A Metrics Insights query starts with SELECT.", "Queries can have up to 2,048 characters."
- "Label - optional" ("Grouped queries label each series with its dimension values when this is empty."). Footer "Cancel", primary "Add query".

### Options

- "Graph type": tiles Line ("Each series over time."), Stacked area, Number, Bar, Pie.
- "Left Y axis" (h3; for number, bar and pie: "The axis settings apply to line and stacked area graphs."): "Label - optional" ("Shown instead of the unit."), "Min - optional", "Max - optional" ("Enter a number.", "The maximum must be greater than the minimum."; an invalid bound waits until fixed), checkbox "Show units". One bound alone takes the other from the data.
- "Legend position" ("Line and stacked area graphs show a legend."): Bottom or Hidden. The console's "Right" is left out: Cloudscape charts draw the legend below.

### Source

- "The graph as the JSON of a dashboard metric widget. Paste it into a dashboard widget's source, or edit it here and update the graph."
- The JSON editor (aria-label "Graph source"), "Reset" and primary "Update graph". The JSON is the dashboard widget's properties: `metrics` (expression rows first, with `id`, `label`, `period` and `visible: false` when set; metric rows with `stat`, `period`, `id` when the graph has expressions), `view`/`stacked`, `region`, `stat`, `period`, `title` when set, `yAxis.left` (`label`, `min`, `max`, `showUnits: false`) and `legend.position` when not "bottom".
- Errors, under the editor: "The source is not valid JSON.", "The source must be a JSON object with a "metrics" list.", "Each "metrics" row must be a metric (...) or an expression (...).", ""view" must be "timeSeries", "singleValue", "bar" or "pie".", a statistic or period that GetMetricData refuses, an invalid or taken id, `yAxis.left` bounds that are not numbers or not in order, `legend.position` other than "bottom" or "hidden".

## Emulator behaviour

- Metric math works for the menu's functions and most others (ABS, LOG10, FLOOR, IF, SORT, SLICE, FIRST, REMOVE_EMPTY, TIME_SERIES, METRICS("m")). Functions that answer one number (PERIOD, MAX(m1), DATAPOINT_COUNT) fail with "The return value of the expression must be TimeSeries or Array[TimeSeries]"; FILL(m1, REPEAT) answers no points; ANOMALY_DETECTION_BAND answers two empty series. Errors come back as the graph's error ("Error in expression 'e1': Invalid syntax").
- SEARCH accepts a schema (`{"ns","Dim"}`), `Namespace="ns"` and plain terms; a single quote in a term can't be written in any escape. Metrics Insights queries without a period still answer.
- A labelled SEARCH or Metrics Insights query gives every series the label; the series stay separate.
- GetMetricData takes one Metrics Insights query per request ("Maximum number of queries (1) exceeded"), while metrics, SEARCH, data source and math queries share one. Playground sends each Metrics Insights query in its own request with the math that uses it, and merges the series. A math expression over two Metrics Insights queries can't be graphed; its row shows why.
- LAMBDA data sources: the emulator invokes the function only when its policy allows `lambda.datasource.cloudwatch.amazonaws.com`; otherwise the series is empty with "Access denied when getting data. Check that the Lambda function exists and it has a policy to authorize your access". A missing function or one that throws: "The Lambda function returned an error". The function gets `{"EventType":"GetMetricData","GetMetricDataRequest":{"StartTime":<epoch seconds>,"EndTime":<epoch seconds>,"Period":<seconds>,"Arguments":[...]}}` and must answer `{"MetricDataResults":[{"StatusCode":"Complete","Label":"...","Timestamps":[<epoch seconds>],"Values":[...]}]}`, one result per series. Timestamps must be the start rounded down to the minute plus multiples of the period; others are dropped with "One or more data points were dropped from the time series returned by the Lambda function as not aligned with request range and period". An `{"Error":{"Code":"...","Value":"..."}}` answer fails the whole graph with that message.
- Units come only from GetMetricStatistics (one call per graphed metric); a metric without data in the range has no unit.
