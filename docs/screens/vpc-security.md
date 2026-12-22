# Amazon VPC network ACLs

Built without a capture, from console conventions and the AWS documentation. The list, create, details and delete patterns are the ones in `vpc-gateways.md` "What the pages share".

## Network ACLs

### List

- H1 "Network ACLs", columns: Name, Network ACL ID, Associated with ("3 Subnets"), Default, VPC ID, Inbound rules count, Outbound rules count, Owner. The counts include the final deny rule.
- Actions: "Edit inbound rules", "Edit outbound rules", "Edit subnet associations", "Manage tags", "Delete network ACL". A default ACL cannot be deleted, and neither can one with subnets; the menu gives the reason.

### Create network ACL

- "Name - optional", "VPC", "Tags". `?vpcId=` preselects the VPC. Message: "Select a VPC."
- A new ACL has no rules besides the final deny, so it denies all traffic until rules are added.

### Details

- Details: Network ACL ID, Associated with, Default, VPC ID, Owner.
- Tabs: "Inbound rules", "Outbound rules", "Subnet associations", "Tags".
- Rule columns: Rule number, Type, Protocol, Port range, Source (inbound) or Destination (outbound), Allow/Deny. The final deny rule shows "*" as its number.
- Type names a rule with a well-known port ("HTTP (80)"); any other shows "Custom TCP", "Custom UDP", "Custom ICMP - IPv4", "Custom ICMP - IPv6", "Custom Protocol" or "All traffic".
- Subnet associations: Name, Subnet ID, Availability Zone, IPv4 CIDR, IPv6 CIDR.

### Edit inbound rules, Edit outbound rules

- One row per rule: Rule number, Type, Protocol, Port range, Source or Destination, Allow/Deny, "Remove". "Add new rule" adds a row with the next number in steps of 100. "Sort by rule number" orders the rows. The final deny rule cannot be changed and is shown below the rows as text.
- A type with a fixed protocol or port closes those fields. ICMP types take an ICMP type and code, where "-1" is all of them. "Custom Protocol" takes a protocol number.
- Messages: "Enter a whole number from 1 to 32766.", "Another rule uses this number.", "Enter a port from 0 to 65535 or a range such as 1024-65535.", "Enter a protocol number from 0 to 255.", "Enter an ICMP type and code from -1 to 255, such as 8/0.", "Enter an IPv4 or IPv6 CIDR block such as 10.0.0.0/16."
- Saving sends only the difference: changed rules are replaced, removed ones deleted, new ones created.

### Edit subnet associations

- The VPC's subnets with a checkbox, and their current network ACL. A subnet always has one ACL, so a subnet that leaves gets the VPC's default ACL. On a default ACL its own subnets cannot be cleared.

### From a subnet

- Subnet actions: "Replace network ACL" opens the page "Edit network ACL association" with the subnet ID, the select "Network ACL ID" (the ACLs of the subnet's VPC) and the rules of the chosen ACL.
- Subnet details get the tabs "Route table" (the table's link and routes, "Edit route table association") and "Network ACL" (the ACL's link and rules, "Edit network ACL association").

### Emulator behaviour

- **The rules filter nothing.** A request between two instances still passes with an ACL that denies everything; removing the security group rule stops it. The pages say so in an info alert.
- Protocols are numbers only. TCP and UDP rules need ports, ICMP rules a type and code.
- Creating a rule with a used number answers `NetworkAclEntryAlreadyExists`, so a changed rule is replaced.
- The default ACL of a VPC with an IPv6 block has no IPv6 rules.
