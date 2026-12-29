# Amazon VPC transit gateways

Transit gateways, their VPC attachments and their route tables. The side nav section is "Transit gateways" with "Transit gateways", "Transit gateway attachments" and "Transit gateway route tables". All of it is built without a capture, from console conventions and the AWS documentation. Lists, forms, details pages and delete dialogs work as described in `vpc-gateways.md` "What the pages share".

Left out: Connect and peering attachments, multicast, policy tables, metering and sharing with other accounts. An attachment of such a type that was made with another tool is listed, but Playground does not change it.

## Transit gateways

- **List:** H1 "Transit gateways", columns Name, Transit gateway ID, Owner ID, State. Actions: "Modify transit gateway", "Create transit gateway attachment", "Create flow log", "Manage tags", "Delete transit gateway". A deleted gateway stays in the list with the state "Deleted" and takes no action. Only an available one can be modified or get an attachment or a flow log.
- **Create:** "Name - optional", "Description - optional", then "Configure the transit gateway" and "Transit gateway CIDR blocks - optional".
  - "Amazon side Autonomous System Number (ASN) - optional": 64512 when empty, otherwise from 64512 to 65534 or from 4200000000 to 4294967294.
  - Checkboxes, all selected at first except the second: "DNS support", "Security Group Referencing support", "VPN ECMP support", "Default route table association", "Default route table propagation".
  - CIDR blocks: up to five, one per row, with "Add CIDR" and "Remove". An IPv4 block is /24 or larger, an IPv6 block /64 or larger, and no block is in `169.254.0.0/16`.
- **Modify transit gateway** (`/modify`): the same fields without the name, with the saved values. The ASN is required. The EC2 API reference allows no other ASN while the gateway has a VPN, Client VPN, Direct Connect gateway or Connect attachment, so the form sends the ASN only when it changed.
  - "Default association route table" and "Default propagation route table" choose the table while their checkbox is selected.
  - "Encryption support" encrypts the traffic between the VPCs of the gateway.
- **Details:** Transit gateway ID, State, Owner ID, Description, Amazon side ASN, DNS support, Security Group Referencing support, VPN ECMP support, Default route table association, Association route table ID, Default route table propagation, Propagation route table ID, Transit gateway CIDR blocks, Encryption support, Creation time. Tabs "Attachments", "Site-to-Site VPN connections", "Flow logs" and "Tags".
- **Flow logs:** the tab and the form of `vpc.md` "Flow logs", with the fields of a transit gateway. "AWS default format" is the format of the Transit Gateway guide without `tgw-pair-attachment-id`, which the emulator refuses. Playground sends it itself, because the emulator's own default is the format of a VPC.
- **Delete:** the dialog says that the route tables of the gateway go with it and that its attachments and VPN connections must be deleted first. EC2 refuses it while an attachment is left.

## Transit gateway attachments

- **List:** H1 "Transit gateway attachments", columns Name, Transit gateway attachment ID, Transit gateway ID, Resource type, Resource ID, State, Association route table ID, Association state. "Filter by VPC" keeps the attachments of the VPC. Actions: "Modify transit gateway attachment", "Manage tags", "Delete transit gateway attachment".
- **Create:** "Name - optional", "Transit gateway ID" (the available gateways), "Attachment type" with the text "VPC", "VPC ID", then "VPC attachment options" and "Subnets".
  - Checkboxes: "DNS support" (selected at first), "Security Group Referencing support", "IPv6 support", "Appliance Mode support".
  - IPv6 support needs a VPC with an IPv6 block. Otherwise the options show "The VPC has no IPv6 CIDR block. Add one to the VPC, or clear IPv6 support." An attachment that has the support already keeps it.
  - "Subnets" has one row per Availability Zone of the VPC, with one subnet each. At least one is needed: "Select at least one subnet."
  - A VPC can have one attachment per transit gateway. A second one is refused with the ID of the first.
  - `?transitGatewayId=` and `?vpcId=` preselect both. Actions > Attach > "Transit gateway" of a VPC and the action of a transit gateway use them.
- **Modify** (`/modify`): the options and the subnets, with the saved values. Only for a VPC attachment that is available.
- **Details:** Transit gateway attachment ID, State, Transit gateway ID, Resource type, Resource ID, Association route table ID, Association state, DNS support, Security Group Referencing support, IPv6 support, Appliance Mode support, Subnet IDs, Creation time. Tab "Tags".
- **Delete:** the dialog says that the VPC loses its way to the other networks of the gateway.

## Transit gateway route tables

- **List:** H1 "Transit gateway route tables", columns Name, Transit gateway route table ID, Transit gateway ID, State, Default association route table, Default propagation route table. Actions: "Manage tags", "Delete transit gateway route table" (not for a default table).
- **Create:** "Name - optional" and "Transit gateway ID". `?transitGatewayId=` preselects it.
- **Details:** Transit gateway route table ID, State, Transit gateway ID, Default association route table, Default propagation route table, Creation time. Tabs:
  - "Associations": Attachment ID, Resource type, Resource ID, State. "Create association" lists the attachments of the gateway without an association; "Delete association".
  - "Propagations": the same columns. "Create propagation" lists the attachments that do not propagate to this table; "Delete propagation".
  - "Prefix list references": Prefix list ID, Type ("Active" or "Blackhole"), Attachment ID, Resource type, Resource ID, State. "Create prefix list reference", "Modify reference", "Delete reference".
  - "Routes": CIDR, Attachment ID, Resource type, Resource ID, Route type ("Static" or "Propagated"), Route state. "Create static route", and for static routes "Replace static route" and "Delete static route".
  - "Tags".
- The dialogs for routes and references have "Type" with "Active" and "Blackhole". An active one needs "Choose attachment"; a blackhole drops the traffic. The CIDR block is IPv4 or IPv6: "Enter a CIDR block such as 10.0.0.0/16 or 2001:db8::/32."

## Links from other pages

- Create VPN connection has "Target gateway type" with "Virtual private gateway" and "Transit gateway". See `vpc-vpn.md`.
- The routes of a VPC route table and the resource map link their transit gateway.

## Emulator behaviour

- A transit gateway carries traffic between instances of its VPCs. The VPC route tables need a route to the gateway, and the attachment of the sender needs an association with a route table that has an active route to the destination. A blackhole route drops the traffic.
- A flow log for a gateway or an attachment takes no traffic type and only 60 seconds as the interval. Since release 1.0.1407 the one of a gateway gets records (NODATA without traffic). Of the fields of a transit gateway only `resource-type` and `tgw-id` have a value; the attachment, VPC, subnet, interface and zone of both sides and the lost packets are "-".
- The flow log of an attachment is active and gets no records, also with traffic, so Playground offers none.
- `DeleteSubnet` and `DeleteVpc` succeed while an attachment uses the resource, and leave the attachment available. Delete VPC of Playground removes the attachments first, and Delete subnet refuses with the ID of the attachment.
- `DeleteTransitGateway` is refused while a VPN connection uses the gateway, because the connection has an attachment since release 1.0.1407 (it succeeded before). Playground refuses it with the ID of the connection.
- The attachment of a VPN connection can take static routes. It can't be tagged, and only the deletion of the connection deletes it, so its actions are disabled with the reason.
- `ModifyTransitGateway` takes another ASN while the gateway has a VPC attachment, as EC2 documents it, and also while a VPN connection uses the gateway, which EC2 documents as refused.
- Static routes to a deleted attachment stay active. AWS shows them as a blackhole. The dialog "Delete transit gateway attachment" says that they stay in the route tables.
- The CIDR blocks of a referenced prefix list do not show up in the routes of the table.
- "IPv6 support" is accepted for a VPC without an IPv6 block. Playground refuses it.
- An attachment cannot be modified again until it is back to available, and it takes one or two seconds to disassociate.
- Deleted gateways and attachments stay listed. Deleted route tables do not.
