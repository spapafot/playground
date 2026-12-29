# Parameter Store screen specs

Parameter Store, a part of AWS Systems Manager. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/ssm.md` records what is built and what is left out.

## Captures

Twelve saved console pages of 2026-12-28, of one standard String parameter:

| Screen                                                             | Console URL                                                   |
| ------------------------------------------------------------------ | ------------------------------------------------------------- |
| My parameters, and the same with the filter open                   | `/systems-manager/parameters`                                 |
| Create parameter: String, SecureString, and Advanced with policies | `/systems-manager/parameters/create`                          |
| Edit parameter                                                     | the page of the parameter, "Edit"                             |
| Parameter page: Overview, History (one and two versions), Tags     | `/systems-manager/parameters/<name>/description` and siblings |
| Delete parameters dialog                                           | on My parameters                                              |

Built without a capture (from the AWS guide and console conventions):

- The tabs "Public parameters" and "Settings", and the page "Manage settings".
- A SecureString on the parameter page ("Show decrypted value", the key), the allowed pattern and the policies there.
- The fields of "Absolute time" and "Relative time", and the two names of the notification types.
- The dialogs "Manage labels" and "Manage tags".
- "Edit parameter" for a SecureString and for an advanced parameter.
- The empty states, error messages and success messages.

## Shared chrome

- **Browser title:** the console reads "`<page>` - AWS Systems Manager - Parameter Store". Playground builds `<page> | AWS Systems Manager - Parameter Store | us-east-1`. The pages are "My parameters", "Create parameter", "Overview", "History: `<name>`" and "Tags: `<name>`". The edit page is "Edit parameter: `<name>`".
- **Breadcrumbs:** "AWS Systems Manager" > "Parameter Store" > `<name>` > "Overview", "History", "Tags" or "Edit parameter".
- **Side nav:** title "AWS Systems Manager", one item "Parameter Store". The other parts of Systems Manager are not in Playground.

## Playground routes

| Path                              | Page                                                               |
| --------------------------------- | ------------------------------------------------------------------ |
| `/ssm/parameters?tab=`            | The list; tabs `public-parameters` (with `service`) and `settings` |
| `/ssm/parameters/create`          | Create parameter                                                   |
| `/ssm/parameters/manage-settings` | Manage settings                                                    |
| `/ssm/parameters/:name/:tab`      | Parameter page: `overview`, `history` or `tags`                    |
| `/ssm/parameters/:name/edit`      | Edit parameter                                                     |

- `:name` is one URL-encoded segment, as a name holds slashes. A parameter can be called "create", so its pages always have one segment more than the pages of the list.
- The names "." and ".." are valid. They get a leading slash in the URL, which Parameter Store reads as the same name.
- The API is mounted at `/api/ssm` and addresses a parameter as `/parameters/<encoded name>`.

## My parameters

- **Announcement** above the title: "New: validated parameter data types" / "Parameter Store can now validate values such as regions, numbers, booleans, hostnames, and URLs when you save them. Some data types require the Advanced tier." It can be dismissed, which this browser remembers.
- **Title** "Parameter Store", tabs "My parameters", "Public parameters", "Settings".
- **Table** "My parameters", without a count. Actions in order: refresh (icon), "View details", "Edit", "Delete", primary "Create parameter". "View details" and "Edit" need one selected row, "Delete" at least one.
- **Filter:** placeholder "Filter parameters", with the properties of the console in its order. Parameter Store does the filtering, so several filters all have to match, and typed text without a property looks through the names.

| Property         | Operators                     | Filter of the API                    |
| ---------------- | ----------------------------- | ------------------------------------ |
| Name             | Contains, Starts with, Equals | `Name`                               |
| Tier             | Equals                        | `Tier`                               |
| Path (one-level) | Equals                        | `Path`, `OneLevel`                   |
| Path (recursive) | Equals                        | `Path`, `Recursive`                  |
| Type             | Equals                        | `Type`                               |
| Tag key          | Equals                        | `tag:<key>` without values           |
| KeyID            | Equals, Starts with           | `KeyId`, on the key as it was chosen |
| Data type        | Equals                        | `DataType`                           |

- **Columns:** "Name" (link), "Tier" (grey badge), "Type", "Data type", "Last modified" ("Fri, 02 Jan 2026 10:00:00 GMT"). All sort, and none is sorted at first. Pages and the preferences of the page size.
- **Delete dialog:** "Delete parameters", "Are you sure you want to delete the parameters?", "Names" with a list, "Cancel" and the primary "Delete parameters". After a deletion that stops halfway the dialog keeps the names that are left.

Left out: "Ready to scale? Enable higher throughput to handle more API calls", because the emulator limits no requests.

## Public parameters

"Select a service", then the table "Public parameters" of that service with a search box. The parameters open on a page with the overview only. Nothing loads before a service is chosen.

## Settings

The tab shows "Default tier" and "Parameter throughput", with "Manage settings". The page "Manage settings" has the containers "Default parameter tier" (Standard, Advanced) and "Parameter throughput" (Standard throughput, Higher throughput), "Cancel" and "Save settings". Intelligent-Tiering shows only when another client has stored it. Both settings say what they do in the emulator.

## Create parameter

Container "Parameter details":

- **Name:** placeholder "Enter a parameter name or path". It suggests the folders of the existing names. Hint: "When naming a parameter, you can use forward slashes (/) to organize it into a hierarchy. Learn more about hierarchies". Error for an empty or too long name: "The length for a parameter name, including the full ARN path, must be between 1 and 1,011 characters."
- **Description - Optional**.
- **Tier:** "Parameter Store offers standard and advanced parameters." The tip "Tip: Set your preferred default tier" / "Enable Advanced Tier to support larger parameter sizes and unlock additional features." with "Manage settings". Two tiles:
  - "Standard": "Use for: Configuration values"; "Store up to 10,000 parameters", "Parameter size up to 4 KB", "No additional charge", "Supports common validated data types".
  - "Advanced" with the badge "Premium": "Use for: Production workloads, large configurations, compliance"; "Parameter size up to 8 KB (2x storage)", "Support expiration and "no change" notifications", "Supports all Standard data types plus additional validated types".
- **Type:** "String" ("Any string value."), "StringList" ("Separate strings using commas."), "SecureString" ("Encrypt sensitive data using KMS keys from your account."). SecureString adds the note "Use SecureString for configuration values that require encryption such as service endpoints and account identifiers." about AWS Secrets Manager.
- **Data type:** the data types that AWS has for the chosen type. A data type of the advanced tier on a standard parameter shows "Switch to advanced".
- **KMS Key ID** (SecureString): the shared key field, with `alias/aws/ssm` at first and the note "You have selected the default AWS managed key".
- **Value:** placeholder "Unencrypted parameter value." or "Parameter value to encrypt with selected KMS key."; "Maximum length 4096 characters." or 8192.
- **Allowed pattern - Optional:** "A regular expression the whole value must match.", placeholder `^\d+$`, "Maximum length 1024 characters. Leave empty for no pattern."

Container "Parameter policies - Optional" (advanced tier only):

- **Parameter expiration:** "No expiration policy", "Absolute time" (date and time in UTC), "Relative time" (a number of hours or days from the save on).
- **Notification policies:** rows with "Policy type" (placeholder "Select a notification type"), "Policy value" and "Value type" (Hours, Days), "Remove policy", "Add policy". The form opens with one empty row, which is not saved.

Container "Tags - Optional": "You can use tags to organize and restrict access to your parameter.", "Add tag", "You can add up to 50 tags."

After the save the list opens. A refusal of Parameter Store shows at its field.

Left out: "KMS key source" with "Another account", "Cross-account sharing" in the Advanced tile and "or another account" in the description of SecureString, because the emulator has one account; "Store up to 100,000 parameters" in the Advanced tile, because it takes 10,000 in both tiers. The data type `aws:ssm:integration` belongs to the integrations of Automation.

## Edit parameter

The same fields without the tags. "Name" and "Type" are disabled. Each save makes a new version, and a save without a change makes none. A save is refused when the parameter has another version or another date than the form was opened with, so one that was deleted and created again counts as changed too. A version that another client saves during the save itself is named after it. A value keeps its Windows line breaks, and a description with line breaks gets a field of several lines.

- An advanced parameter cannot go back: "Standard" is disabled.
- `aws:ec2:image` and `aws:ssm:integration` cannot change to another data type, and no other can change to them.
- The form of a SecureString holds the decrypted value. When its key cannot decrypt it, the form opens without a value and asks for a new one.
- A save sends only the changed fields. Without a new value, the API saves the current one again.
- When the parameter got a newer version since the form was opened, the save says so, and the next one saves over it.

## Parameter page

Title: the name. Actions "Edit" and "Delete".

- **Overview**, container "Parameter details", two columns: "Name", "Description", "ARN" (copy), "Data type", "Tier" (badge), "Last modified user", "Type", "Last modified date", "Value", "Version". A SecureString shows a mask, "Show decrypted value" and "KMS Key ID". "Allowed pattern" shows when there is one. Policies have a table of their own.
- **History**, table "Versions": refresh, "Manage labels" (needs a selected version), columns "Version" (newest first), "Tier", "Labels", "Key ID", "Last modified date", "Last modified user". It has no values.
- **Manage labels** dialog: "Add new label", "Remove", "Save changes". A row says when its label moves from another version; the dialog reads the versions anew when it opens.
- **Tags**, table with "Manage tags", a search box, "Key" and "Value".
- The page looks again when the expiration of the parameter has passed, and shows "Parameter not found" once it is gone. A tab that finds the parameter gone does the same.

## SecureString values

- The list, the details and the history never answer the value of a SecureString, encrypted or plain. `GET /parameters/<name>/value` is the only route that answers it, with `Cache-Control: no-store`.
- The plain text lives in the component that asked for it. The query and the mutations that hold it are dropped as soon as the page is left (`gcTime: 0`).

## Emulator behaviour

- **Names:** `/key` is stored as `key`, and both address the same parameter. A name with levels needs its leading slash. The first level cannot begin with `aws` or `ssm`. The longest name has 967 characters; a longer one answers `AccessDeniedException`.
- **Values:** counted in characters, not bytes. An empty value and `{{ }}` are refused.
- **Data types:** all of AWS's are accepted, with every parameter type. `url`, `json`, `jsonc` and `aws:ssm:integration` are stored without a check of the value, so the form checks the first three itself.
- **`aws:ec2:image`:** the call answers a version at once. The parameter appears after about 25 ms when the AMI exists, and never when it does not. A new version with an unknown AMI is dropped the same way. The API waits for the version and says when it does not come.
- **Default tier:** the setting is stored and not read. A parameter that a call creates without a tier is always standard, whatever the setting. A call that asks for Intelligent-Tiering itself gets a standard parameter up to 4,096 characters, and an advanced one above that or with a policy.
- **Number of parameters:** 10,000 in both tiers.
- **Throughput:** no limit, with or without the setting.
- **Policies:** the expiration deletes the parameter within a few seconds of its time. A time in the past is accepted. EventBridge gets "Parameter Store Change" and "Parameter Store Policy Action" events.
- **Labels:** a label moves when another version gets it. A version has up to ten.
- **Tags:** `ListTagsForResource` for a missing parameter answers `InvalidResourceId`.
- **Error texts:** a missing parameter answers `ParameterNotFound` with the message "UnknownError". The API writes one that names the parameter.
- **Disabled key:** the details and the history of a SecureString still work, and decrypting answers `InvalidKeyId`.
- **Public parameters:** 960 in eleven services, without a list of the services. Their last modified date is the start of 1970, which the API answers as no date. The API has the list, and a live test compares it with the emulator.
