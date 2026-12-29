# WAF & Shield screen specs

AWS WAF in its new console: "Protection packs (web ACLs)", where all work on a web ACL is in panels at the side. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/waf.md` records what is built and what is left out.

## Captures

The saved console pages are of 2026-12-29. They hold account values, so they are private: never copy a value from them. They show the list with its menu, the create page, the panels of a web ACL, the rule forms, the managed rule groups, the resources, the IP sets, the rule groups, the dashboard with its sampled requests, and the logging page with the form for a destination.

Built without a capture (from console conventions):

- What "Configure" of the default action and the pencil next to the description open.
- The list of custom response bodies with entries, and the form for an existing one.
- The scope on the create page, and its section "Customize protection pack (web ACL)" when it is open.

## Shared chrome

- **Name:** "WAF & Shield" in the side navigation, the breadcrumbs and the browser title. Services menu category "Security, Identity, & Compliance".
- **Side navigation:** the section "AWS WAF" with "Protection packs (web ACLs)".
- **Wording:** the console calls a web ACL "protection pack (web ACL)".
- **Left out everywhere:** the notices about prices and new features, everything about AI traffic, bots and monetization, and AWS Shield.

## Playground routes

| Path                                      | Page                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `/waf`                                    | Redirects to the list                                                  |
| `/waf/web-acls`                           | List of web ACLs                                                       |
| `/waf/web-acls?webAcl=<key>&panel=&item=` | The same list with a panel of the web ACL open; no `panel` = the first |
| `/waf/web-acls/create`                    | Create protection pack (web ACL)                                       |

`<key>` is `regional/<name>/<id>` or `global/<name>/<id>`, as the ARN ends. The API uses the same three parts.

## Panels

- A panel is at the side, takes half of the window, and has no preferences. Its title is at the top; the way back, "Cancel" and the other buttons are in the content.
- **Its address is in the query of the list**, so a link, a reload and the back button work, and the list keeps its filter. Closing the panel takes it out of the address. An unknown name shows the first panel, a deleted web ACL "not found".
- **Unsaved input:** closing the panel, the back button, a link to another panel or page and a reload ask first: "Leave page", "Are you sure that you want to leave the current page? The changes that you made won't be saved." with "Cancel" and "Leave" (convention). The back button out of the list itself can't be stopped.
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

## Custom response bodies

- Title "Custom response bodies for `<name>`", "Create new custom response body".
- **Form:** "Response body object name" (1-128 characters: letters, digits, hyphen, underscore; fixed later), "Content type" (JSON, HTML, Plain text), "Response body" ("Response body cannot exceed 4 KB in size."), "Cancel", "Save", and "Delete" for an existing one.

## Delete protection pack (web ACL)

"Delete `<name>`", "Are you sure you want to delete the Protection pack (web ACL) `<name>`? This will delete the selected Protection pack (web ACL). Deleting the Protection pack (web ACL) cannot be undone.", 'To confirm deletion, type "delete" in the field'. One that protects a resource can't be deleted: the dialog says why and leads to "Manage resources".

## Create protection pack (web ACL)

One page. Left out on purpose: "Tell us about your app", the packs of recommended rules and the price estimate.

- **Select resources to protect (n):** "Search for a resource by its name or type", Name, Type, "Remove", "Add resources" with "Add regional resources" and "Add CloudFront or Amplify resources", "No resources to display", "You can add regional or global resources, or skip this step to continue." The dialog has the same title, "Resources (n)", "Cancel" and "Add". The column "Protected by" (convention) names the web ACL that a resource has now: a resource has only one, so the dialog says which one it leaves.
- **Scope** (convention): "Regional" or "CloudFront (Global)". The first resource decides it.
- **Choose initial protections:** the AWS-managed rule groups with their capacity, or none. A chosen group becomes the rule `AWS-<group>` with its default version and its own actions.
- **Name and describe:** Name, "Used to identify this app protection and its CloudWatch metrics", "Name cannot be changed later. Valid characters are letters, numbers, and hyphens (-)." (the emulator and AWS take underscores too); "Description - optional", up to 256 characters.
- **Customize protection pack (web ACL) - optional:** default action, CloudWatch metrics with their name (the name of the web ACL until it is edited), sampled requests.
- Afterwards the list opens with the panel of the new web ACL.

## Emulator behaviour

- WAF takes a description only from 3 characters on, with letters, digits, spaces and `+ = : # @ / - , . _`. AWS has the same rule.
- A web ACL that protected a load balancer, user pool or Amplify app keeps the association after that resource was deleted. It can't be removed any more (`DisassociateWebACL` answers "not found"), and so the web ACL can't be deleted until the emulator starts again. The delete dialog says so. A deleted REST API takes its association with it.
