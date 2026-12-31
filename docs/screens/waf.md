# WAF & Shield screen specs

AWS WAF in its new console: "Protection packs (web ACLs)", where all work on a web ACL is in panels at the side. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/waf.md` records what is built and what is left out.

## Captures

The saved console pages are of 2026-12-29. They hold account values, so they are private: never copy a value from them. They show the list with its menu, the create page, the panels of a web ACL, the rule forms, the managed rule groups, the resources, the IP sets, the rule groups, the dashboard with its sampled requests, and the logging page with the form for a destination.

Built without a capture (from console conventions):

- What "Configure" of the default action and the pencil next to the description open.
- The list of custom response bodies with entries, and the form for an existing one.
- The form for an own rule group in a web ACL, and the settings of the request components and match types that the captures don't show open (oversize handling, fallbacks, included and excluded names).
- The capacity below a rule form.
- The dialogs for the body size limit and for disassociating a resource.
- The page and the edit page of a regex pattern set, which follow those of an IP set, the bulk field of both kinds, and the question before one entry is deleted.
- The panel with the details of a rule group.
- The dialog with one sampled request.
- On the logging page: what it shows once logging is on, the fields of a filter, the other destination types, the panels of "Sampled requests" and "CloudWatch metrics", and the questions before something is turned on or off.
- The scope on the create page, and its section "Customize protection pack (web ACL)" when it is open.

## Shared chrome

- **Name:** "WAF & Shield" in the side navigation, the breadcrumbs and the browser title. Services menu category "Security, Identity, & Compliance".
- **Side navigation:** the section "AWS WAF" with "Protection packs (web ACLs)", "IP sets", "Regex pattern sets" and "Rule groups".
- **Wording:** the console calls a web ACL "protection pack (web ACL)".
- **Left out everywhere:** the notices about prices and new features, everything about AI traffic, bots and monetization, and AWS Shield.

## Playground routes

| Path                                      | Page                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `/waf`                                    | Redirects to the list                                                    |
| `/waf/web-acls`                           | List of web ACLs                                                         |
| `/waf/web-acls?webAcl=<key>&panel=&item=` | The same list with a panel of the web ACL open; no `panel` = the first   |
| `/waf/web-acls/create`                    | Create protection pack (web ACL)                                         |
| `/waf/web-acls/<key>/dashboard`           | Dashboard; `?sampledRequests=open` opens it with the sampled requests    |
| `/waf/web-acls/<key>/logging`             | Configure logging; `?panel=destination`, `sampled-requests` or `metrics` |
| `/waf/ip-sets`                            | List of IP sets                                                          |
| `/waf/ip-sets/create`                     | Create IP set                                                            |
| `/waf/ip-sets/<key>`                      | One IP set                                                               |
| `/waf/ip-sets/<key>/edit`                 | Edit IP set                                                              |
| `/waf/regex-pattern-sets`                 | List of regex pattern sets, with the same three pages below it           |
| `/waf/rule-groups`                        | List of rule groups                                                      |
| `/waf/rule-groups?ruleGroup=<key>&panel=` | The same list with a panel of the rule group open                        |
| `/waf/rule-groups?panel=create`           | The same list with the panel for a new rule group open                   |

`<key>` is `regional/<name>/<id>` or `global/<name>/<id>`, as the ARN ends. The API uses the same three parts.

## Panels

- A panel is at the side, takes half of the window, and has no preferences. The side navigation closes while it is open. Its title is at the top; the way back, "Cancel" and the other buttons are in the content.
- **Its address is in the query of the list**, so a link, a reload and the back button work, and the list keeps its filter. Closing the panel takes it out of the address. An unknown name shows the first panel, a deleted web ACL "not found".
- **Unsaved input:** closing the panel, the back button, a reload, and every link, button and menu that leads to another panel or page ask first: "Leave page", "Are you sure that you want to leave the current page? The changes that you made won't be saved." with "Cancel" and "Leave" (convention). "Cancel" asks the same when the order of the rules was changed. So does a result of the service search. Going back several pages at once can lose the input, because the router can't hold a navigation.
- **Keyboard:** when a panel is replaced by the next one, that one takes the focus. After closing, the row of the panel has it.
- The breadcrumb adds the name of the web ACL while one of its panels is open.

## Every save

`UpdateWebACL` replaces the whole web ACL, and a request that leaves a field out clears it. So the API reads the web ACL again for every save, puts only the user's change on top and writes it back with the lock token of that read. Fields that no page shows stay, also those that the SDK doesn't know. The page sends the value that it was opened with: when that one setting, rule or response body was changed elsewhere meanwhile, nothing is saved, the page says so, and a second save replaces the new value. A change elsewhere to anything else is kept without a question. A write that somebody else overtakes (`WAFOptimisticLockException`) is tried again on the new state. Rule groups, IP sets and regex pattern sets work the same way.

## Protection packs (web ACLs)

- **H1:** "Resources and protection packs (web ACLs)", "View your secured assets and their active security controls."
- **Table:** "Protection packs (web ACLs) (n)" with "Info", "Use protection packs (web ACLs) to combine rules and rule sets that protect your infrastructure from threats." Refresh, "Actions", "Create protection pack (web ACL)".
- **Search:** "Search protection packs (web ACLs) by name, id, scope, etc." and the select "Region scope" with "CloudFront (Global) and Regional" (default), "CloudFront (Global)" and "Regional".
- **Columns:** Name, Rules ("3 rules"), Resources ("Manage"), Dashboard ("View"), Sampled requests ("View"), Logging & metrics ("Not enabled" or "Enabled"), Scope ("Regional" or "CloudFront (Global)"), ARN, ID. All but the last three are links.
- **Selection:** the chosen row is the one whose panel is open. Choosing another one opens its first panel.
- **Actions:** Manage (Manage details, Manage resources, Manage rules, Manage logging configuration, Manage custom response bodies), View (View dashboard, View sampled requests), "Delete protection pack (web ACL)".

## First panel

Title: the name. "JSON" downloads the web ACL as WAF stores it. ARN and Id with copy buttons. Cards: "Manage details", "Manage rules", "Manage custom response bodies", "Manage resources", "View dashboard, logs and sampled requests", "Configure logging and sampled requests", each with the console's text.

## Manage details

- Title "Manage `<name>` details". "Delete" is off while the web ACL protects a resource.
- **Protection pack (web ACL) details:** Description with a pencil, Protection pack (web ACL) ID, ARN, Scope, Capacity ("4 / 5000"), "Download protection pack (web ACL) as JSON".
- **Protection pack (web ACL) behavior:** "Default action" with the badges "Allow" or "Block" and "Default request handling" or "Custom response", "Configure"; "Default immunity time - optional" with "CAPTCHA" (60 to 259,200) and "Challenge" (300 to 259,200); "Token domains - optional", "No token domains", "Add token domain".
- **Tags (n):** read-only with "Find tags", as in the console.
- One "Save" for all fields. It sends only those that were changed. A stored value that the user left alone is never checked.
- **An own response** (Block) has a response code from 200 to 599, one of the custom response bodies, and headers. For the other actions the same place adds headers to the request.

## Rules

- **Manage rules for `<name>`:** "Rules are shown in ascending rule priority order.", each rule with its capacity ("2 WCU") and "Running in Count mode" when it only counts. "Add rule". "Edit rule order" shows drag handles, and "Save rule order" shares the priority numbers that the rules have now in the new order.
- **Add new rule for `<name>`:** "Custom rule", "AWS-managed rule group", "Custom rule group", each with the console's text, "Cancel", "Next". AWS Marketplace is left out.
- **Choose rule type for `<name>`:** "IP-based rule", "Geo-based rule", "Rate-based rule", "Custom rule".
- **Every rule form:** "Visual" and "JSON"; Action (Block, Challenge, CAPTCHA, Count, Allow, each with the console's text); Rule name; the statement; "Custom response - optional"; "Add labels - optional"; the capacity of the rule and of the web ACL with it; "Cancel", "Add rule" or "Delete" and "Save rule".
- **JSON and visual editor** carry their content over to each other. A rule that has a part without a field opens as JSON, "Visual" is off and says why, and a save sends that part unchanged. Settings without a field in a rule that can be shown, such as its immunity times or its metric, stay as they are. So the visual editor only opens a rule that it can write back exactly as it was.
- **IP-based:** "Use existing IP set" or "IP address version" and "IP addresses (CIDR format)", which go into a new IP set `<rule>-addresses` (the form says so). When there is an IP set with that name already, the save is refused and the message names it; "Negate statement (NOT)"; "Source IP address for origin".
- **Geo-based:** Country, "Negate statement (NOT)", "Source IP address for origin". It says that local requests count as the United States.
- **Rate-based:** Rate limit (10 to 2,000,000,000), Evaluation window (1, 2, 5 or 10 minutes), Request aggregation (Source IP address, IP address in header, Custom keys, Count all), "Scope of inspection and rate limiting" with the same statement editor as a custom rule. "Count all" needs a statement. Up to 5 custom keys, and an IP address only together with another one.
- **Statement and "Rule configuration"** are the two parts of every statement; the second one can be closed, and opens for an error.
- **Custom:** "If a request" (matches the statement, AND, OR, NOT), "Inspect" and the fields of the component, "Match type", "Text transformations". With AND and OR every statement can be negated on its own. AND inside OR is only for the JSON editor.
- **AWS-managed rule groups:** "Free" and "Paid" with the groups that the emulator lists. The form has Details with the version and, for some groups, a sentence about how they act locally, Inspection ("All requests" or "Match statement"), Rule overrides and Available labels. The name of the rule can be changed here (convention).
- **Own rule group:** the group, the override to Count and the overrides of its rules.
- **A new rule** comes after all others, unless its JSON has a priority.
- **Changed elsewhere:** the form shows the stored rule and offers to replace it. A deleted rule is added again as the last one. For the order, added rules go to the end of the user's order.

## Manage resources

- The protected resources with a radio button, their name and type. "Cancel", "Disassociate" (asks first, convention), "Add regional resources" or "Add CloudFront or Amplify resources" with the dialog of the create page. A distribution shows its name with its ID.
- **Web request body inspection:** "Body size limit", "The default is 8 KB for Application Load Balancer and 16 KB for other resources.", one line for every type that the web ACL protects, with a pencil that opens a select (convention).
- A resource that no longer exists shows its ARN and can't be chosen. The panel says why.

## Custom response bodies

- Title "Custom response bodies for `<name>`", "Create new custom response body".
- **Form:** "Response body object name" (1-128 characters: letters, digits, hyphen, underscore; fixed later), "Content type" (JSON, HTML, Plain text), "Response body" ("Response body cannot exceed 4 KB in size."), "Cancel", "Save", and "Delete" for an existing one.

## Delete protection pack (web ACL)

"Delete `<name>`", "Are you sure you want to delete the Protection pack (web ACL) `<name>`? This will delete the selected Protection pack (web ACL). Deleting the Protection pack (web ACL) cannot be undone.", 'To confirm deletion, type "delete" in the field'. One that protects a resource can't be deleted: the dialog says why and leads to "Manage resources".

## Create protection pack (web ACL)

One page. Left out on purpose: "Tell us about your app", the packs of recommended rules and the price estimate.

- **Select resources to protect (n):** "Search for a resource by its name or type", Name, Type, "Remove", "Add resources" with "Add regional resources" and "Add CloudFront or Amplify resources" (the console also has "Add CloudFront distribution tenants", which Playground leaves out), "No resources to display", "You can add regional or global resources, or skip this step to continue." The dialog has the same title, "Resources (n)", "Cancel" and "Add". The column "Protected by" (convention) names the web ACL that a resource has now: a resource has only one, so the dialog says which one it leaves. The page repeats that above its buttons. The dialog shows the state of its list. The page keeps the web ACL that a resource had when it was chosen: when it has another one by now, the first "Create" is refused, the page names the new one, and only the next try replaces it.
- **Scope** (convention): "Regional" or "CloudFront (Global)". The first resource that is added decides it.
- **Choose initial protections:** the AWS-managed rule groups under the console's names with their capacity, or none. Some have a sentence about how they act locally. A chosen group becomes the rule `AWS-<group>` with its default version and its own actions.
- **Name and describe:** Name, "Used to identify this app protection and its CloudWatch metrics", "Name cannot be changed later. Valid characters are letters, numbers, and hyphens (-)." (the emulator and AWS take underscores too); "Description - optional", up to 256 characters.
- **Customize protection pack (web ACL) - optional:** default action, CloudWatch metrics with their name (the name of the web ACL until it is edited), sampled requests.
- Afterwards the list opens with the panel of the new web ACL.

## Dashboard

A page of its own. Breadcrumb "`<name>` / Dashboard".

- **Header:** the name, "Edit protection pack (web ACL)", which opens the first panel. Below it a select with the web ACLs and the time range. The console has a date range picker with "Last 3 hours"; Playground has the range buttons of its other graphs, and shows times in UTC.
- **Summary** Info: "Request counts for all traffic during the specified time range." Total, Allowed, Blocked, CAPTCHA, Challenged. "Monetized" is left out.
- **Action totals:** "Action totals for the specified time range.", "View in CloudWatch"; the series ALLOW, BLOCK, CAPTCHA, CHALLENGE and TOTAL.
- **All rules:** "Metrics for all rules protecting your application."; one series per rule and metric, such as "block-coffee - BlockedRequests".
- **Sampled requests:** the panel at the bottom, closed at first. "Metric name" with "All metrics", "Search requests", refresh; Metric name, Source IP, URI, Rule inside rule group, Action, Time. The URI opens a dialog with the headers, labels and country of the request (convention).
- When the CloudWatch metrics of the web ACL are off, the page says so and leads to the setting.
- **Left out:** the recommended rules, "Protection pack (web ACL) activity", the filter bar, "Overlay last 3 hours", and "Overview" with the world map, attack types, client devices and bots.

## Configure logging

A page of its own. Breadcrumb "`<name>` / Configure logging". Its forms are side panels with their address in the query, like those of the list.

- **Logging:** "Enable, edit, and disable protection pack (web ACL) traffic logging." The menus Enable, Edit and Disable each have "Logging destination" and "Sampled requests". An item that changes nothing is disabled. "Logging destination" ("Send logs to CloudWatch, S3, or Kinesis for single account/region visibility.") and "Sampled requests" ("Choose this option to view sample requests within the protection pack's (web ACL's) interface for free visibility into your traffic.") each with their Status. When logging is on, the destination as a link, the redacted fields and the filters follow. The question before "Disable" says that the redacted fields and filters are deleted too.
- **Sampled requests:** Edit; "If you enable sampled requests, samples from the last 3 hours of requests that match the protection pack (web ACL) rules are stored. Sampled requests are free of charge."; "Sampled requests for protection pack (web ACL) default actions" with its status, and the rules without samples. The panel has a checkbox for the default action and each rule.
- **CloudWatch metrics:** Edit; Rule, Metric name. Playground adds the default action, and whether the metrics are on. The panel has both for each rule.
- **Panel "Configure logging destination":**
  - **Logging destination:** "Logging destination type" (Amazon CloudWatch Logs, Amazon Data Firehose, Amazon S3), then "Amazon CloudWatch Logs log group" with refresh and "Create new". The console has a search field for the log group; here all three are lists that can be searched, with only names that begin with `aws-waf-logs-`. A stream that isn't active can't be chosen; the list says why, and is read again while a stream is being created or deleted.
  - **Redacted fields:** "Select the data fields that you want to omit from the logs." HTTP method, URI path, Query string. "Redacted headers": "Specify the headers you want to redact from the logs.", "No redacted headers", "Add header".
  - **Filter logs:** "Add filters to control which web requests are logged. If you add multiple filters, AWS WAF evaluates them starting from the top.", "No filters added", "Add filter". A filter has a requirement (all conditions or at least one), conditions (the action or a label of the request) and a behavior (Keep in logs, Drop from logs). With a filter, "Default logging behavior" appears.
- **Left out:** "Security Lake integration", "Data protection settings" and "Cross-Region analytics".

WAF has no lock token for the logging configuration. A save compares it with a read right before the write, sends only what the user changed, and is refused when somebody else changed the same setting or turned logging on or off.

## IP sets and regex pattern sets

Both kinds have the same four pages. They are pages of their own, not panels.

- **List:** "Manage IP sets", "An IP address set is a collection of IP addresses that can be reused across protection packs (web ACLs)."; table "IP address sets (n)" with "Edit", "Delete" and "Create IP address set", "Search IP sets", the filter "Region scope", and the columns Name, Description, ARN, Scope and Id. For the other kind "Manage regex pattern sets", "Regex pattern sets (n)" and "Create regex pattern set".
- **Create IP set:** Scope, IP set name ("Must be unique. Use only alphanumeric characters, hyphens, and underscores. Maximum 128 characters."), "Description - optional", IP version ("All addresses in this IP set must use the same version.") with "Individual" and "Bulk", "No IP addresses added.", "Add IP address", "You can add up to 10000 more IP addresses."
- **Create regex pattern set:** the scope as radio buttons, "Regular expressions" with "Individual" and "Bulk", "Enter the regular expressions for this regex pattern set.", "No regular expressions", "Add pattern", "You can add 10 more regular expressions."
- **Bulk** is one text with an entry on each line. A set with more than 200 entries only has this way.
- **One set:** "Delete set", "Edit IP set"; "IP set settings" with Name, Description, IP version, Number of addresses, Scope, Region, ID, ARN and Lock token; "IP addresses (n)" with "Delete" and "Add address". The dialog "Add IP address": "Enter an IP address in CIDR notation. The address will be added to this IP set."
- **Edit:** the name, scope and version can't be changed.
- Addresses are checked before they are sent. A regular expression goes to WAF as typed, with its spaces, and WAF says when it takes no such one.
- **Changed elsewhere:** entries that somebody else added or removed since the page was opened stay so. A save is refused when both changed the description or replaced the same entry. Then the form shows the new entries with the user's changes.

## Rule groups

- **List:** "Manage rule groups", "A rule group is a collection of rules that can be reused across protection packs (web ACLs)."; "Rule groups (n)" with "Actions" and "Create rule group", "Search rule groups", the filter "Region scope", and the columns Name, Rules, Description, ARN, Scope and Id.
- **First panel:** the name; ARN and ID; "Manage details" ("Configure rule group details."), "Manage rules" ("Set up and modify rules that control web traffic."), "Manage custom response bodies" ("Configure custom response bodies for this rule group."). "Configure AI monetization" is left out.
- **Rules and response bodies** use the same panels as those of a web ACL. A rule group can't hold other rule groups, so "Add rule" goes straight to the rule types.
- **Create rule group:** a panel. Rule group name, Scope, CloudWatch metric name (the name of the group until it is edited, convention), "Description - optional", Capacity ("Set the capacity for your rule group. You can't modify the capacity after you create the rule group."). The console has "Manage rules" in this form and keeps the rules until "Save". Playground saves the group first and then opens its rules, so each rule is checked by WAF when it is added.
- **Details** (convention): description, ID, ARN, scope, capacity, CloudWatch metric name, "Delete".

## Emulator behaviour

- The rules act on real requests: all statement types, labels, own responses and own rule groups were tried on a load balancer, and a block also on a stage of a REST API. Exceptions:
  - Local requests come from 127.0.0.1, which counts as the United States. An address in a header has no country, so a country statement about it never matches.
  - No address has an ASN, so an ASN statement never matches.
  - CAPTCHA answers 405 and Challenge 202 with the headers of AWS, but the page has nothing to solve.
  - A rate-based rule acts about 10 seconds after the limit was passed.
- AWS-managed rule groups, tried with typical attacks:
  - "Core rule set", "Admin protection", "SQL database" and "Bot Control" match.
  - "Linux", "POSIX", "Windows", "PHP" and "WordPress" match nothing, neither in Count nor with their own actions. The create page and the form of the group say so.
  - "Known bad inputs" has the rule `Host_localhost_HEADER`, which blocks every request with the Host header `localhost` or `127.0.0.1`. A local load balancer is called that way, so it answers 403 to everything. With another Host header, or with that rule in Count, requests pass. The pages say so.
- The immunity times and token domains are stored without an effect, because nothing gives out tokens. "Manage details" says so.
- WAF takes a description only from 3 characters on, with letters, digits, spaces and `+ = : # @ / - , . _`. AWS has the same rule.
- IP sets: an address needs its prefix length, `/0` is refused, and IPv6 addresses are stored in their long form. A changed set acts on the next requests.
- A set or rule group that a rule uses can't be deleted (`WAFAssociatedItemException`).
- The metrics are in `AWS/WAFV2` with the dimensions Region, Rule and WebACL, seconds after the request. Rule is `ALL` or a metric name, and the default action has the metric name of the web ACL. For a CloudFront web ACL the Region is `Global`. `GetSampledRequests` takes one metric name at a time and answers nothing for `ALL`, so the page asks for each rule.
- Logs reach a log group within seconds, and a bucket in about 2 seconds as `AWSLogs/<account id>/WAFLogs/<region>/<web ACL>/...log.gz`. Filters and redacted fields act. A log group that doesn't exist answers "your resource doesn't exist", and a redacted field of another type is refused.
- Turning the CloudWatch metrics or the sampled requests off stops them at once.
- The body size limit acts on a load balancer: text after the limit is not found.
- A web ACL that protected a load balancer, user pool or Amplify app keeps the association after that resource was deleted. It can't be removed any more (`DisassociateWebACL` answers "not found"), and so the web ACL can't be deleted until the emulator starts again. The delete dialog says so. Playground takes the web ACL off before it deletes such a resource, so this happens only when something else deleted it, such as the AWS CLI. A deleted REST API takes its association with it, and a deleted distribution too.
- A distribution stores its web ACL itself, as on AWS: `AssociateWebACL`, `DisassociateWebACL` and `GetWebACLForResource` refuse its ARN, and `ListResourcesForWebACL` never has it. So the pages read and change it through CloudFront. The rules, the sampled requests and the body size limit (16 KB at first) act at its edge.
