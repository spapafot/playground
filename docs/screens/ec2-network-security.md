# EC2 Network & Security screen specs

Security Groups, Key Pairs, Elastic IPs, Network Interfaces and Placement Groups. Shared chrome, routes and cross-area emulator facts are in `ec2.md`; `docs/service-coverage/ec2.md` records what is built. Labels are verbatim from the real console unless marked "(convention)".

## Captures used

All git-ignored; account values are replaced by placeholders such as `<sg id>`.

- Saved console pages of 2026-11-14: SecurityGroups (7:28:21), SecurityGroup (7:28:50), ModifyInboundSecurityGroupRules (7:28:39), ModifyOutboundSecurityGroupRules (7:29:01), Allocate Elastic IP address (7:28:00), Create key pair (7:26:40), Create network interface (7:26:54), Create placement group (7:27:06).
- An older set (`ec2/`): 07-11 (Security groups list, rules tabs, both rule editors), 12 (Create security group), 13 (Key pairs, empty), 14 (Create key pair), 15 (Network interfaces, empty), 16 (Create network interface, expanded), 19 (Elastic IP addresses, empty), 20 (Allocate Elastic IP address).
- Capture tip: the page content sits in the `srcdoc` of the page's iframe, whose id differs per page (`compute-react-frame`, `elasticips-react-frame`, ...). Take the iframe with the longest `srcdoc`.

## Not captured (built from console conventions)

- Every dropdown's options: rule Type, Source type, Destination type, Interface type, Spread level, Number of partitions, the instance and private IP selects.
- Every Actions menu as opened (the menus come from the lists' hidden row menus), every confirmation dialog, flash message and not-found state.
- Populated Key pairs, Elastic IPs and Network interfaces lists; the whole Placement groups list.
- Detail pages for an Elastic IP and a network interface; the security group Tags tab.
- The Associate Elastic IP address page, the Import key pair page, the network interface action modals (Attach, Detach, Change security groups, Change source/dest. check, Change description, Change termination behavior) and the private key download.
- The inbound 0.0.0.0/0 warning (only the outbound one was captured).

## Security Groups

### List (captured, 1 row)

- Full-page table, header h1 "Security Groups" with counter "(n)" and Info. Multi selection.
- Actions in order: refresh (aria "Refresh security groups"), "Actions", "Export security groups to CSV", primary "Create security group".
- Actions menu, verbatim, working items only: "View details", "Edit inbound rules", "Edit outbound rules", "Manage tags", "Manage stale rules", "Copy to new security group", "Delete security groups". "View details", the rule editors, "Manage tags" and "Copy" need exactly one group; "Delete security groups" needs at least one.
- "Export security groups to CSV" (split button) downloads `security-groups.csv` in the browser: the 8 columns of the table for the selected groups, or all groups when none is selected. Its menu item "Export security groups inbound/outbound rules to CSV" downloads `security-group-rules.csv` for the same groups, one line per rule, inbound rules first. Columns (convention): Security group ID | Security group name | Direction | Name | Security group rule ID | IP version | Type | Protocol | Port range | Source or destination | Description. Both files start with the byte order mark, and a name or description that starts with `=`, `+`, `-` or `@` gets an apostrophe in front, so that a spreadsheet does not run it as a formula.
- "Manage stale rules" is always enabled and opens its page with the VPC of the selected group.
- Left out: "Share security group" (it needs a second account).
- Property filter placeholder: "Find security groups by attribute or tag". Properties (convention): Name, Security group ID, Security group name, VPC ID, Description, Owner.
- Columns, verbatim: Name | Security group ID | Security group name | VPC ID | Description | Owner | Inbound rules count | Outbound rules count.
  - Name is the Name tag ("-" when missing), editable inline (pencil, convention).
  - Security group ID links to the detail page; VPC ID is plain text.
  - Counts: "1 Permission entry", "<n> Permission entries" (one entry per source of a rule, as DescribeSecurityGroupRules counts them).
- Empty state (convention): "No security groups" / "You don't have any security groups in this Region." with "Create security group".
- Split panel: "Select a security group" with no selection (verbatim); one selected: header `<sg id> - <name>`, the Details and the Inbound rules, Outbound rules and Tags tabs of the detail page; several selected (convention): "<n> security groups selected".

### Detail (captured, default group)

- h1 `<sg id> - <group name>` (no Info link), "Actions" with the same items as the list (without "View details").
- Container "Details", key-value pairs in 4 columns: Security group name, Security group ID, Description, VPC ID, Owner (each with a copy button), Inbound rules count, Outbound rules count (plain text). The console links the VPC ID to the VPC console, which Playground does not have.
- Tabs: "Inbound rules" | "Outbound rules" | "VPC associations" | "Related resources" (the console adds "- new") | "Tags". Left out: "Sharing" (it needs a second account).
- Inbound rules tab: table header h2 "Inbound rules" with "(n)"; refresh (aria "Refresh inbound rules"); "Edit inbound rules". Filter placeholder "Search". Columns, verbatim: Name | Security group rule ID | IP version | Type | Protocol | Port range | Source | Description.
  - Default row: "-" / `<sgr id>` / "-" / "All traffic" / "All" / "All" / `<sg id> / default` / "-".
  - IP version: "IPv4" or "IPv6" for CIDR sources, "-" for groups and prefix lists.
  - The rows have checkboxes (aria "Select <sgr id>"). "Manage tags" (captured, left of "Edit inbound rules") needs exactly one selected rule and opens the shared "Manage tags" dialog for its rule ID; the Name column shows the rule's Name tag.
- Outbound rules tab: the same with "Outbound rules", "Edit outbound rules" and the column "Destination". Default row: "-" / `<sgr id>` / "IPv4" / "All traffic" / "All" / "All" / "0.0.0.0/0" / "-".
- VPC associations tab (built without a capture; button and field names from the AWS guide): table "VPC associations (n)", "Resources in these VPCs can use this security group too.", with VPC ID (link) | VPC owner ID | Status | Status reason, "Disassociate VPC" and "Associate VPC". Empty: "No VPC associations" / "Only the resources in the VPC of this security group can use it." The table is read again every 1.5 seconds while a status is changing.
  - "Associate VPC": modal with the select "VPC ID" ("The default VPC and the VPC of the security group cannot be associated."), which leaves those two and the associated VPCs out. "Disassociate VPC": the same with the associated VPCs ("Network interfaces in the VPC must not use the security group any more."). A single choice is preselected. An error stays in the dialog. Flash "Started associating `<vpc id>` with security group `<sg id>`" / "Started disassociating `<vpc id>` from security group `<sg id>`".
  - A `default` group has "Associate VPC" disabled and the text "A default security group cannot be associated with another VPC."
  - The security group selects of the launch form, Spot Fleets, network interfaces and "Change security groups" of an instance also offer the groups that are associated with the VPC. Rule editors do not: a rule cannot reference such a group.
- Related resources tab (built without a capture): table "Related resources (n)", "The resources that use this security group or reference it in a rule.", with Resource type | Resource ID (link) | Name | Relationship. It lists instances, network interfaces, load balancers, Classic Load Balancers, DB instances, DB clusters, RDS Proxies, Lambda functions and ECS services ("Uses this security group"; an ECS service is named `<cluster>/<service>`), launch templates whose default or latest version has the group ("Launches instances with this security group") and other groups ("Has a rule that references this security group"). Empty: "No related resources" / "No resource uses or references this security group."
- Tags tab (convention): table "Tags (n)" with Key and Value, and "Manage tags".
- Not found (convention): "Security group not found" / "The security group `<id>` does not exist in this Region." with "Back to Security Groups".

### Edit inbound rules / Edit outbound rules (captured)

- h1 "Edit inbound rules" + Info; description "Inbound rules control the incoming traffic that's allowed to reach the instance." Outbound: "Edit outbound rules", "Outbound rules control the outgoing traffic that's allowed to leave the instance."
- Container h2 "Inbound rules" + Info. Column labels, verbatim: Security group rule ID | Type | Protocol | Port range | Source type | Source | Description - optional (outbound: Destination type, Destination).
- Row controls and aria labels (verbatim pattern "Inbound rule 1 Type" ...):
  - Security group rule ID: text, "-" for new rules (convention).
  - Type: select (options below).
  - Protocol, Port range: inputs, disabled with the fixed values of the type ("All"); editable Port range for Custom TCP / Custom UDP ("22" or "8000-8100"), editable protocol number for Custom protocol, an ICMP type select for Custom ICMP - IPv4 (convention).
  - Source type: select "Custom", "Anywhere-IPv4", "Anywhere-IPv6" (convention). "My IP" is left out: Playground has no real client IP to offer.
  - Source: "CIDR selector" autosuggest that offers the security groups and prefix lists, and accepts a typed CIDR ("Use: ..."); the chosen source shows as a token below with the raw value (`<sg id>`, a CIDR or a prefix list ID) and "Remove token for <value>". Cloudscape names this autosuggest by its column label ("Source" / "Destination") rather than its aria-label, so tests find it by that name.
  - Description - optional: input.
  - "Delete" (aria "Inbound rule 1 Delete").
- "Add rule" adds "Custom TCP", port empty, Source type "Custom" (convention).
- Buttons, verbatim: "Cancel", "Preview changes", "Save rules". "Preview changes" first checks the rows as "Save rules" does.
- Preview changes (built without a capture): modal "Preview changes" with the table Change | Security group rule ID | Type | Protocol | Port range | Source or Destination | Description. Change is "Added", "Modified" or "Deleted"; a modified rule shows each new value with "Was: <old value>" below it. A changed source kind shows as a deleted and an added rule, which is what the save does. Empty: "No changes" / "These rules match the saved rules.". Buttons "Cancel", "Save rules".
- A save changes only what the user changed: a rule that another client added after the page opened stays. When a rule to change or delete is no longer the one the page showed, nothing is saved: "The inbound rules of <sg id> changed since you opened this page. Nothing was saved. Open the page again to see the current state." (convention).
- The new rules go in before the deleted ones go, and a refused call undoes the others. When an undo fails as well, the message ends with "Some of the changes could not be undone and stayed. Check the inbound rules of `<sg id>` before you save again." (convention). A group with the maximum number of rules therefore refuses a swap: "Save the deleted rules first, then add the new ones." follows EC2's message (convention).
- The rows do not move while the mouse button is down: a source that is typed right before a click on "Save rules" shows its token, and the warning, after the click.
- A row keeps what it does not show while its type and ports are untouched. The port range of an ICMP message type is "N/A", or "Code <n>" when the rule names a code (convention).
- Warning alert when a rule has 0.0.0.0/0 or ::/0, dismissible:
  - Outbound (verbatim): "Rules with destination of 0.0.0.0/0 or ::/0 allow your instances to send traffic to any IPv4 or IPv6 address. We recommend setting security group rules to be more restrictive and to only allow traffic to specific known IP addresses."
  - Inbound (convention, the console's text): "Rules with source of 0.0.0.0/0 or ::/0 allow all IP addresses to access your instance. We recommend setting security group rules to allow access from known IP addresses only."
- Errors (convention): "Enter a port range.", "Enter a valid port range from 0 to 65535, such as 22 or 8000-8100.", "Enter a protocol number from 0 to 255.", "Choose the type Custom TCP for protocol 6." (also Custom UDP for 17 and Custom ICMP - IPv4 for 1), "Enter a source." / "Enter a destination.", "Enter a valid CIDR block, security group ID or prefix list ID.", "Descriptions can have up to 255 characters.", "Descriptions can include only a-z, A-Z, 0-9, spaces and ._-:/()#,@[]+=&;{}!$*."
- Save: changed rules go through ModifySecurityGroupRules and keep their rule IDs; removed rules are revoked by ID; new rules are authorized. A rule whose source kind changed (CIDR to group, IPv4 to IPv6, CIDR to prefix list) is revoked and authorized again and gets a new ID, because the emulator refuses that modification. Flash (convention): "Inbound security group rules successfully modified on security group (`<sg id>` | `<name>`)", then back to the detail page.

Rule types (convention, the console's list and order; protocol and port are fixed for named types):

| Type                                                 | Protocol      | Port range             |
| ---------------------------------------------------- | ------------- | ---------------------- |
| Custom TCP / Custom UDP                              | TCP / UDP     | editable               |
| Custom ICMP - IPv4                                   | ICMP type     | "All" or the ICMP code |
| Custom protocol                                      | number        | All                    |
| All TCP / All UDP                                    | TCP / UDP     | 0 - 65535              |
| All ICMP - IPv4 / All ICMP - IPv6                    | ICMP / ICMPv6 | All                    |
| All traffic                                          | All           | All                    |
| SSH 22, SMTP 25, DNS (UDP) 53, DNS (TCP) 53, HTTP 80 | TCP (UDP)     | fixed                  |
| POP3 110, IMAP 143, LDAP 389, HTTPS 443, SMB 445     | TCP           | fixed                  |
| SMTPS 465, IMAPS 993, POP3S 995, MS SQL 1433         | TCP           | fixed                  |
| NFS 2049, MYSQL/Aurora 3306, RDP 3389, Redshift 5439 | TCP           | fixed                  |
| PostgreSQL 5432, Oracle-RDS 1521, WinRM-HTTP 5985    | TCP           | fixed                  |
| WinRM-HTTPS 5986, Elastic Graphics 2007              | TCP           | fixed                  |

An existing rule shows the named type whose protocol and port match (tcp 22 is "SSH"), otherwise the custom type.

### Create security group (captured, old 12)

- h1 "Create security group" + Info; description "A security group acts as a virtual firewall for your instance to control inbound and outbound traffic. To create a new security group, complete the fields below."
- Container "Basic details":
  - "Security group name" + Info, placeholder "MyWebServerGroup", constraint "Name cannot be edited after creation."
  - "Description" + Info, placeholder "Allows SSH access to developers".
  - "VPC" + Info: VPC select, the default VPC preselected.
  - Errors (convention): "Enter a security group name.", "Names can't start with sg-.", "Enter a description.", up to 255 characters each, and the same allowed characters as in a rule description.
- Container "Inbound rules" + Info: empty "This security group has no inbound rules." and "Add rule". The rule rows have no "Security group rule ID" column.
- Container "Outbound rules" + Info: one row "All traffic" / "All" / "All" / "Custom" / 0.0.0.0/0, the outbound warning, "Add rule".
- Container "Tags - optional", "You can add up to 50 more tags".
- Buttons "Cancel", "Create security group". Flash (convention): "Security group (`<sg id>` | `<name>`) was created successfully", then the detail page. If a rule is refused, the new group is deleted again and the error is shown, so the create is all or nothing. A refusal shows in the form, above its buttons (convention). The same on the rule editors and on Create network interface.
- "Copy to new security group" opens this page with the group's description, VPC and rules prefilled (`?copyFrom=<sg id>`); rules that referenced the copied group itself keep that reference.

### Manage stale rules (built without a capture)

- Opened from the Actions menus. AWS documents the steps: choose a VPC, then delete the stale rules of its groups.
- h1 "Manage stale rules" + Info, description "A stale rule references a security group that was deleted, or a group in a peer VPC whose peering connection was deleted."
- Container with "VPC" (the shared VPC select, "The VPC whose security groups you want to check."). It starts from `?vpcId=`, otherwise from the default VPC, and writes the choice to the URL.
- Table "Stale rules (n)", multi selection, search "Find stale rules", refresh, "Delete stale rules". Columns: Security group rule ID | Security group ID (link) | Security group name | Direction | Type | Protocol | Port range | Source or destination | Peering connection ID | Description. Empty: "No stale rules" / "The security groups of this VPC have no stale rules."
- "Delete stale rules": modal "Delete stale rule?" / "Delete `<n>` stale rules?", "The rules are removed from their security groups. They no longer allow any traffic.", the rules one per line, "Cancel", "Delete". One request per group and direction. Flash "Successfully deleted 1 stale rule" / "Successfully deleted `<n>` stale rules"; a group that fails gets "Failed to delete stale rules of security group `<sg id>`".

### Delete security groups (convention)

- Modal "Delete security groups", "Are you sure that you want to delete the following security groups?" and the IDs with names, typed confirmation `To confirm deletion, type "delete" in the field.` ("delete"), "Cancel", "Delete".
- A group in use answers `DependencyViolation`; its error flash keeps the emulator's message, "resource `<sg id>` has a dependent object". The `default` group cannot be deleted either (`CannotDelete`).
- Flash: "Successfully deleted security group `<sg id>`" / "Successfully deleted `<n>` security groups".

## Key pairs

### List (captured, old 13, empty)

- Header h2 "Key pairs" + Info, counter "(n)" when there are key pairs (the captured empty list has none). Multi selection ("Select all key pairs").
- Actions: refresh (aria "Refresh key pairs"), "Actions" with "Import key pair", "Manage tags" (exactly one key pair, the shared dialog) and "Delete", primary "Create key pair".
- Filter placeholder "Filter Key Pair by attribute or tag" (aria "Search for key pairs").
- Columns, verbatim: Name | Type | Created | Fingerprint | ID. Type "rsa" / "ed25519" as the API words it; Created in the list date format.
- Empty state, verbatim: "No key pairs to display" with "Create key pair".
- Delete (convention): modal "Delete `<name>`?" / "Delete `<n>` key pairs?", "This action can't be undone. Instances that use the key pair keep it; you can't use it to launch new instances.", field `To confirm deletion, type "Delete" in the field.`, "Cancel", "Delete". Flash "Successfully deleted key pair `<name>`." / "Successfully deleted `<n>` key pairs.".

### Create key pair (captured)

- h1 "Create key pair" + Info. Container "Key pair", description "A key pair, consisting of a private key and a public key, is a set of security credentials that you use to prove your identity when connecting to an instance."
- "Name", placeholder "Enter key pair name", constraint "The name can include up to 255 ASCII characters. It can't include leading or trailing spaces."
- "Key pair type" + Info, two tiles side by side "RSA" (default), "ED25519".
- "Private key file format", radios ".pem" "For use with OpenSSH" (default), ".ppk" "For use with PuTTY".
- "Tags - optional" inside the same container, "You can add up to 50 more tags."
- Buttons "Cancel", "Create key pair".
- On success the browser downloads `<name>.pem` or `<name>.ppk` from the returned private key, then the list shows (convention) "Successfully created key pair `<name>`. The private key file was downloaded.". The API passes the private key through once and never stores or logs it.
- The name, type and format fields are `CreateKeyPairFields` (`apps/web/src/services/ec2/key-pairs/CreateKeyPairFields.tsx`), with `useCreateKeyPair` and `downloadPrivateKey`, for the launch form's "Create new key pair" modal.
- Errors (convention): "Enter a key pair name.", "The name can't have leading or trailing spaces.", "The name can include only ASCII characters.", up to 255 characters; a duplicate answers `InvalidKeyPair.Duplicate` "The keypair already exists".

### Import key pair (convention)

- h1 "Import key pair". Container "Key pair": "Name" (as on Create), a "Browse" file input that reads a public key file into the text area, "Public key contents" text area (placeholder "ssh-rsa AAAA..."), constraint "Supported formats: OpenSSH public key, base64 encoded DER and SSH public key file format (RFC 4716). ED25519 keys are also supported."
- Container "Tags - optional". Buttons "Cancel", "Import key pair". Flash "Successfully imported key pair `<name>`.". A bad key answers `InvalidKey.Format` (`InvalidKeyPair.Format` up to release 1.0.553).

## Elastic IP addresses

### List (captured, old 19, empty)

- Header h1 "Elastic IP addresses" + Info, counter "(n)" when there are addresses. Multi selection.
- Actions: refresh (aria "Refresh Elastic IP addresses"), "Actions", primary "Allocate Elastic IP address".
- Actions menu, verbatim, working items: "View details", "Release Elastic IP addresses", "Associate Elastic IP address", "Disassociate Elastic IP address", "Update reverse DNS" (one address), "Enable transfers" (none of the addresses has a pending transfer), "Disable transfers" (all have one). Left out: "Accept transfers" (it needs a second account).
- Filter placeholder "Find elastic IP addresses by attribute or tag".
- Columns, verbatim: Name | Allocated IPv4 address | Type | Allocation ID | Reverse DNS record | Associated instance ID | Private IP address | Association ID | Network interface owner account ID | Network border group | Transfer status (AWS guide).
  - Name: the Name tag, editable inline (pencil).
  - Allocated IPv4 address links to the detail page. Type "Public IP" (convention). Reverse DNS record: the domain name with its trailing dot; a pending indicator with the new name, or "Removal pending", while a change is being applied (the page looks again every 2 seconds). Associated instance ID links to the instance.
- Empty state, verbatim: "No Elastic IP addresses found in this Region" with "Allocate Elastic IP address".
- Split panel: "Select an elastic IP address" (verbatim) with the captured info alert "View IP address usage and recommendations to release unused IPs with Public IP insights." left out (no Public IP insights). One selected: header the address, the detail page's Summary.

### Allocate Elastic IP address (captured)

- h1 "Allocate Elastic IP address" + Info. Container "Elastic IP address settings" + Info.
- "Public IPv4 address pool" radios, verbatim: "Amazon's pool of IPv4 addresses" (selected); disabled: "Public IPv4 address that you bring to your AWS account with BYOIP. (option disabled because no pools found)", "Customer-owned pool of IPv4 addresses created from your on-premises network for use with an Outpost. (option disabled because no customer owned pools found)", "Allocate using an IPv4 IPAM pool (option disabled because no public IPv4 IPAM pools with AWS service as EC2 were found)".
- "Network border group" + Info: autosuggest, placeholder "Choose a network border group", value "us-east-1".
- "Global static IP addresses": left out (Global Accelerator is not in Playground).
- Container "Tags - optional", "You can add up to 50 more tags.". Buttons "Cancel", "Allocate".
- Flash (convention): "Elastic IP address allocated successfully." with the address and a button "Associate this Elastic IP address".

### Detail (convention)

- h1 the address. Actions: "Release Elastic IP address", "Associate Elastic IP address", "Disassociate Elastic IP address", "Update reverse DNS", "Enable transfers", "Disable transfers", "Manage tags".
- Container "Summary": Allocated IPv4 address, Type, Allocation ID, Reverse DNS record, Association ID, Scope ("VPC"), Associated instance ID, Private IP address, Network interface ID, Network interface owner account ID, Address pool, Network border group, Transfer status, Transfer account ID, Transfer offer expiration.
- Container "Tags" with "Manage tags".
- Not found: "Elastic IP address not found" / "The Elastic IP address `<allocation id>` does not exist in this Region." with "Back to Elastic IP addresses".

### Associate Elastic IP address (convention)

- Route `/ec2/elastic-ips/:allocationId/associate` (`?instanceId=` or `?networkInterfaceId=` prefill the target).
- h1 "Associate Elastic IP address"; description "Choose the instance or network interface to associate to this Elastic IP address (`<ip>`)".
- Container "Elastic IP address: `<ip>`":
  - "Resource type" radios "Instance", "Network interface".
  - Info alert: "If you associate an Elastic IP address to an instance that already has an Elastic IP address associated, this previously associated Elastic IP address will be disassociated, but the address will still be allocated to your account."
  - "Instance" select (placeholder "Choose an instance"; instances that are not terminated) or "Network interface" select (placeholder "Choose a network interface").
  - "Private IP address" select (placeholder "Choose a private IP address"): the private addresses of the instance's primary interface or of the chosen interface. Optional; the primary address is used when left out.
  - "Reassociation" checkbox "Allow this Elastic IP address to be reassociated".
- Buttons "Cancel", "Associate". Flash "Elastic IP address associated successfully.".

### Update reverse DNS and transfers (built without a capture, labels from the AWS guides)

- "Update reverse DNS": Elastic IP address, Allocation ID; "Reverse DNS domain name" ("Clear the domain name to remove the reverse DNS record."), "Enter update to confirm."; "Cancel", "Update". Error "Enter a domain name such as mail.example.com.". Flashes "Successfully updated the reverse DNS record of `<ip>`" and "Successfully removed the reverse DNS record of `<ip>`".
- "Enable transfers": text about the seven days, the addresses, with several addresses "Transfer type" ("Single account", "Multiple accounts"), "Transfer account ID" (one field, or "Transfer account ID for `<ip>`" for each address), "Enter enable to confirm."; "Cancel", "Submit". Error "Enter an account ID of 12 digits.". Flash "Successfully enabled the transfer of Elastic IP address `<ip>`" or "... of `<n>` Elastic IP addresses".
- "Disable transfers": the addresses, "Enter disable to confirm."; "Cancel", "Submit". Flash "Successfully disabled the transfer of ...".
- The dialogs stay open with the error. After a partial failure the transfer dialogs keep the failed addresses and one line "`<ip>`: `<message>`" for each.

### Disassociate and Release (convention)

- "Disassociate Elastic IP address": modal "Are you sure that you want to disassociate this Elastic IP address?" with Elastic IP address, Instance ID and Network interface ID; "Cancel", "Disassociate". Enabled only for an associated address. The address of a NAT gateway is refused with "The NAT gateway `<id>` uses the address `<ip>`." and the way to free it. The same goes for an association elsewhere that allows reassociation.
- "Release Elastic IP addresses": modal "Are you sure that you want to release the following Elastic IP addresses?" and the list; "Cancel", "Release". An associated address answers `InvalidIPAddress.InUse` "Address `<ip>` is in use.", shown as an error flash.

## Network interfaces

### List (captured, old 15, empty)

- Header h1 "Network interfaces" + Info, counter "(n)" when there are interfaces. Multi selection.
- Actions: refresh (aria "Refresh network interfaces"), "Actions", primary "Create network interface".
- Actions menu, verbatim, working items: "Attach", "Detach", "Delete"; group "Networking": "Manage IP addresses", "Manage prefixes", "Associate address", "Disassociate address", "Modify public hostname type", "Manage ENA Express", "Manage ENA queues"; group "Security": "Change security groups", "Change source/dest. check"; group "Monitoring": "Create flow log"; group "Settings": "Change termination behavior", "Change description", "Modify idle connection tracking timeout", "Manage tags". For an interface that a service manages (Requester-managed, in use) only "Create flow log" and "Manage tags" work; the other items say "An AWS service manages this network interface, such as a NAT gateway or an endpoint. You can only change its tags and flow logs." Associate Elastic IP address does not offer such an interface.
  - Create flow log: one or more interfaces. It opens the form of the VPC pages (`vpc.md` "Create flow log").
  - Modify public hostname type: one interface with a public IPv4 or an IPv6 address. Manage ENA Express and Manage ENA queues: one attached interface (reason "The network interface is not attached."). Disassociate address: one interface with an Elastic IP address (reason "The network interface has no Elastic IP address."). Attach: one available interface. Detach: one attached interface that is not the primary (device index 0) of its instance. Change termination behavior: one attached interface. Delete: one or more.
- Filter placeholder "Search" (captured), properties from the columns.
- Columns, verbatim, visible by default: Name | Network interface ID | Subnet ID | VPC ID | Availability Zone | Security group names | Security group IDs | Interface Type | Description | Instance ID | Status | Public IPv4 address | Primary private IPv4 address. In Preferences, hidden by default: Secondary private IPv4 addresses | IPv6 addresses | IPv4 prefix | IPv6 prefix | ENA Express | ENA Express UDP | ENA queues | Owner ID | Managed. Name is editable inline (pencil), as captured. Left out (always empty in the emulator): Secondary public IPv4 addresses, Primary IPv6 address, Outpost ID, Operator.
  - Interface Type: the API value as is ("interface", "efa", "efa-only") (convention).
  - Status: "Available", "In-use" with a status indicator.
- Empty state, verbatim: "No network interfaces" / "You do not have any network interfaces in this region" with "Create network interface".
- Split panel: "Select a network interface" (verbatim); one selected: the detail page's Details.

### Create network interface (captured, admin and old 16)

- h1 "Create network interface"; description "An elastic network interface is a logical networking component in a VPC that represents a virtual network card."
- Container "Details" + Info:
  - "Description - optional", "A descriptive name for the network interface.", placeholder "Description of your network interface".
  - "Subnet", "The subnet in which to create the network interface.", subnet select.
  - "Interface type" + Info: select "ENA" (default), "EFA with ENA", "EFA-only" (convention).
  - "Private IPv4 address", "The private IPv4 address to assign to the network interface.": radios "Auto-assign" (default), "Custom"; Custom shows "IPv4 address" (convention, placeholder "172.31.0.10").
  - "IPv6 address", "The IPv6 addresses to assign to the network interface.", only when the subnet has an IPv6 CIDR block (AWS guide): radios "Do not assign" (default), "Auto-assign", "Custom". Auto-assign shows "Number of IPv6 addresses" (1-50); Custom one input per address with "Remove" and "Add new address" (convention). CreateNetworkInterface takes one of named addresses, a number of addresses, named prefixes and a number of prefixes, so a choice here turns "IPv6 prefix delegation" off and the other way round: "A new network interface takes either IPv6 addresses or IPv6 prefixes. You can add the others later."
- "Advanced settings", collapsed, with "You can optionally set the IP prefix delegation" (captured):
  - "IPv4 prefix delegation", "The IPv4 prefixes to assign to the network interface.": radios "Do not assign" (default), "Auto-assign", "Custom". Auto-assign shows "Number of IPv4 prefixes" (1-50); Custom one input per prefix with "Remove" and "Add new prefix" (AWS guide). Errors: "Enter an IPv4 prefix with a /28 mask, such as 172.31.0.16/28.", "This address is already in the list."
  - "IPv6 prefix delegation", the same for /80 prefixes, only when the subnet has an IPv6 CIDR block (AWS guide).
  - "Idle connection tracking timeout" + Info, "Specifies the idle timeout duration in seconds.": "TCP established timeout" (432000), "UDP stream timeout" (180), "UDP timeout" (30), each with its range as the constraint. They are sent when one differs from its default, right after the create call; when they are refused the new interface is deleted again.
- Once a subnet is chosen (as old capture 16 shows), table "Security groups" + Info with "(selected/total)", filter "Find security groups" (aria "Filter security groups"), columns Group ID | Group name | Description, multi selection ("Select all Security Groups"). It lists the chosen subnet's VPC; without a selection the emulator uses the VPC's default group.
- Container "Tags - optional", "You can add 50 more tags". Buttons "Cancel", "Create network interface".
- Flash (convention): "Successfully created network interface `<eni id>`", then the detail page. A taken address answers `InvalidIPAddress.InUse`; an address outside the subnet `InvalidParameterValue` naming the subnet range.

### Detail (convention)

- h1 the interface ID. Actions: the list's menu.
- Container "Details": Network interface ID, Description, Interface type, Status, Subnet ID, VPC ID, Availability Zone, Security groups, Instance ID, Attachment status, Device index, Delete on termination, ENA Express, ENA Express UDP, ENA queues ("Default" until a number is set), Source/dest. check, MAC address, Primary private IPv4 address, Private IPv4 DNS name, Secondary private IPv4 addresses, Public IPv4 address, Public IPv4 DNS name, Public hostname type, Elastic IP address allocation ID, IPv6 addresses, IPv4 prefixes, IPv6 prefixes, TCP established timeout, UDP stream timeout, UDP timeout ("Default" until one is set, otherwise "`<n>` seconds"), Owner ID, Requester-managed.
- Tabs (built without a capture): "Flow logs", the shared tab of `vpc.md` "Flow logs tab", and "Tags" with "Manage tags".
- Not found: "Network interface not found" / "The network interface `<id>` does not exist in this Region." with "Back to Network interfaces".

### Actions (convention)

- "Attach network interface": Network interface ID; "Instance" select (instances in the interface's Availability Zone that are not terminated, placeholder "Select an instance"); "Cancel", "Attach". The next free device index is used. A full instance answers `AttachmentLimitExceeded` "Interface count 3 exceeds the limit for t3.micro".
- "Detach network interface": "Are you sure that you want to detach the following network interface?" and the ID; checkbox "Force detachment" "Enable"; "Cancel", "Detach".
- "Manage IP addresses" (also in the instance's Actions menu): Network interface ID, then "IPv4 addresses" and "IPv6 addresses". Each lists the assigned addresses ("Primary" for the first IPv4 address, "Unassign" / "Undo" for all the others) and "Assign new IP address", which adds an input with the placeholder "Auto-assign" and "Remove": empty lets EC2 choose. Constraint "The instance type allows up to `<n>` IPv4 addresses on a network interface."; the button is off at that number. Errors: "Enter an IPv4 address, such as 172.31.0.10.", "The address must be in the subnet's range, `<cidr>`.", "This address is already in the list." A subnet without IPv6 shows "The subnet has no IPv6 CIDR block." Checkbox "Allow secondary private IPv4 addresses to be reassigned". "Cancel", "Save". The API applies the whole change or, when the emulator refuses a part, puts back what it had changed: an address that came from another network interface goes back there, with its Elastic IP address. New IPv4 addresses go first, then IPv6 addresses, and unassigning last; only an interface that is full (as many IPv4 addresses as its instance type allows, or 50 IPv6 addresses) gives its addresses up first. An address that could not be put back is named in the message. An address to unassign that is gone meanwhile answers 409 `ChangedSinceOpened`. A refused save keeps the dialog open and shows its error inside, below the fields. Flash "Successfully updated the IP addresses of `<id>`".
- "Manage prefixes": Network interface ID; "Assigned IPv4 prefixes" as text and "Assigned IPv6 prefixes" with "Unassign" / "Undo" for each; an info alert that the IPv4 prefixes cannot be changed here; "IPv6 prefix delegation" as in the create form, or "The subnet has no IPv6 CIDR block."; "Cancel", "Save". New prefixes are assigned before the old ones are unassigned, and taken back when that is refused; a prefix to unassign that is gone meanwhile answers 409 `ChangedSinceOpened`. Flash "Successfully updated the IPv6 prefixes of `<id>`".
- "Modify idle connection tracking timeout": Network interface ID and the three fields of the create form; "Save" is off until a value changes. Only the changed timeouts are sent; the API adds the current ones, because the emulator resets a timeout that is left out. Flash "Successfully modified the idle connection tracking timeout of `<id>`".
- "Modify public hostname type" (options and button from the AWS guide): Network interface ID; radios "Dual-stack - IP based name", "IPv4 - IP based name", "IPv6 - IP based name", each with its description and off unless the interface has the addresses; "Cancel", "Modify". Flash "Successfully modified the public hostname type of `<id>`".
- "Manage ENA Express" (AWS guide; also in the instance's Actions menu, with a select "Network interface" when the instance has several): checkboxes "ENA Express" and "ENA Express UDP", each "Enable"; UDP is off until ENA Express is on. A type without support shows "The instance type `<type>` does not support ENA Express." and "Save" is off. Flash "Successfully changed the ENA Express settings of `<id>`".
- "Manage ENA queues" (also in the instance's Actions menu, stopped instances only): select "Default (`<n>`)" and the powers of 2 up to the type's maximum, constraint "A power of 2, up to `<n>` for the instance type."; "Stop the instance to change the number of ENA queues." while it runs; "The number of ENA queues cannot be changed for the instance type `<type>`." without support. Flash "Successfully changed the number of ENA queues of `<id>`".
- The "Change ..." and "Modify ..." dialogs stay open with the message when the emulator refuses the change.
- "Associate Elastic IP address": Network interface ID; an info alert when it already has one ("The network interface already has the Elastic IP address `<ip>`. It will be disassociated, but it stays allocated to your account."); "Elastic IP address" select of the addresses without an association; link "Allocate Elastic IP address"; "Private IPv4 address" select, the primary one chosen; "Cancel", "Associate". A refusal stays in the dialog. Flash "Successfully associated the Elastic IP address with network interface `<id>`".
- "Disassociate address": the dialog of the Elastic IP pages.
- "Change security groups": "Network interface ID", security group multiselect "Associated security groups" (the interface's VPC); "Cancel", "Save". At least one group (error "Select at least one security group."). A group that another client added after the dialog opened stays.
- "Change source/dest. check": "Source/destination checking" checkbox "Enable"; "Cancel", "Save". On the primary interface it changes the instance too (see `ec2-instances.md`).
- "Change termination behavior": "Delete on termination" checkbox "Enable"; "Cancel", "Save".
- "Change description": "Description" input; "Cancel", "Save".
- "Delete network interface": "Are you sure that you want to delete the following network interfaces?" and the IDs; "Cancel", "Delete". An attached interface answers `InvalidParameterValue` "Network interface `<id>` is currently in use.", shown as an error flash.
- Manage tags: the shared EC2 "Manage tags" modal.
- Flashes: "Successfully attached network interface `<id>`", "...detached...", "Successfully changed security groups of `<id>`", "Successfully changed source/dest. check of `<id>`", "Successfully changed termination behavior of `<id>`", "Successfully changed description of `<id>`", "Successfully deleted network interface `<id>`".

## Placement groups

### List (convention, no capture)

- Header h1 "Placement groups" + Info, counter "(n)". Single selection.
- Actions: refresh (aria "Refresh placement groups"), "Actions" with "Delete placement group", primary "Create placement group".
- Filter placeholder "Filter placement groups". Columns: Group name | Group ID | Strategy | Partitions | Spread level | Parent group ID | State | Group ARN | Tags (key = value, comma separated).
- Empty state: "No placement groups" / "You don't have any placement groups in this Region." with "Create placement group".
- Delete: modal "Delete placement group", "Are you sure that you want to delete the placement group `<name>`?", "Cancel", "Delete". When instances use the group, "Delete" is disabled and a warning (convention) names them: "Instances use this placement group: <ids>. EC2 only deletes it after you move these instances to another placement or terminate them." The dialog reads the instances again every second while one uses the group, so "Delete" turns on once the last one is gone. Flash "Successfully deleted placement group `<name>`".

### Create placement group (captured)

- h1 "Create placement group" + Info. Container "Placement group settings".
- "Name": input, no constraint text; error (convention) "Enter a name.".
- "Placement strategy", "Determines how the instances are placed on the underlying hardware.", radios with the captured descriptions, none preselected:
  - "Cluster": "Packs instances close together inside an Availability Zone for low-latency, high-throughput node-to-node communication."
  - "Spread": "Strictly places a small group of instances across distinct underlying hardware to reduce correlated failures."
  - "Partition": "Spreads instances across logical partitions so that groups in one partition do not share hardware with groups in different partitions."
  - "Precision Time": "Places instances on supported hardware with direct access to high-precision time sources in AWS infrastructure."
  - Left out: "Specify a custom strategy" (the emulator refuses other strategies).
  - Error (convention): "Choose a placement strategy."
- Cluster: "Parent placement group - optional" select (built without a capture) with "None" and the precision time groups. Spread: "Spread level" select with "Rack" (convention; "Host" is for Outposts only). Partition: "Number of partitions" select 1-7 (convention), default 2.
- "Tags - optional" inside the same container, "You can add up to 50 more tags.". Buttons "Cancel", "Create group". Flash "Successfully created placement group `<name>`", then the list.

## API (`/api/ec2/<area>`)

- `security-groups`: `GET /` `{ securityGroups }`, `GET /prefix-lists` `{ prefixLists }`, `GET /rules` `{ securityGroupRules }` (of every group, with `groupId` and `direction`), `GET /:groupId` `{ securityGroup }` (with `inboundRules` and `outboundRules`), `POST /` (201 `{ securityGroup: { groupId } }`), `PUT /:groupId/inbound-rules` and `/outbound-rules` (`{ rules, loaded }`, 204; 409 when a rule to change is no longer the loaded one), `GET /:groupId/related-resources` `{ relatedResources }`, `GET /:groupId/vpc-associations` `{ vpcAssociations }`, `POST /:groupId/vpc-associations` (`{ vpcId }`, 201 `{ vpcAssociation }`), `DELETE /:groupId/vpc-associations/:vpcId` (204), `GET /stale-rules?vpcId=` `{ staleRules }`, `POST /:groupId/revoke-rules` (`{ direction, ruleIds }`, 204), `POST /:groupId/rule-changes` (`{ direction, rules, loaded }`, answers `{ ruleChanges: { added, modified, deleted } }` and changes nothing), `DELETE /:groupId` (204).
- `key-pairs`: `GET /` `{ keyPairs }`, `POST /` (201 `{ keyPair }` with `keyMaterial`), `POST /import` (201 `{ keyPair }`), `DELETE /:keyPairId` (204).
- `elastic-ips`: `GET /` `{ addresses }`, `GET /:allocationId` `{ address }`, `POST /` (201 `{ address }`), `POST /:allocationId/associate` (`{ associationId }`), `POST /:allocationId/disassociate` (204), `PUT /:allocationId/reverse-dns` (`{ domainName }`, null removes the record; 204), `PUT /:allocationId/transfer` (`{ accountId }`, 204; 409 while an offer is open), `DELETE /:allocationId/transfer` (204), `DELETE /:allocationId` (204).
- `network-interfaces`: `GET /` `{ networkInterfaces }`, `GET /instance-options` `{ instances }` (the instance lookup of the attach and associate forms), `GET /:id` `{ networkInterface }`, `POST /` (201), `POST /:id/attach` (`{ attachmentId }`), `POST /:id/detach` (`{ attachmentId, force }`, 204), `PATCH /:id` (one of description, sourceDestCheck, groupIds with loadedGroupIds, deleteOnTermination, idleTimeouts, enaExpress, enaQueueCount, publicHostnameType; 204), `POST /:id/ipv6-prefixes` (`{ count }` or `{ prefixes }`, 204), `PUT /:id/ip-addresses` (`{ unassignIpv4, assignIpv4, assignIpv4Count, assignIpv6, assignIpv6Count, allowReassignment }`; 204, all or nothing), `DELETE /:id` (204).
- `placement-groups`: `GET /` `{ placementGroups }`, `POST /` (201), `DELETE /:groupName` (204).

## Emulator behaviour

Probed on 2026-11-15 (several probe scripts and a follow-up).

- **Security groups:** CreateSecurityGroup adds the default egress rule `-1 0.0.0.0/0`. Names starting with `sg-` are refused. Names, descriptions and rule descriptions take only a-z, A-Z, 0-9, spaces and `._-:/()#,@[]+=&;{}!$*`. The protocol numbers 1, 6 and 17 need ports like their names. Duplicate rules give `InvalidPermission.Duplicate`; bad CIDRs `InvalidParameterValue` "CIDR block ... is malformed"; from > to `InvalidPermission.Malformed`. Each direction takes 60 rules for IPv4 and 60 for IPv6, and a rule with a group as its source counts for both; the next one gives `RulesPerSecurityGroupLimitExceeded`.
- **ModifySecurityGroupRules** keeps the rule ID for port, protocol, description and referenced-group changes, but refuses to change the source kind ("a modification cannot change the rule type"): IPv4 to IPv6, CIDR to prefix list, CIDR to group and back. Playground revokes and re-authorizes those rules, so they get a new ID.
- **Rule tags:** CreateTags and DeleteTags take a `sgr-` ID. A modified rule keeps its tags; a rule that is revoked and authorized again (its source kind changed) loses them with its ID.
- **VPC associations** take effect: after AssociateSecurityGroupVpc (state "associating" for about a second, then "associated") network interfaces and instances of the other VPC accept the group, and GetSecurityGroupsForVpc lists it. Before that they answer `InvalidGroup.NotFound`. The default VPC answers `OperationNotPermitted`, the group's own VPC `InvalidParameterValue`, a second association `Resource.AlreadyAssociated`. Disassociating while an interface uses the group answers `SecurityGroupVpcAssociationInUse`. A disassociated VPC leaves the list, and deleting the group deletes its associations. A rule that references an associated group of another VPC answers `InvalidGroup.NotFound`.
- **Stale rules:** DescribeStaleSecurityGroups lists every group with a rule over a peering connection, also while that connection is active and both groups exist. Playground reads the rules of those groups and leaves out the ones that still work: the referenced group exists and its VPC has an accepted peering connection ("provisioning" for about a second, then "active"). A rule can only become stale over VPC peering, because a group that is referenced in its own VPC cannot be deleted.
- **DeleteSecurityGroup** answers `DependencyViolation` while another group's rule references the group or an instance uses it; it works once the instance is terminated.
- **Key pairs:** RSA keys come as PKCS#1 PEM (`-----BEGIN RSA PRIVATE KEY-----`), ED25519 as OpenSSH; `.ppk` is PuTTY format 2. Fingerprints are SHA-1 colon hex for created RSA keys, MD5 colon hex for imported RSA keys and a SHA-256 digest for ED25519 (base64, with a `SHA256:` prefix up to release 1.0.553, without one since 1.0.1111). CreateTags and DeleteTags take the `key-` ID. DeleteKeyPair of a missing name reports success.
- **Address of a NAT gateway:** the emulator lets DisassociateAddress and a reassociation take it away, and the gateway still lists it. EC2 refuses both, so Playground does. DescribeAddresses names only the network interface of the gateway.
- **Network interface of a NAT gateway:** listed since release 1.0.1407 (type `nat_gateway`, requester-managed, `in-use`, without an attachment). The emulator takes new addresses, groups and a description for it, which EC2 refuses, so Playground disables these actions.
- **Elastic IPs:** associated addresses stay in DescribeAddresses (the old "vanish" issue did not reproduce). Associating a second address to an instance replaces the first. An address stays associated with a terminated instance until it is disassociated (AWS does that at termination). With `AllowReassociation` false, which Playground sends without the tick, an associated address answers `Resource.AlreadyAssociated` for another target (left out, the address moves); the same target again answers its association. Disassociating leaves the instance without a public IP (AWS would assign a new one). An address stays associated to a terminated instance until it is disassociated. When its private address is unassigned or moves to another network interface, the emulator takes the Elastic IP address off the interface but keeps the association in DescribeAddresses (AWS moves it along); a new association for the same address works only after disassociating. The 5-address limit is not enforced. Release of an associated address answers `InvalidIPAddress.InUse`.
- **Reverse DNS and transfers:** ModifyAddressAttribute answers with `PtrRecordUpdate` status `PENDING`, which is gone after about a second; the record keeps a trailing dot. No forward record is needed, and ReleaseAddress works while the record exists (AWS refuses both). DescribeAddressesAttribute lists only addresses with a record or a pending change. An address transfer lasts seven days; enabling it again changes the account; the own account is refused; an accepted transfer leaves the address where it is.
- **Network interfaces:** without groups the interface gets the VPC's default group. In a subnet that auto-assigns IPv6 addresses a new interface always gets one, also with an `Ipv6AddressCount` of 0, which turns that off on AWS. EFA types are accepted on any subnet without checks. A third interface on a t3.micro answers `AttachmentLimitExceeded`. Detaching the primary interface answers `OperationNotPermitted`, so Playground disables it. Delete while attached answers `InvalidParameterValue` "currently in use". The primary interface is deleted with its instance. UnassignIpv6Addresses works since release 1.0.1407 for addresses and prefixes (501 before). One that is not on the interface answers `InvalidParameterValue`, and nothing of that call is changed. An interface takes 50 IPv6 addresses, whatever its instance type; prefixes do not count. AssignPrivateIpAddresses answers an address that the interface has already as if it was new; AssignIpv6Addresses refuses it. Prefixes of both families work in CreateNetworkInterface; AssignPrivateIpAddresses and UnassignPrivateIpAddresses answer 501 for prefixes, AssignIpv6Addresses adds them. The connection tracking timeouts answer 501 in CreateNetworkInterface but work in ModifyNetworkInterfaceAttribute, which resets the ones it is not given to their default, so Playground sends every timeout that is set. ENA Express and the number of ENA queues belong to the attachment: they are stored for every instance type, for a running instance too and for any number, so Playground checks the type, the state and the power of 2; they are lost when the interface is detached. ModifyPublicIpDnsNameOptions stores the type also without a matching address, and the DNS names do not change. An interface holds one Elastic IP address: a second one replaces the first, also when it is mapped to another private address.
- **Placement groups:** created `available` at once. A `precision-time` group takes instances of every type, and only a `cluster` group accepts a parent; the parent answers `InvalidPlacementGroup.InUse` on deletion while it has such a child. The emulator does not require the parent to be a precision time group; Playground offers only those. Other strategy names are refused. Duplicate names answer `InvalidPlacementGroup.Duplicate`; more than 7 partitions is refused. DeletePlacementGroup answers `InvalidPlacementGroup.InUse` while an instance is in the group, also a stopped one (up to release 1.0.1341 it was accepted); otherwise the group disappears at once. CreateTags on a `pg-` ID works.
