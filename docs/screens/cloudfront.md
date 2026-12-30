# CloudFront screen specs

CloudFront: distributions with their settings, security, origins, behaviors, error pages, invalidations, access logs and tags, policies, functions, public keys, key groups, and origin access controls. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/cloudfront.md` records what is built and what is left out.

## Captures

Saved console pages of 2026-12-29: the list of distributions with its dialogs, the wizard "Create distribution" with each step, the page of a distribution with its tabs, "Edit settings", "Create origin", "Create behavior", "Create custom error response", "Create invalidation", the page of an invalidation, "Policies" with its three tabs, "Create cache policy", "Functions", "Create function", the page of a function with its three tabs and a test result, "Public keys", "Create public key", "Key groups", "Create key group", and "Origin access" with the dialog "Create new OAC". They are private: they hold domain names, an account and the user. Never copy a value from them.

Built without a capture (from console conventions):

- "Create origin group" and "Edit origin group", and a filled table of origin groups.
- "Edit security protections" and "Edit geographic restrictions", and the tab "Security" with a web ACL or with countries.
- "Edit origin", "Edit behavior" and "Edit custom error response". They have the fields of the create form.
- The page of an origin access control, and the dialog that edits one.
- The page that lists a distribution as disabled, and every message after a save.
- Every message about an input that is not valid, and the warning about a change that was made elsewhere.
- The alert about the policy of a bucket, on the tab "Origins".
- The dialogs "Manage tags" and "Edit name".
- The origin type "Lambda function URL" of the wizard, and the button "Use website endpoint".
- The warning about an origin domain that nothing in the emulator answers for.
- The buttons "Enable", "Disable" and "Delete" on the page of a distribution, the question about an order of behaviors that isn't saved, and the alert about another stored order.
- "Create origin request policy", "Create response headers policy", the forms that edit a policy and the page of a policy. The labels of the first two come from the documentation of AWS.
- The edit dialog of a function, the dialogs "Add association" and "Remove association", the fields of a viewer response in a test, the result of a test that failed, the event as JSON, every status but "Deployed", and the question about code that isn't saved.
- "Add Amazon S3 destination", "Edit Amazon S3 destination" and the same pages for "Amazon S3 (Legacy)", the items of the menus "Manage" and "Add", and a filled table of log destinations. The labels of the fields come from the documentation of AWS.
- The page of a public key and the dialog that edits its description, "Edit key group", the page of a key group, and filled lists of both.
- "Trusted authorization type", "Trusted key groups" and "Trusted signer" of a behavior. The labels come from the documentation of AWS.
- The delete dialogs of origins, origin groups, behaviors, error responses, policies, functions, public keys, key groups and origin access controls.

## Shared chrome

- **Browser title:** the name of the page, followed by "| CloudFront | `<region>`". The console keeps "Distributions" on every page of a distribution.
- **Breadcrumbs:** "CloudFront" > "Distributions" > `<distribution ID>` > the page.
- **Side nav:** "Distributions", "Policies", "Functions", "Origin access" in the group "Security", and "Public keys" and "Key groups" in the group "Key management". The forms open with the nav closed, "Create origin" too, where the console leaves it open.
- **Refused saves** (convention): when a resource was changed elsewhere while its form was open, the form shows the new values, keeps what the user typed, and names the stored values that the next save replaces. When it was deleted, or when a new name is taken by now, the form shows the reason and offers nothing to save over.
- **Missing values** are "-".
- **Address:** the emulator answers at `127.0.0.1:<port>`, by HTTP and HTTPS, and not at a cloudfront.net name. The address is text with a copy button and not a link: a click on a page of another address is a cross-site request, and the emulator refuses it with 403.

## Playground routes

| Path                                                       | Page                                                                                               |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/cloudfront`                                              | Redirects to the list                                                                              |
| `/cloudfront/distributions`                                | Distributions                                                                                      |
| `/cloudfront/distributions/create`                         | Create distribution                                                                                |
| `/cloudfront/distributions/:id`                            | Page of a distribution, `?tab=` security, origins, behaviors, errors, invalidations, logging, tags |
| `/cloudfront/distributions/:id/edit`                       | Edit settings                                                                                      |
| `/cloudfront/distributions/:id/security/edit`              | Edit security protections                                                                          |
| `/cloudfront/distributions/:id/restrictions/edit`          | Edit geographic restrictions                                                                       |
| `/cloudfront/distributions/:id/origins/create`             | Create origin                                                                                      |
| `/cloudfront/distributions/:id/origins/edit?origin=`       | Edit origin                                                                                        |
| `/cloudfront/distributions/:id/origin-groups/create`       | Create origin group                                                                                |
| `/cloudfront/distributions/:id/origin-groups/edit?group=`  | Edit origin group                                                                                  |
| `/cloudfront/distributions/:id/behaviors/create`           | Create behavior                                                                                    |
| `/cloudfront/distributions/:id/behaviors/edit?pattern=`    | Edit behavior, without `pattern` the default one                                                   |
| `/cloudfront/distributions/:id/errors/create`              | Create custom error response                                                                       |
| `/cloudfront/distributions/:id/errors/:code/edit`          | Edit custom error response                                                                         |
| `/cloudfront/distributions/:id/invalidations/create?copy=` | Create invalidation, `copy` takes the paths of an earlier one                                      |
| `/cloudfront/distributions/:id/invalidations/:id`          | Page of an invalidation                                                                            |
| `/cloudfront/distributions/:id/logging/create`             | Add Amazon S3 destination                                                                          |
| `/cloudfront/distributions/:id/logging/:id/edit`           | Edit Amazon S3 destination                                                                         |
| `/cloudfront/distributions/:id/logging/legacy`             | Add or edit Amazon S3 (Legacy) destination                                                         |
| `/cloudfront/policies/:kind?`                              | Policies, `:kind` is cache (also without it), origin-request or response-headers                   |
| `/cloudfront/policies/:kind/create`                        | Create policy                                                                                      |
| `/cloudfront/policies/:kind/:id`                           | Page of a policy                                                                                   |
| `/cloudfront/policies/:kind/:id/edit`                      | Edit policy                                                                                        |
| `/cloudfront/functions`                                    | Functions                                                                                          |
| `/cloudfront/functions/create`                             | Create function                                                                                    |
| `/cloudfront/functions/details/:name`                      | Page of a function, `?tab=` build, test, publish                                                   |
| `/cloudfront/public-keys`                                  | Public keys                                                                                        |
| `/cloudfront/public-keys/create`                           | Create public key                                                                                  |
| `/cloudfront/public-keys/:id`                              | Page of a public key                                                                               |
| `/cloudfront/key-groups`                                   | Key groups                                                                                         |
| `/cloudfront/key-groups/create`                            | Create key group                                                                                   |
| `/cloudfront/key-groups/:id`                               | Page of a key group                                                                                |
| `/cloudfront/key-groups/:id/edit`                          | Edit key group                                                                                     |
| `/cloudfront/origin-access`                                | Origin access                                                                                      |
| `/cloudfront/origin-access/:id`                            | Page of an origin access control                                                                   |

The API is mounted at `/api/cloudfront`.

## Distributions

- Title "Distributions" with the number and Info. Buttons: Refresh, "Enable", "Disable", "Delete", "Create distribution". "Enable" needs a disabled distribution, "Disable" an enabled one and "Delete" a disabled one whose change is deployed.
- The console searches with "Search all distributions". Playground's lists all say "Find", here "Find distributions".
- Columns: Name (the value of the tag "Name"), ID, Status (Enabled, Disabled), Description, Type (Standard), Domain name (standard), Alternate domain names, Origins, Last modified ("Deploying" while a change is in progress). Names that don't fit are cut, so that a row stays one line high.
- One distribution can be selected at a time. The console takes several.
- The console's filter for the type and its column "Pricing plan" are left out, because every distribution here is a standard one that is paid as you go.
- Dialog "Disable distribution?": "Are you sure you want to disable this 1 distribution? When it's disabled, the distribution is offline and cannot respond to requests. You can enable the distribution later to restore it." and the ID. Buttons "Cancel", "Disable".
- Dialog "Delete distribution?": "Are you sure you want to permanently delete this distribution?" and the ID. Buttons "Cancel", "Delete". When the distribution is gone but its log destinations are not, the dialog says so and the list drops the row (convention).
- "Enable" acts without a dialog.

## Create distribution

A wizard for the plan "Pay as you go". The console begins with "Choose a plan", which has nothing to choose here, and has "Get TLS certificate" before the review. Alternate domain names and their certificate are set on "Edit settings".

### Get started

"Connect your websites, apps, files, video streams, and other content to CloudFront. We optimize the performance, reliability, and security for your web traffic."

- "Distribution options": "Distribution name" ("Name will be stored as a tag on the resource. You can change the name, or more tags, later."), "Description - optional".
- "Tags - optional", closed: "You can add up to 49 tags.", because the name is a tag too.
- Left out: "Distribution type" with multiple website configuration, and "Domain" with a domain that Route 53 manages.

### Specify origin

- "Origin type": Amazon S3, Elastic Load Balancer, API Gateway, Lambda function URL, Other. The console has "Lambda Web function", "Elemental MediaPackage" and "VPC origin" and not the function URL; nothing in the emulator answers for those three.
- "Origin": "S3 origin", "Elastic Load Balancing origin", "API Gateway origin", "Lambda function URL origin" (convention) or "Custom origin", with "Choose an AWS origin, or enter your origin's domain name." The field lists the resources of the account. The console has a "Browse" button for that.
- "Origin path - optional": "The directory path within your origin where your content is stored." For an API: "A REST API needs its stage here, such as /prod." (convention).
- A bucket that serves a website: "This S3 bucket has static web hosting enabled." and the button "Use website endpoint" (convention).
- "Settings": "CloudFront provides default origin and cache settings based on what origin you selected."
  - "Allow private S3 bucket access to CloudFront - Recommended", or for a function URL "Allow private Lambda function access to CloudFront - Recommended".
  - "Origin settings", two tiles: "Use recommended origin settings", "Customize origin settings".
  - "Cache settings", two tiles: "Use recommended cache settings tailored to serving `<kind>` content", "Customize cache settings". The customized settings start as those of "Create behavior", for every type of origin.

| Origin type | Recommended cache settings                                                             |
| ----------- | -------------------------------------------------------------------------------------- |
| Amazon S3   | Redirect HTTP to HTTPS, GET and HEAD, `CachingOptimized`                               |
| Every other | Redirect HTTP to HTTPS, all methods, `CachingDisabled` and `AllViewerExceptHostHeader` |

### Enable security

"Web Application Firewall (WAF)", two tiles:

- "Enable security protections": "Keep your application secure from the most common web threats and security vulnerabilities using AWS WAF. Blocked requests are stopped before they reach your web servers."
- "Do not enable security protections": "Select this option if your application does not need security protections from AWS WAF." Playground starts with this one, the console with the other.

With protections:

- "WAF configuration": "Create new WAF configuration" (convention) or "Use existing WAF configuration" with a select of the web ACLs with the scope "CloudFront (Global)", a button that loads them again and a link to AWS WAF.
- "Included security protections" lists what a new web ACL has: "Protect against the most common vulnerabilities found in web applications.", "Protect against malicious actors discovering application vulnerabilities.", "Block IP addresses from potential threats based on Amazon internal threat intelligence."
- "Use monitor mode": "Count how many of your requests would be blocked by this WAF configuration. When ready, you can disable monitor mode to begin blocking requests."
- Left out: the price estimate, and "Protection against Layer 7 DDoS attacks", because its rule group blocks nothing in the emulator.

### Review and create

"General configuration", "Origin", "Cache settings" and "Security", each with "Edit". The console names only the most important settings; Playground names every one that the user customized (convention). For a bucket with access: "Because you granted CloudFront access to your origin, CloudFront can write and update S3 bucket policies that restrict access to your S3 origin to CloudFront." The button "Create distribution" makes the web ACL, the origin access control, the distribution and the bucket policy. When one of them fails, the earlier ones are removed again.

## Distribution

- Header: the name or the ID, "Standard", and the buttons "Enable", "Disable" and "Delete" (convention; the console has them only in its list).
- "Details": Distribution domain name, ARN, Status, Last modified. The console has "Billing" too.
- Tabs: General, Security, Origins, Behaviors, Error pages, Invalidations, Tags.

### General

"Settings" with "Edit": Name with a pencil, Description, Price class, Supported HTTP versions, Standard logging, Cookie logging, Default root object, IPv6 (convention). "Domains and certificate" with "Manage": the alternate domain names, "Custom SSL certificate" and "Security policy". Without a name: "No domains", "This distribution serves content only from its CloudFront domain name."

"Standard logging" is "On" when access logs go to any destination, and "Cookie logging" shows the setting of the distribution.

Left out: "Cache tag header", "Continuous deployment" and the metrics.

### Security

- "Security - Web Application Firewall (WAF)", with the text of the tile and the button "Enable/Disable protections". "Core protections", "Advanced DDoS protection", "Rate limiting" and "SQL protections", each "Not enabled", "Enabled" or "Monitor mode" (the last two are conventions), and "Protection pack (web ACL)" with a link to AWS WAF and the number of its rules (convention).
- "CloudFront geographic restrictions": "Type" ("None") and "Countries" with "Edit". Closed while there are none.
- Left out: the security dashboard. The dashboard of a web ACL is in AWS WAF.

### Edit security protections (built without a capture)

The container of the wizard's step "Enable security". Turning the protections off leaves the web ACL in AWS WAF.

### Edit geographic restrictions (built without a capture)

"Restriction type": "No restrictions", "Allow list", "Block list". With a list, "Countries": every country that CloudFront knows, by name and code.

### Edit settings

- "General": "Description - optional", "Alternate domain name (CNAME) - optional" with "Add item", "Custom SSL certificate - optional" with "Remove certificate" (convention), "Security policy" with a certificate, "Supported HTTP versions" (HTTP/2, HTTP/3), "Default root object - optional".
- "Connectivity": "Price class" ("Use all edge locations (best performance)", "Use only North America and Europe", "Use North America, Europe, Asia, Middle East, and Africa"), "IPv6" (Off, On).
- Buttons "Cancel", "Save changes".

### Origins

- "Origins": "Edit", "Delete", "Create origin". Columns: Origin name, Origin domain, Origin path, Origin type, Origin Shield region, Origin access. The name links to the form.
- "Origin groups": "Edit", "Delete", "Create origin group", a normal button that the empty table has too. Columns: Origin group name, Origins, Failover criteria. Empty: "No origin groups", "You don't have any origin groups."
- A bucket whose policy doesn't let the distribution read it shows an alert with "Copy policy" and "Update bucket policy" (convention). The console says so after the save and links to S3. The check looks at the principal, the action, the resource, the ARN and the account of the distribution, and at statements that deny. A policy that denies access gets an alert of its own. For a rule that the check doesn't know, or a part of the objects, the alert says that Playground can't tell. An origin access control that never signs requests gets another alert in place of these: it can't open a private bucket, whatever the policy says.

### Create origin

- "Settings": "Origin domain" with "Enter a valid DNS domain name, such as an S3 bucket or HTTP server.", for a custom origin "Protocol" (HTTP only, HTTPS only, Match viewer), "HTTP port", "HTTPS port" and "Minimum Origin SSL protocol", then "Origin path - optional" and "Name".
- "Origin access" for a bucket: Public ("Bucket must allow public access."), "Origin access control settings (recommended)" ("Bucket can restrict access to only CloudFront.") with "Origin access control" and "Create new OAC". "Legacy access identities" is shown only for an origin that has one. A function URL has the same choice. A new domain name of the other kind needs an access control of its own type, and one that CloudFront can't sign requests for has none.
- "Add custom header - optional", "Enable Origin Shield". The value of a header can have only ASCII characters. A stored value with others stays, and the form and the tab "Origins" say what it does (convention).
- "Additional settings", closed: "Connection attempts" (1 to 3), "Connection timeout" (1 to 10), "Response timeout" (1 to 120), "Response completion timeout", and for a custom origin "Keep-alive timeout" (1 to 120), "Origin IP address type" and "Origin HTTP version".
- A domain that no resource of the emulator answers for gets a warning (convention).
- Left out: "Enable origin mutual TLS".
- The name can't be changed later, because behaviors and origin groups use it.
- A VPC origin that another client made stays one, also with another domain name. Its form has no protocol and no access.

### Create origin group (built without a capture)

"Name", "Primary origin", "Secondary origin" and "Failover criteria": 400, 403, 404, 416, 429, 500, 502, 503, 504.

### Behaviors

- Buttons "Save", "Move up", "Move down", "Edit", "Delete", "Create behavior". A new order is saved with "Save". When another order was stored since the first move, the save is refused, and an alert above the table shows the stored order. The next "Save" replaces it, and "Use the stored order" drops the new one (convention).
- The table has no pages, as in the console, so a row that moves stays visible and selected.
- Every link, tab and button that leaves an order unsaved asks first, and so does the browser before a reload (convention). The browser's back button drops the order without a question: a page can't hold it.
- Columns: Precedence, Path pattern, Origin or origin group, Viewer protocol policy, Cache policy name, Origin request policy name, Response headers policy name. The path pattern and the origin link to their forms, and a managed policy has its full name, such as `Managed-CachingDisabled`. The last row is "Default (`*`)". It can't be moved or deleted.

### Create behavior

- "Settings": "Path pattern", "Origin and origin groups", "Compress objects automatically".
- "Viewer": "Viewer protocol policy" (HTTP and HTTPS, Redirect HTTP to HTTPS, HTTPS only), "Allowed HTTP methods" (GET, HEAD; GET, HEAD, OPTIONS; GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE), and "Cache HTTP methods" with OPTIONS when it is allowed. "Restrict viewer access" ("If you restrict viewer access, viewers must use CloudFront signed URLs or signed cookies to access your content.") with No and Yes. With Yes, "Trusted key groups" takes from one to four groups, with a refresh button and the link "Create key group".
- "Trusted authorization type" with "Trusted key groups (recommended)" and "Trusted signer" is there only for a behavior that already has a trusted signer. The console always shows it. A signer is kept and can be replaced, but not entered, because the emulator doesn't check it. The form says so, and it names the signers that a behavior has beside its key groups.
- "Cache key and origin requests": "Cache policy and origin request policy (recommended)" with "Cache policy" (`CachingDisabled` at first), "Origin request policy - optional", or "Legacy cache settings" with "Headers", "Query strings", "Cookies" and "Object caching" (Use origin cache headers, Customize), whose lists and times have the same rules as those of a cache policy. Then "Response headers policy - optional". Each policy has a refresh button at its right, and below it "Create cache policy" (or the other kind), which opens a new tab, and "View policy" once one is chosen. Managed policies are listed without "Managed-".
- "Additional settings", closed: "Smooth streaming".
- "Function associations - optional": "Choose an edge function to associate with this cache behavior, and the CloudFront event that invokes the function." A row for each of Viewer request, Viewer response, Origin request and Origin response, with the columns "Function type" (No association, CloudFront Functions for the viewer events only, Lambda@Edge), "Function ARN / Name" ("Choose a function", or a field "Lambda function ARN") and "Include body" for a Lambda@Edge function at a request event. The list has only published functions.
- Left out: field-level encryption, real-time logs and gRPC. A save keeps them as they are.

### Error pages

- Buttons "Edit", "Delete", "Create custom error response". Columns: HTTP error code, Minimum TTL (seconds), Response page path, HTTP response code.
- Form: "HTTP error code", "Error caching minimum TTL" (10), "Customize error response" (No, Yes) with "Response page path" and "HTTP Response code".

### Invalidations

- Buttons "View details", "Copy to new", "Create invalidation". Columns: Invalidation ID, Status, Date created. Empty: "No invalidations", "You don't have any invalidations."
- "Create invalidation": "Choose which cached resources will be invalidated so that endpoints will load them again." with "Object paths to invalidate", one in each line. The console also has "By cache tags".
- Page of an invalidation: "Invalidation details" with "Copy to new": Date created, Status and "Object paths". The ID is only in the breadcrumb.

### Logging

- "Access log destinations" with the number, the menus "Manage" (Edit, Delete) and "Add" (Amazon S3, Amazon S3 (Legacy)), and the columns Destination, Type, Selected fields, Partitioning and Output format. Without one: "There are no access log destinations" with "Create access log delivery". The console has no search field here.
- The documentation also names "CloudWatch Logs" and "Firehose" in the menu "Add", and "Settings" with "Cookie logging" in "Manage". Playground adds destinations in S3 only. It lists the others, and they can be deleted. "Cookie logging" is a field of the legacy destination, because it has no effect on the others in the emulator.
- Left out: "Attached real-time access logs".

### Add and edit Amazon S3 destination (built without a capture)

- "Destination": "Destination" (a bucket, with "Create bucket") and "Prefix - optional". The console has one field for both, `<bucket>.s3.amazonaws.com/<prefix>`.
- "Additional settings": "Field selection" (all fields but `timestamp` at first; `date` and `time` have to stay), "Partitioning" (empty for the default), "Hive-compatible file format", "Output format" (JSON at first, Plain, W3C, Raw, Parquet) and "Field delimiter" (Tab at first, Space, Comma), which JSON and Parquet don't have.
- An edit shows the bucket and the format as text, because AWS lets nobody change them.
- When the distribution has a destination with the same bucket, prefix and output format already, the form warns that every request is then logged twice there. It can be added all the same (convention).
- Deleting a destination deletes the delivery and its delivery destination in CloudWatch Logs, unless another delivery uses that. When that destination was made elsewhere, the dialog names it and says so (convention). The delivery source stays, as in the console.

### Add and edit Amazon S3 (Legacy) destination (built without a capture)

- "S3 bucket" with "Create bucket", "Log prefix - optional" and "Cookie logging" (Off, On). A distribution has one legacy destination. Deleting it turns the setting off.
- When another client switched the legacy logging on or off while the form was open, the first save is refused and the form names what is stored now. The next save replaces it, and switches the logging on again if it is off.

### Tags

"Tags" with "Manage tags". The tag "Name" is the name of the distribution.

## Policies

Title "Policies" with the tabs "Cache", "Origin request" and "Response headers". Each tab has two tables:

- "Managed policies" with Info. Columns: Name, Description. The names have no "Managed-" here.
- "Custom policies" with the number, Info, "Edit", "Delete" and "Create cache policy" (or the other kind). Columns: Name, Description, Last modified, Distributions. Playground has the refresh button of its other lists too. Empty: "No custom cache policies", "You don't have any custom cache policies."

### Create cache policy

- "Details": "Name" ("Enter a name for the cache policy."), "Description - optional" ("Enter a description for the cache policy.").
- "TTL settings", side by side: "Minimum TTL" ("Minimum time to live in seconds.", 1), "Maximum TTL" ("Maximum time to live in seconds.", 31536000), "Default TTL" ("Default time to live in seconds.", 86400). With 0 in all three and a cache key or a compression format, a hint says that AWS may refuse the policy (convention).
- "Cache key settings": "Headers", "Query strings" and "Cookies", each with "Choose which headers to include in the cache key." and None at first. The names of a list go into a text field, one in each line (convention; the console has a field for each name).
  - Headers: None, "Include the following headers".
  - Query strings: None, All, "Include specified query strings", "Include all query strings except".
  - Cookies: None, All, "Include specified cookies", "Include all cookies except".
- "Compression support": "Gzip", "Brotli", both on.
- Buttons "Cancel", "Create".

### Create origin request policy (built without a capture)

"Details" and "Origin request settings":

- Headers: None, "All viewer headers", "All viewer headers and the following CloudFront headers", "Include the following headers", "All viewer headers except".
- Query strings: None, All, "Include the following query strings", "All query strings except".
- Cookies: None, All, "Include the following cookies", "All cookies except".

### Create response headers policy (built without a capture)

- "Details".
- "Cross-origin resource sharing (CORS) - optional" with the switch "Configure CORS": "Access-Control-Allow-Origin" (All origins, Customize), "Access-Control-Allow-Headers" and "Access-Control-Expose-Headers" (None, All headers, Customize), "Access-Control-Allow-Methods" (None, All HTTP methods, Customize), "Access-Control-Max-Age (seconds)", "Access-Control-Allow-Credentials" ("Browsers accept it only when you name the origins, headers and methods, and not with all of them."), "Origin override".
- "Security headers - optional", each with a switch and "Origin override": Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options, X-XSS-Protection, Referrer-Policy, Content-Security-Policy. The last one can be typed in several lines, which a save joins with blanks. X-XSS-Protection has "Protection": Disabled, Enabled, "Enabled, mode=block" and "Enabled, with a report URI".
- "Custom headers - optional" with "Add header", up to 10: Name, Value, Origin override.
- "Remove headers - optional", one in each line. The form refuses the headers that CloudFront lets no policy remove, such as Content-Length.
- "Server-Timing header - optional": "Enable", "Sampling rate" (0 to 100).

### Page of a policy (built without a capture)

Header values that aren't sent or that make requests fail have an alert at the top. Then the name, "Edit" and "Delete" for an own policy, "Details" (ID, Description, Type, Last modified), the settings, and "Distributions that use this policy" with the behaviors.

## Functions

- Title "Functions". The console has the tabs "Connection functions" and "KeyValueStores" too.
- Buttons Refresh, "Delete", "Create function". Columns: Name, Status, Runtime, Description, Last modified. The status is "Unpublished" (convention), "Published" (convention) or "Deployed". The console has the button "Monitor" too, and shows times as "13 minutes ago".

### Create function

- "Function details": "Function name" ("Enter a name for the function.", "Use only letters, numbers, hyphens, or underscores with no spaces."), "Description - optional" ("Enter a description for the function."), "Runtime" with `cloudfront-js-1.0` ("The legacy runtime version, which includes support for ECMAScript 5.1.") and `cloudfront-js-2.0` ("This version supports JavaScript methods such as async/await. Note that if your function uses key value pairs, you must use this runtime version."). The console says "Select the version of JavaScript for this connection function to run in."; Playground leaves out "connection".
- "Tags - optional", then "Cancel" and "Create". A new function returns the request as it is.

### Page of a function

- The name as the title, with "Delete". "Details" with "Edit": Name, Development runtime, ARN, Description, Live runtime, Last modified.
- "Associated KeyValueStore" is there only for a function that has a store, without the console's buttons "Associate existing KeyValueStore" and "Create new KeyValueStore". It names the stages that have the store (convention). "Edit" says that `cloudfront-js-1.0` can't read a store (convention).
- "Tags", closed, with "Manage tags".
- **Build:** "Function code" with "Save changes", "Development" and "Live". Only the development stage can be edited. What is typed stays while the user looks at another tab. A link to another page, "View distribution" and a reload ask first (convention). Code that is typed back to what it was is no change. When another client deletes the function, the page keeps unsaved code and says so (convention).
  - When another client changed the stored code since the user began to type, the tab says so, shows that code, and offers "Discard my changes" (convention). The first save is refused, and the next one replaces that code.
  - It says when the stored code isn't valid UTF-8, and that a save of changed code replaces what can't be read (convention). "Edit" keeps such code byte by byte.
- **Test:** "Test configuration" ("Define event fields to test against your function."): "Event Type" (Viewer request, Viewer response), "Stage" (Development, Live), "Request" with "HTTP method", "URL path", "IP address", "Headers - optional", "Cookies - optional" and "Query strings - optional". A viewer response has the status code, headers and cookies too. Buttons "Edit event JSON" and "Run test". From the JSON, "Edit event fields" leads back when the fields can show all of it (convention). The result: "Status", "Stage", "Compute Utilization", "Output" and "Execution logs" ("(Logs are only generated for console.log statements in your function code.)"). Left out: "Saved event configuration" and "Save event configuration".
- **Publish:** "Live stage last modified time", "Publish this function to copy it from the development stage to the live stage. Then you can associate the live function with one or more cache behaviors.", "Publish function". It says when the two stages differ, in their code, runtime or stores (convention). When the stored code isn't the one that the Build tab showed, it says so and shows that code before the user publishes it, and says when it is live already; the Test tab shows it too (convention). Code counts as shown only while "Development" is chosen. "Associated distributions" with "View distribution", "Remove association", "Add association" and the columns Distribution ID, Description, Cache behavior, Event type.
- Dialog "Add association": Distribution, Event type, Cache behavior. A behavior whose event has a function can't be chosen.

## Public keys

- Title "Public keys" with the number and Info. Buttons Refresh, "Delete", "Create public key". Columns: ID, Name, Type, Description. Without keys: "No public keys" and "You don't have any public keys.".
- **Create public key:** "Name" ("Name to identify the public key."), "Description - optional" ("Enter, update, or remove the description for this public key."), "Key" ("Paste the RSA or ECDSA public key value in PEM format, including -----BEGIN PUBLIC KEY----- and -----END PUBLIC KEY-----."), and "Type", which is "Unknown" until the key is one that CloudFront takes: "RSA 2048" or "ECDSA P-256". For an ECDSA key the form says that the emulator refuses its signatures (convention).
- **Page of a public key** (built without a capture): "Details" with ID, Type, Description and Created, "Key" with "Copy", and "Key groups with this key". "Edit" changes the description, because CloudFront keeps the name and the key as they are.

## Key groups

- Title "Key groups" with the number. Buttons Refresh, "Edit", "Delete", "Create key group". Columns: ID, Name, Description, Last modified. Without groups: "No key groups" and "You don't have any key groups.".
- **Create key group:** "Name" ("Enter a name for this key group."), "Description - optional" ("Enter a description for this key group."), "Public keys" ("Choose from 1 to 5 public keys to add to this key group.", "Choose keys"). Playground adds a refresh button and the link "Create public key". "Edit key group" has the same fields.
- **Page of a key group** (built without a capture): "Details", "Public keys" and "Distributions that use this key group" with the behaviors that trust it.

## Origin access

- Title "Origin access".
- "Origin access controls": "View details", "Edit", "Delete", "Create control setting". Columns: ID, Name, Origin type, Description. The console has a second tab, "Identities (legacy)".
- Dialog "Create new OAC": "Name" ("The name must be unique. Valid characters: letters, numbers and most special characters. Use up to 64 characters."), "Description - optional" ("The description can have up to 256 characters."), "Signing behavior" (Do not sign requests, Sign requests (recommended) with "Do not override authorization header"), "Origin type" (S3, Lambda) and "Use SigV4a signing protocol". The dialog that opens from an origin has "Use SigV4a signing protocol" too, which the console shows only on the page "Origin access".
- The page of a control (built without a capture) has its settings and the origins that use it.

## Emulator behaviour

- A distribution is deployed in less than a second. Each one takes a port of its own from the range of the emulator's listeners.
- A request must have the address of the distribution or one of its alternate domain names as its host. Another host gets 421. A browser doesn't resolve an alternate domain name to the emulator.
- A request that a page of another site starts gets 403 with "cross-site request". The address works when it is typed or pasted into the address bar.
- These origins answer: a bucket, the website of a bucket, a load balancer (application, network, classic), an HTTP API, a REST API with its stage as the origin path, and a function URL. Every other domain gets 502, also one that is on the internet and a Lambda Web Function.
- A private bucket answers 403 until its policy names the distribution. A function URL with the authentication type AWS_IAM answers signed requests without a permission for CloudFront, which AWS needs.
- These settings take effect: origin path, custom headers, response timeout, failover of an origin group, viewer protocol policy, allowed methods, compression, cache policies, legacy cache settings, default root object and error pages.
- The emulator stores the price class, HTTP/2 and HTTP/3, IPv6 and Origin Shield, but there is one edge on this machine, and it speaks HTTP/1.1 at an IPv4 address.
- The emulator also only stores the connection attempts, the connection timeout, the keep-alive timeout, the response completion timeout and smooth streaming. It opens no connections to its origins, so one that can't be reached gets 502 or 504 at once, and a request for a file of Smooth Streaming gets the same answer with and without the setting.
- The response timeout counts for the whole answer, also when the origin sends it in parts. The response completion timeout can't be shorter (400), so it never comes first.
- The Info links of these settings say so (convention).
- An origin that can't be reached fails over only when 502 or 504 is among the criteria, because the emulator counts it as one of these. A behavior with an origin group can allow every method, which AWS refuses.
- The website of a bucket and a load balancer without a certificate answer only HTTP, an API only HTTPS. The other protocol gets 502 or 504.
- An error page and the error that it replaces are cached for the error caching minimum TTL, by the same key as an answer. With `CachingDisabled` the query string is no part of that key.
- A distribution that was just disabled can't be deleted before it is deployed again: "The distribution you are trying to delete has not been disabled." (409). A create that fails after the distribution was made waits for that before it takes the distribution back.
- A behavior with legacy cache settings can have an origin request policy, and an error page a response code without a page. The forms don't show these two, and a save keeps them.
- The emulator takes the same alternate domain name twice. The form refuses a second copy, also in capital letters.
- An update must name every member of an origin and of a behavior. Only a create fills in the missing ones. It answers `PreconditionFailed` (412) for an old ETag.
- The emulator takes the same path pattern twice, the same origin name twice, an origin domain with a protocol, an origin path without a slash and the alternate domain name of another distribution. Playground refuses all of them but the last.
- A certificate that ACM hasn't issued is refused when the distribution has an alternate domain name, and so is a name that the certificate doesn't cover.
- A change of a policy works at once for every distribution that uses it.
- The name of a policy can have letters, digits, hyphens and underscores, and upper and lower case count. The emulator takes more than 128 characters, the form doesn't.
- A policy that a behavior uses can't be deleted (409), and a managed one can't be changed or deleted (400). The emulator gives managed policies the date 1970, which Playground doesn't show.
- The emulator stores these without a complaint, and the forms refuse them: a list without names, a header twice in another case, a header name with blanks, `*` as a name, a custom header twice and an origin that is none.
- The emulator stores any text as the value of a header. In a response headers policy, a line break or another control character makes the header disappear, and a character outside of ASCII makes every request to a behavior with the policy fail with 500. In a custom header of an origin, both make every request to that origin fail with 502. The forms and the API refuse such a value when it is new. One that is stored already doesn't stop another change.
- The emulator cuts blanks around a name, a path or an entry of a list, and stores a line break there. The forms leave both out of what the user types. They send a stored text back as it is until the user changes it, also when the change only takes the line break out.
- A response headers policy can have an X-XSS-Protection with block and a report URI, and the distribution sends both. The page of the policy shows both, and another choice in the form clears what it hides.
- The emulator takes a cache policy with 0 for all three TTLs together with a cache key and compression. The documentation of AWS says only that such a policy turns caching off.
- The emulator compares whole names. A cookie such as `user_*` matches nothing, and neither does an allowed origin with an asterisk or without its protocol. AWS takes them, so the forms only warn.
- Of the headers that CloudFront adds for the origin, the emulator sends `CloudFront-Viewer-Country` (US, or what the viewer sent in this header), `CloudFront-Viewer-Address` and `CloudFront-Forwarded-Proto`, and not those about the device, the city and TLS.
- CORS headers go only to a request that has an Origin header. A function URL refuses every request with that header (403), so CORS can't be tried in front of one whose origin request policy sends it on.
- A function keeps a development and a live stage. Publishing copies one to the other, and distributions run the new code at once. The status stays DEPLOYED while the development stage has newer code, so the Publish tab compares the two.
- The emulator saves code with an error in its syntax or without a handler. Only a test shows it, and a live function that fails gives viewers 503. Code of more than 10,240 bytes is refused without a message, which the form explains, and so is a name that is taken.
- A test stops after two seconds. The compute utilization is the time on this machine, so it differs from AWS.
- `cloudfront-js-1.0` also runs `const`, `let` and async functions, which AWS refuses.
- A function that isn't published can't be associated (400), and one that a distribution uses can't be deleted (409). The emulator takes two functions for one event and a mix of CloudFront Functions and Lambda@Edge at the viewer events. AWS refuses both, and so does Playground.
- Lambda@Edge needs the ARN of a version, and a role that trusts `edgelambda.amazonaws.com`. A version that doesn't exist is stored, and viewers get 502. Functions at the viewer events run, with the body too when the behavior includes it. Those at the origin events are stored and never run.
- An update of a function drops its key value store unless it names it again. Playground sends it back with every save. The values of a store can't be read or written.
- With a sampling rate of 0 the emulator never sends Server-Timing. AWS does for a request with `Pragma: server-timing`.
- A distribution stores its web ACL itself, as on AWS, and AWS WAF refuses to associate one. So the pages of AWS WAF change the distribution. A new web ACL works at once, also for a distribution that isn't deployed yet: a blocked request gets 403.
- A web ACL needs the scope "CloudFront (Global)", and one that protects a distribution can't be deleted. The emulator stores any text that is no ARN without a complaint.
- The rule group for known bad inputs blocks every request to 127.0.0.1 with its rule `Host_localhost_HEADER`. In the web ACL that Playground makes, this rule only counts. The rule group with IP addresses of bad reputation, and the one against DDoS attacks, block nothing here. The core rules refuse a request without the header `User-Agent`, as on AWS, so a script has to send one.
- When the web ACL can't be set on the distribution, a new one is deleted again.
- Geographic restrictions work: the answer is 403. A request from this machine counts as one from the United States, unless its header `CloudFront-Viewer-Country` names another country. AWS doesn't take the country from the viewer. A geo-based rule of AWS WAF ignores the header: for it, every request comes from the United States.
- A list without a country is refused, and so is a code that CloudFront doesn't know. AWS WAF knows Kosovo (XK), CloudFront doesn't. The emulator takes the same country twice.
- A behavior with a key group answers 403 to a request without a signature, also for HEAD and OPTIONS. Signed URLs with a canned or a custom policy and signed cookies work with an RSA key and SHA-1. A signature that has expired or that a key outside of the group made gets 403. A change of a group works at once.
- The emulator takes ECDSA keys and refuses every signature that was made with one. It refuses RSA signatures with SHA-256 too, which CloudFront takes.
- With a trusted signer the emulator asks for no signature, so everybody gets the content. A behavior that also has a key group asks for one.
- The emulator takes a public key with P-384 and a key without a name. AWS refuses both, and so does the form.
- CloudFront keeps the line ends of a public key (LF, CRLF or CR) and refuses an edit that sends other ones as a change of the key (400). An answer names them only in its raw text, because XML makes LF of all of them. So Playground tries the three when it saves a description. The description of a key that mixes them can't be changed: the emulator answers that the key can't be modified (400).
- The names of public keys and key groups are unique, and upper and lower case count. A public key that is in a group can't be deleted (409), and neither can a key group that a behavior trusts (409).
- A distribution can trust four key groups at most, over all its behaviors.
- Access logs arrive in the bucket a few seconds after a request, as a compressed file for each request. The folders AWSLogs, the account and `cloudfront` stand below the prefix of the bucket too. AWS leaves them out when there is a prefix.
- Of the output formats, only JSON looks different. Plain, W3C, Raw and Parquet are the same lines of text without a heading. Without a delimiter the fields follow each other without a gap, so the form always sends one.
- The emulator replaces `{distribution_id}`, `{accountid}`, `{region}`, `{yyyy}`, `{MM}`, `{dd}` and `{HH}` in the partitioning, and leaves `{DistributionId}` and `{distributionid}`, which the documentation of AWS names, as they are. The form warns about these two. With Hive-compatible paths it names only the folders of the account and the service, not those of the date.
- A distribution can have one delivery source (400 for a second one), and Playground uses the one that is there. The emulator takes a destination whose bucket doesn't exist, and nothing arrives. It takes records without the date and the time too. AWS refuses them, and so does the form.
- The emulator needs no bucket policy for the deliveries. AWS adds one to the bucket when its console adds the destination. Playground doesn't.
- The legacy logging needs a bucket with ACLs enabled: "The S3 bucket that you specified for CloudFront logs does not enable ACL access" (400). It gives the account of the logs access in the ACL of the bucket. When it is turned off, CloudFront forgets the bucket and the prefix, and keeps the choice about cookies.
- "Cookie logging" decides only about the cookies in the legacy logs. The other destinations have them when the field `cs-cookie` is chosen. On AWS the setting counts for both.
- The delete of a distribution leaves its deliveries behind in CloudWatch Logs, where no page shows them. Playground deletes those whose delivery destination has a name that it gave (`CreatedByCloudFront-<distribution ID>-` and 8 hexadecimal digits), and its delivery source when no other delivery uses that. What was made elsewhere stays.
