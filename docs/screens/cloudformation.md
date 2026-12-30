# AWS CloudFormation screen specs

CloudFormation: stacks, their change sets, drift and exports. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/cloudformation.md` records what is built and what is left out.

## Captures

Saved console pages of 2026-12-28: the empty and the filled list of stacks, the four steps of "Create stack", every tab of a stack, the events of a complete, a failed and an updated stack with the validation details, the four steps of "Create change set", every tab of a change set, the dialogs that execute and delete a change set, the dialog that deletes a stack (complete and rolled back), a stack during its deletion, the menus "Update stack" and "Stack actions", and the first step of "Update stack". They are private: they hold an account, its user and the Region. Never copy a value from them into the repo.

Built without a capture (from console conventions):

- Steps 2 to 4 of "Update stack", which follow those of "Create stack".
- The dialogs "Edit termination protection", "Cancel update stack?", "Continue update rollback" and "Roll back stack?". The menu item "Roll back stack" is new too: a stack with the status CREATE_FAILED or UPDATE_FAILED needs it.
- The options of the delete dialog for a stack whose deletion failed, and its warnings about termination protection, an export in use and a nested stack.
- "Create change set" on the review page of "Create stack": a dialog that asks for the name and the description.
- "Table view" of a changed resource, and the split panel without a chosen resource.
- "View processed template" on the tab "Template".
- "Change sets for nested stacks" in the overview of a change set.
- The table of a failed validation on the tab "Validation results" of a change set. It has the columns of the dialog that the events open.
- The page "Drifts" and the page "Exports".
- The alerts on a stack page: a deletion that was given up, a stack in review, a rollback that failed.

## Shared chrome

- **Browser title:** "Stack", "Create stack", "Stack `<name>`", "Update stack", "Create change set" and "Change set details", each followed by "| CloudFormation | `<region>`". "Drifts" and "Exports" (convention).
- **Breadcrumbs:** "CloudFormation" > "Stacks" > the stack > the page. A change set has "Change sets: `<name>`".
- **Side nav:** "Stacks" and "Exports". The page of a stack, the forms and a change set open with the nav closed.
- **Dates:** `2026-12-01 10:00:00 UTC+0100`, in the time zone of the browser.
- **Statuses** are shown as CloudFormation writes them, for example `CREATE_COMPLETE`. A status with ROLLBACK or FAILED is red, also `UPDATE_ROLLBACK_COMPLETE` (convention), one that ends in `_IN_PROGRESS` blue, another one that ends in `_COMPLETE` green.
- **Info:** the console has one "Info" link on these pages, at "Specify template".

## Playground routes

| Path                                                       | Page                                        |
| ---------------------------------------------------------- | ------------------------------------------- |
| `/cloudformation`                                          | Redirects to the list                       |
| `/cloudformation/stacks`                                   | Stacks                                      |
| `/cloudformation/stacks/create`                            | Create stack                                |
| `/cloudformation/stacks/:stackId`                          | Stack, `?tab=` for the tab                  |
| `/cloudformation/stacks/:stackId/update`                   | Update stack                                |
| `/cloudformation/stacks/:stackId/drift`                    | Drifts, `?detection=` for one that runs     |
| `/cloudformation/stacks/:stackId/change-sets/create`       | Create change set                           |
| `/cloudformation/stacks/:stackId/change-sets/:changeSetId` | Change set, `?tab=` for the tab             |
| `/cloudformation/exports`                                  | Exports, `?export=` for the selected export |

`:stackId` is the ID of the stack, an encoded ARN: a deleted stack is found by it only, and a new stack can have the name of a deleted one. A page that is opened with the name goes on to the ID. `?status=` and `?nested=false` hold the filters of the list, also beside an open stack.

The API is mounted at `/api/cloudformation`.

## Stacks

- **Header:** "Stacks" with "(n)", refresh, "Delete stack", "Update stack" (menu), "Stack actions" (menu), "Create stack". The console has a menu at "Create stack"; its other items are left out, so it is a button here.
- **Update stack:** "Create a change set", "Make a direct update".
- **Stack actions:** "Edit termination protection", "View drift results", "Detect drift", "Create a change set", "Cancel update stack", "Continue update rollback", and "Roll back stack" (convention). A disabled item says why.
- **Search:** "Search by stack name". **"Filter status":** "Active", "Complete", "Failed", "Deleted", "In progress". **"View nested":** on at first.
- **Columns:** "Stack name" (link; a nested stack has the badge "NESTED"), "Status", "Created time" (sorts, newest first), "Description".
- **Selection:** one row.
- **Empty:** "No stacks", "No stacks to display", with "Create stack".

## Create stack

Steps: "Create stack", "Specify stack details", "Configure stack options", "Review and create".

### Create stack

- **"Prerequisite - Prepare template"**, "Prepare template": "Every stack is based on a template. A template is a JSON or YAML file that contains configuration information about the AWS resources you want to include in the stack." One tile: "Choose an existing template", "Upload or choose an existing template."
- **"Specify template"** (Info), with links to the sample templates and the guide. "Template source", "A template is a JSON or YAML file that describes your stack's resources and properties.":
  - "Amazon S3 URL", "Provide an Amazon S3 URL to your template.": the field "Amazon S3 URL" with the hint "Amazon S3 template URL".
  - "Upload a template file", "Upload your template directly to the console.": "Choose file" with "JSON or YAML formatted file".
- **Footer of the section:** "S3 URL: Will be generated when template file is uploaded" as in the console, for a file of more than 51,200 bytes. Playground sends a smaller file without storing it and says so.
- **Large files:** Playground stores them in the private bucket `playground-cf-templates-<account id>-<region>`, which it makes when it is needed first. An info alert says so before the user goes on.
- "Next" asks CloudFormation for a summary of the template. A template that it refuses keeps the page with the reason.
- A typed URL and a chosen file stay when the user looks at the other source, or at "Use existing template" of an update.

### Specify stack details

- **"Provide a stack name"**, "Stack name", placeholder "Enter a stack name": "Stack name must contain only letters (a-z, A-Z), numbers (0-9), and hyphens (-) and start with a letter. Max 128 characters. Character count: n/128."
- **"Parameters"**, "Parameters are defined in your template and allow you to input custom values when you create or update a stack.": one field per parameter, sorted by name, or in the groups of `AWS::CloudFormation::Interface` with its labels. The placeholder is "Enter `<type>`". A parameter with allowed values is a select, a list of them a multiselect.
- **NoEcho parameters** are password fields. When the template has a default for one, the field stays empty and says that it can (convention): the API never answers the default.
- **Without parameters:** "No parameters", "There are no parameters defined in your template".

### Configure stack options

- **"Tags - optional"**, "Add new tag", up to 50.
- **"Permissions - optional"**, "IAM role - optional": the roles that CloudFormation can assume.
- **"Stack deployment options"**: "Behavior on provisioning failure" with "Roll back all resources" and "Disable rollback"; "Delete newly created resources during a rollback" with "Use deletion policy" and "Delete all newly created resources". The second question is only for a rollback.
- **"Additional settings"**, closed sections:
  - "Stack policy - optional": "No stack policy", "Enter stack policy", "Upload a file". The typed text and the file both stay when the other one is chosen.
  - "Rollback configuration - optional": "Monitoring time - optional" (0 to 180 minutes), "CloudWatch alarm - optional" (up to 5 ARNs).
  - "Notification options - optional": "SNS topic ARN - optional" (up to 5), "Create new SNS topic".
  - "Stack creation options - optional": "Timeout", "Termination protection" with "Deactivated" and "Activated".
- **"Capabilities"**, only when the template needs one: the reason of CloudFormation and a checkbox per capability, "I acknowledge that AWS CloudFormation might create IAM resources.", "... with custom names." and "... might require the following capability: CAPABILITY_AUTO_EXPAND". "Next" needs every one.

### Review and create

"Step 1: Specify template", "Step 2: Specify stack details" and "Step 3: Configure stack options", each with "Edit". The value of a NoEcho parameter is hidden. Footer: "Cancel", "Previous", "Create change set", "Submit". "Submit" says "Create initiated for `<stack ID>`" and opens the events.

A change set for a new stack does not take a stack policy, a timeout, termination protection or the deletion of new resources. The dialog says which of these the user has set.

## Stack

- **Beside it:** the list of stacks with its filters, as a card per stack: name, created time, status. It can be closed, and "Show stacks" opens it again. Another stack opens with the same tab.
- **Tabs:** "Stack info", "Events", "Resources", "Outputs", "Parameters", "Template", "Change sets".
- **Polling:** every 2 seconds while the status ends in `_IN_PROGRESS`, except `REVIEW_IN_PROGRESS`, which waits for the user. It stops with the operation, and when the stack is gone.

### Stack info

- **"Overview":** "Stack ID" (copy), "Description", "Status", "Detailed status", "Status reason", "Root stack", "Parent stack", "Created time", "Updated time", "Deleted time", "Drift status", "Last drift check time", "Termination protection", "IAM role".
- **"Latest operations":** "Operation n" with "Operation ID" and "Operation type".
- **"Tags (n)", "Stack policy", "Rollback configuration", "Notification options"** with their descriptions and empty texts.

### Events

- **Rows** are grouped by operation, newest first. A group can be closed.
- **Columns:** "Operation ID", "Timestamp" (sorts), "Logical ID", "Status", "Detailed status", "Status reason". The logical ID links to the resource. That of the stack itself is text, because the link would lead to the same page.
- **"View root cause"** goes to the first failure of the last failed operation, which has the label "Likely root cause". It is disabled without one.
- **Alert:** "The resource `<logical ID>` is in a `<status>` state", which opens with the reason.
- **Validation:** the detailed status "VALIDATION_FAILED" opens "These issues have blocked your deployment. Review the errors and update your template." and then the dialog "Validation results" with "Logical ID", "Resource type", "Path" and "Reason". It has the results of the operation of that event.
- **"Search events"** looks through the columns. The table begins with 50 events, and "Show older events" (convention) adds more. With the oldest first, it begins with the oldest event of the stack, and the button is "Show newer events".
- Events without a status are not listed, as in the console: those of a change set that is created.

### Resources, Outputs, Parameters

- **Resources:** "Logical ID", "Physical ID" (link to the page of the resource in Playground), "Type", "Status". A type without a page is text, and so is a record of Route 53, whose ID names no hosted zone.
- **Outputs:** "Key", "Value", "Description", "Export name" (link to "Exports").
- **Parameters:** "Key", "Value", "Resolved value". A NoEcho parameter shows `****`.
- Each has a search, sorting, pages and a refresh.

### Template

The text as it was sent, with its comments, line numbers and the colours of the console, and "Copy template" (convention). "View processed template" shows it after macros and transforms.

### Change sets

- **Columns:** "Name" (link), "Created time", "Status", "Description". Newest first, one row at a time.
- **Actions:** "Delete change set", "Execute change set", "Create change set".
- **Empty:** "Empty change sets", "No change sets to display".

## Update stack

- **Step 1**, "Update stack": "Use existing template", "Proceed with the template you are already using for this stack.", or "Replace existing template", "Replace your existing template with a new template." with the sections of "Create stack".
- **Parameters** begin with the values of the stack. A NoEcho parameter has "Use previous value", which is on at first. What the user does not change goes out as `UsePreviousValue`, never as `****`.
- **Options** begin with those of the stack. "Use existing role" and "Use existing stack policy" leave both as they are. "Change IAM role" needs a role: CloudFormation keeps the old one when an update names none, so a stack cannot lose its role. The timeout and the termination protection belong to the creation only.
- A stack with the status CREATE_FAILED or UPDATE_FAILED takes only "Disable rollback".
- **Changed elsewhere:** the update names the status, the time of the last update and, when the policy is replaced, the policy that the page showed. When they are not the current ones, nothing is saved: the form keeps the user's edits, takes the rest anew and starts at step 1.

## Create change set

Steps: "Create change set for `<stack>`", "Specify change set details", "Configure change set options - optional", "Review change set".

- **Step 1:** the choice of the template as on "Update stack".
- **Step 2:** "Change set details" with "Change set name" ("Change set name can include letters (A-Z and a-z), numbers (0-9), and hyphens.", filled with a proposal) and "Change set description - optional", then "Parameters".
- **Step 3:** "Tags", "Permissions", "Stack deployment options", "Additional settings" with "Rollback configuration", "Notification options" and "Change sets for nested stacks". A closed section with an error opens.
- **Step 4:** the review, and "Create change set". Playground says "Change set `<name>` was requested.", because it can still fail then.
- **The role** and **a stack that was changed elsewhere** work as on "Update stack". A change set holds every option of the form, so an old form would take an update back that was made since.

## Change set

- **Header:** the name, "Delete change set", "Execute change set". A disabled button says why.
- **"Overview":** "Change set ID" (copy), "Created time", "Description", "Change set type", "Behavior on provisioning failure", "Change sets for nested stacks", "Change set status", "Change set status reason", "Execution status".
- **An empty change set** has the status FAILED. An info alert (convention) says that the template and the parameters are the same as those of the stack.
- **While it is created**, the page has no changes yet and looks again every 2 seconds.
- **"Resource changes (n)":** "Find changes", the columns "Logical ID", "Action", "Resource type", "Replacement", "Nested change set", "Policy action". A chosen row opens "Logical ID: `<ID>`" below with "JSON view" ("Previous template" beside "Proposed resource state", changed lines marked) and "Table view".
- **"Input":** "Parameters", "Tags", "Rollback configuration", "Notification options", "Capabilities".
- **"Template"**, **"JSON changes"**.
- **"Validation results":** "All deployment validations have passed.", or the failures.
- **"Execute change set?":** "Behavior on provisioning failure", which was chosen with the change set and is disabled, and "Delete newly created resources during a rollback". The execution names the state of the stack that the page showed: a change set is made for one state, and it would take back an update made since. Then "`<change set ID>` has been executed", and the events of the stack open.
- **"Delete `<name>`?":** "Delete change set `<name>` permanently? This action cannot be undone.", the name typed.

## Delete stack

- "Delete stack?", "Delete stack `<name>` permanently? This action cannot be undone.", "Deleting this stack will delete all stack resources. Resources will be deleted according to their DeletionPolicy.", the name typed, "Cancel" and "Delete stack". Then "Delete initiated for `<stack ID>`".
- **Reasons that keep the stack** (convention): termination protection, and an export that another stack imports. "Delete stack" is disabled then. The dialog reads the state anew when it opens.
- **After DELETE_FAILED** (convention): "Try the same deletion again", "Delete the stack but retain resources" with the resources whose deletion failed, and "Force delete the stack".
- When CloudFormation gives a deletion up because of an export, the stack has its old status back. The page of the stack says why it is still there.

## Drifts

Built without a capture. "Detect stack drift"; "Stack drift status" with "Drift status", "Last drift check time" and "Stack"; "Resource drift status (n)" with "Logical ID", "Physical ID", "Type", "Drift status" and "Last drift check time". A chosen row opens its differences below: "Property", "Change", "Expected value", "Current value". The value of a property that a NoEcho parameter fills is `****`.

## Exports

Built without a capture. "Exports (n)" with "Export name", "Export value" and "Exporting stack". A chosen row lists "Stacks that import `<name>`" below.

## Hidden parameters

- The API never answers the default of a NoEcho parameter, or a value that CloudFormation gives away: property values in change sets and drift results. The properties in events are left out as a whole.
- **What counts as hidden** in a change set and a drift result: every property that uses the parameter with `Ref`, `Fn::Sub` or any function around them; one that depends on a condition about the parameter; and one that reads a resource with such a property, over any number of resources. When a function stands above the properties (`Fn::If`), all properties of the resource are hidden.
- **The ID and the ARN** of a resource stay readable only where the hidden property cannot be part of them: the environment of a Lambda function, the value of an SSM parameter, the string of a secret, the master password of a database, the containers of a task definition and the parameters of a nested stack. In any other case both are hidden too.
- **A reference to a secret** (`{{resolve:secretsmanager:...}}` and `ssm-secure`) is shown as it is in the template. The current value that a drift result compares it with is hidden.
- **Shown as in AWS:** an output that refers to a NoEcho parameter, and the text of the template with the default in it.
- A form keeps the value only as long as it is open, and so does the request in the cache.

## Left out

- "With existing resources (import resources)", "Import resources into stack" and the automatic import of resources in a change set.
- Template studio ("Build from Infrastructure Composer") and the IaC generator.
- The tab "Git sync", and "Sync from Git" as a template source.
- "Set alias" and the alias of a stack.
- "Timeline view" of the events, the column "Invocations", and the links to CloudTrail.
- "Express mode" at creation, update, execution and deletion.
- The "Change set type" tiles: Playground makes standard change sets. Drift-aware ones are left out.
- The columns "Module" and "Invocations" of the resource changes, and the tab "Custom controls".
- "Validations summary", and the section with the validations of the account.
- "View in Application Manager" and "Open quick-create link".
- The temporary stack policy for one update, and the preview of the changes in the review of an update.
- StackSets, the registry (public and activated extensions), Hooks and stack refactoring.

## Emulator behaviour

- **Time:** most stacks take 1 to 3 seconds. A wait condition ends after about 2 seconds without a signal.
- **Validation:** a property with a wrong type or a value that is not in the list of the type stops an operation before it begins. The stack fails with the detailed status `VALIDATION_FAILED`, and a change set gets the status FAILED.
- **Events:** within an operation, those of the stack come before those of its resources, so the API sorts them by time. One page has 100 events.
- **The list of resources** gets a resource only after its operation ends. The events have it at once.
- **Parameters** come in the order of the template.
- **The summary of a stack's template** describes it after its transforms: it names no transform and leaves `CAPABILITY_AUTO_EXPAND` out, but an update with the existing template needs it. The API compares the original with the processed template, which differ only with a transform, and adds both.
- **The summary of a new template** is refused when `Fn::ForEach` repeats resources ("Every Resources object must contain a Type member."), so the forms cannot use such a template. CloudFormation in the emulator itself creates the stack.
- **NoEcho:** the template summary answers the default in clear text. Change sets with property values, drift results and the properties in events hold the value too.
- **Drift of a secret reference:** a property with `{{resolve:secretsmanager:...}}` counts as changed, because the reference is compared with the value of the secret.
- **YAML anchors and aliases** are refused. Template URLs begin with `https://`; both forms of an S3 address work, `s3://` does not.
- **The processed template** of a transform is JSON with its references. Without a transform it is the original text.
- **An update without changes** is refused with "No updates are to be performed.". What an update leaves out stays as it is: parameters, tags, topics, the rollback configuration and the role. An empty list clears it.
- **Request tokens:** a second create with the same token answers the same stack. A second update is refused with `TokenAlreadyExistsException`, which the API takes as done.
- **A change set by the stack ID** failed up to release 1.0.1407 when a property used the ARN or the name of a resource whose name CloudFormation makes, because the emulator built that name from the ID. It works since release 1.0.1502. The API sends the name of the stack.
- **A pending change set** answers its changes already, but not its processed template: "The Processed template is not available for change set ... in CREATE_PENDING state".
- **Change sets:** a change set can still be executed after a direct update, and then takes the update back. The API refuses that. A change set that only gives another value to a parameter without use is complete and has no changes. A failed execution leaves it with `EXECUTE_FAILED`. `OnStackFailure` and `DisableRollback` don't go together at execution. When the only change set of a stack in review is deleted, the empty stack stays, and creating a stack with its name is refused. The change set of a nested stack can't be executed by itself.
- **Failed operations:** a stack with the status ROLLBACK_COMPLETE can only be deleted. CREATE_FAILED and UPDATE_FAILED take an update only with rollback disabled, or a rollback.
- **Cancelling an update** rolls it back. With rollback disabled, the stack stays at UPDATE_FAILED.
- **UPDATE_ROLLBACK_FAILED** happens when a resource was deleted behind the stack. Continuing fails again until the resource is skipped.
- **Deletion:** refused during an update, possible during a creation. The template, the resources and the events of a deleted stack stay readable by its ID; its policy, change sets and drift results don't.
- **An export in use** gives the deletion up with "Delete canceled. Cannot delete export ... as it is in use by ...", and the old status comes back. `ListImports` refuses an export that nobody imports; the API answers an empty list.
- **A bucket with objects** fails to delete and leaves the stack at DELETE_FAILED.
- **Roles:** the permissions of the IAM role are not checked.
- **Rollback alarms:** an alarm that does not exist is accepted. A monitoring time keeps the stack in progress for these minutes.
- **Queues:** SQS refuses a queue with the name of one that was deleted a short time before, so a template that names its queue can't be created twice in a row.
