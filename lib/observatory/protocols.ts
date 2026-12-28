import type { ProtocolRecord } from './types';

/**
 * Curated technical catalog of 22 networking, transport, security, hardware,
 * storage, and messaging protocols grounded in published standards.
 * Cross-layer protocols explicitly document why a single OSI box does not apply.
 */
export const PROTOCOL_RECORDS: ProtocolRecord[] = [
  {
    id: 'ethernet',
    name: 'Ethernet (IEEE 802.3)',
    shortName: 'Ethernet',
    category: 'link_local',
    layerContext: 'Data Link & Physical (IEEE 802.3)',
    purpose:
      'Provides deterministic wired local-area framing, MAC addressing, and physical-layer signaling between NICs, switches, and routers.',
    communicationModel: 'Connectionless best-effort frame delivery over a local broadcast domain or switched point-to-point link.',
    keyMechanisms: [
      '48-bit MAC source/destination addressing',
      'EtherType field identifying encapsulated payload (e.g., IPv4 0x0800, IPv6 0x86DD)',
      'CRC-32 Frame Check Sequence (FCS) for error detection',
      'Full-duplex switched links eliminating collisions in modern deployments',
    ],
    relatedProtocolIds: ['ipv4', 'ipv6', 'wifi'],
    typicalUseCases: ['Data center racks', 'Office LANs', 'Router uplinks', 'Industrial Ethernet'],
    limitations: [
      'Scoped to a single Layer 2 broadcast domain without IP routing',
      'No built-in encryption (requires MACsec or higher-layer TLS/IPsec)',
      'Standard 1500-byte MTU fragments larger payloads unless jumbo frames are negotiated',
    ],
    standards: [
      { label: 'IEEE Std 802.3-2022 (Ethernet)', url: 'https://standards.ieee.org/ieee/802.3/10422/', publisher: 'IEEE' },
    ],
    atlasNodeId: 'ethernet',
  },
  {
    id: 'wifi',
    name: 'Wi-Fi (IEEE 802.11)',
    shortName: 'Wi-Fi',
    category: 'link_local',
    layerContext: 'Wireless Data Link & Physical (IEEE 802.11)',
    purpose:
      'Delivers wireless local-area networking between client stations and access points using radio spectrum coordination.',
    communicationModel: 'Shared-medium contention (CSMA/CA) with scheduled OFDMA extensions in Wi-Fi 6/7.',
    keyMechanisms: [
      'Beacon, probe, association, and authentication management frames',
      'OFDM / OFDMA modulation and MIMO spatial streams',
      'WPA3-SAE encryption and link-layer acknowledgments/retransmissions',
      'Dynamic rate adaptation across signal-to-noise conditions',
    ],
    relatedProtocolIds: ['ethernet', 'ipv4', 'ipv6', 'bluetooth'],
    typicalUseCases: ['Laptops and mobile devices', 'Home and enterprise wireless LANs', 'IoT gateways'],
    limitations: [
      'Shared radio medium introduces variable latency and interference sensitivity',
      'Higher jitter than wired Ethernet for real-time control loops',
      'Range constrained by transmit power regulations and physical attenuation',
    ],
    standards: [
      { label: 'IEEE Std 802.11-2020 (Wireless LAN)', url: 'https://standards.ieee.org/ieee/802.11/7028/', publisher: 'IEEE' },
    ],
  },
  {
    id: 'ipv4',
    name: 'Internet Protocol version 4 (IPv4)',
    shortName: 'IPv4',
    category: 'internet_transport',
    layerContext: 'Internet / Network layer (RFC 791)',
    purpose:
      'Routes variable-length datagrams across heterogeneous interconnected networks using 32-bit logical addresses.',
    communicationModel: 'Connectionless, unreliable, best-effort packet forwarding across autonomous routers.',
    keyMechanisms: [
      '32-bit addressing with CIDR subnet prefix routing',
      'TTL hop limit preventing infinite forwarding loops',
      'Header checksum (IPv4 only; dropped in IPv6)',
      'Protocol field demultiplexing to TCP (6), UDP (17), ICMP (1), etc.',
    ],
    relatedProtocolIds: ['ipv6', 'ethernet', 'tcp', 'udp'],
    typicalUseCases: ['Public internet routing', 'Private enterprise subnets (RFC 1918)', 'NAT-backed edge networks'],
    limitations: [
      '32-bit address space (~4.3B addresses) exhausted globally, necessitating NAT',
      'No native confidentiality or authentication (relies on IPsec or TLS)',
      'Fragmentation complexity and middlebox traversal overhead',
    ],
    standards: [
      { label: 'RFC 791 — Internet Protocol', url: 'https://datatracker.ietf.org/doc/html/rfc791', publisher: 'IETF' },
    ],
    atlasNodeId: 'ip-protocol',
  },
  {
    id: 'ipv6',
    name: 'Internet Protocol version 6 (IPv6)',
    shortName: 'IPv6',
    category: 'internet_transport',
    layerContext: 'Internet / Network layer (RFC 8200)',
    purpose:
      'Successor to IPv4 providing a 128-bit address space, simplified fixed-length headers, and improved stateless autoconfiguration.',
    communicationModel: 'Connectionless best-effort packet forwarding with end-to-end reachability without routine NAT.',
    keyMechanisms: [
      '128-bit addresses enabling hierarchical allocation and SLAAC',
      'Fixed 40-byte base header with optional extension headers',
      'Flow Label field assisting stateless load balancing and ECMP',
      'Neighbor Discovery Protocol (NDP) replacing ARP',
    ],
    relatedProtocolIds: ['ipv4', 'ethernet', 'tcp', 'udp', 'quic'],
    typicalUseCases: ['Modern mobile and ISP networks', 'Cloud-native dual-stack fabrics', 'Large IoT fleets'],
    limitations: [
      'Incomplete deployment across legacy networks requires dual-stack or transition mechanisms',
      'Firewall/extension-header filtering inconsistencies across middleboxes',
    ],
    standards: [
      { label: 'RFC 8200 — Internet Protocol, Version 6', url: 'https://datatracker.ietf.org/doc/html/rfc8200', publisher: 'IETF' },
    ],
    atlasNodeId: 'ip-protocol',
  },
  {
    id: 'tcp',
    name: 'Transmission Control Protocol (TCP)',
    shortName: 'TCP',
    category: 'internet_transport',
    layerContext: 'Transport layer (RFC 9293)',
    purpose:
      'Provides reliable, ordered, error-checked byte-stream delivery between applications over an unreliable IP network.',
    communicationModel: 'Connection-oriented, full-duplex byte stream established via a three-way handshake.',
    keyMechanisms: [
      'SYN / SYN-ACK / ACK handshake and FIN / RST teardown',
      'Sequence and acknowledgment numbers with retransmission on loss',
      'Receiver-advertised sliding window for flow control',
      'Congestion control algorithms (e.g., Reno, CUBIC, BBR)',
    ],
    relatedProtocolIds: ['ipv4', 'ipv6', 'udp', 'quic', 'tls', 'http-1-1', 'http-2'],
    typicalUseCases: ['HTTPS (HTTP/1.1, HTTP/2)', 'Database wire protocols', 'SSH', 'MQTT and AMQP brokers'],
    limitations: [
      'Head-of-line blocking: one lost segment stalls delivery of subsequent bytes across multiplexed streams',
      'Unencrypted transport headers expose port/window/sequence metadata to observers',
      'Connection establishment adds 1 RTT before TLS handshake begins',
    ],
    standards: [
      { label: 'RFC 9293 — Transmission Control Protocol', url: 'https://datatracker.ietf.org/doc/html/rfc9293', publisher: 'IETF' },
    ],
    atlasNodeId: 'tcp',
  },
  {
    id: 'udp',
    name: 'User Datagram Protocol (UDP)',
    shortName: 'UDP',
    category: 'internet_transport',
    layerContext: 'Transport layer (RFC 768)',
    purpose:
      'Offers minimal-overhead, connectionless datagram delivery with port multiplexing and optional checksum protection.',
    communicationModel: 'Stateless, message-oriented best-effort delivery without ordering or retransmission guarantees.',
    keyMechanisms: [
      'Compact 8-byte header (source port, destination port, length, checksum)',
      'Zero handshake latency prior to sending data',
      'Foundation for custom transport protocols such as QUIC and RTP',
    ],
    relatedProtocolIds: ['ipv4', 'ipv6', 'tcp', 'quic', 'dns'],
    typicalUseCases: ['Classic DNS queries', 'QUIC / HTTP/3 carrier', 'Real-time voice/video', 'Telemetry streams'],
    limitations: [
      'No built-in reliability, ordering, flow control, or congestion control',
      'Some enterprise networks rate-limit or block non-DNS UDP traffic',
    ],
    standards: [
      { label: 'RFC 768 — User Datagram Protocol', url: 'https://datatracker.ietf.org/doc/html/rfc768', publisher: 'IETF' },
    ],
  },
  {
    id: 'quic',
    name: 'QUIC',
    shortName: 'QUIC',
    category: 'internet_transport',
    layerContext: 'Encrypted multiplexed transport over UDP (RFC 9000)',
    osiNote: 'Spans traditional Transport and Security layers: integrates TLS 1.3 directly rather than layering strictly on top of TCP.',
    purpose:
      'Modern low-latency transport providing independently multiplexed encrypted streams, connection migration, and integrated TLS 1.3.',
    communicationModel: 'Connection-oriented multiplexed streams carried over UDP datagrams with authenticated headers.',
    keyMechanisms: [
      'Combined transport + TLS 1.3 handshake (1-RTT typical, 0-RTT resumption with replay caveats)',
      'Independent per-stream loss recovery eliminating transport-level head-of-line blocking',
      'Connection IDs supporting seamless IP/port migration (e.g., Wi-Fi to cellular)',
      'Authenticated and mostly encrypted packet headers',
    ],
    relatedProtocolIds: ['udp', 'tls', 'http-3', 'tcp'],
    typicalUseCases: ['HTTP/3 web delivery', 'Mobile-resilient APIs', 'Low-latency interactive media'],
    limitations: [
      'Higher user-space CPU cost in some stacks compared to kernel-offloaded TCP',
      'UDP port 443 may be blocked by restrictive firewalls requiring TCP fallback',
    ],
    standards: [
      { label: 'RFC 9000 — QUIC Transport Protocol', url: 'https://datatracker.ietf.org/doc/html/rfc9000', publisher: 'IETF' },
      { label: 'RFC 9001 — Using TLS to Secure QUIC', url: 'https://datatracker.ietf.org/doc/html/rfc9001', publisher: 'IETF' },
    ],
  },
  {
    id: 'dns',
    name: 'Domain Name System (DNS)',
    shortName: 'DNS',
    category: 'security_naming',
    layerContext: 'Naming / Application service over UDP or TCP (also DoH/DoT)',
    purpose:
      'Translates human-readable domain names into IP addresses and service records via a globally distributed hierarchical database.',
    communicationModel: 'Request/response lookup routed through stub resolvers, recursive resolvers, and authoritative nameservers.',
    keyMechanisms: [
      'Hierarchical delegation: Root → TLD → Authoritative zone',
      'Resource records: A, AAAA, CNAME, HTTPS/SVCB, MX, TXT',
      'TTL-governed caching reducing lookup latency and upstream load',
      'DNSSEC cryptographic signatures and DoT/DoH encrypted transport variants',
    ],
    relatedProtocolIds: ['udp', 'tcp', 'tls', 'http-1-1', 'http-2'],
    typicalUseCases: ['Website hostname resolution', 'Service discovery', 'CDN geo-routing', 'Email routing'],
    limitations: [
      'Classic UDP/53 DNS queries are unencrypted and observable on the network path',
      'Stale caches can delay failover when TTLs are configured too high',
    ],
    standards: [
      { label: 'RFC 1034 — Domain Names Concepts', url: 'https://datatracker.ietf.org/doc/html/rfc1034', publisher: 'IETF' },
      { label: 'RFC 1035 — Domain Names Implementation', url: 'https://datatracker.ietf.org/doc/html/rfc1035', publisher: 'IETF' },
      { label: 'RFC 8484 — DNS Queries over HTTPS (DoH)', url: 'https://datatracker.ietf.org/doc/html/rfc8484', publisher: 'IETF' },
    ],
    atlasNodeId: 'dns',
  },
  {
    id: 'tls',
    name: 'Transport Layer Security (TLS 1.3)',
    shortName: 'TLS 1.3',
    category: 'security_naming',
    layerContext: 'Cryptographic security layer between Transport and Application',
    osiNote: 'Does not map cleanly to a single OSI layer; operates atop TCP or embedded inside QUIC to protect application records.',
    purpose:
      'Provides confidentiality, integrity, and peer authentication (typically server via X.509 certificates, optionally mutual TLS).',
    communicationModel: 'Authenticated key-exchange handshake followed by AEAD-encrypted record framing.',
    keyMechanisms: [
      'Ephemeral Diffie-Hellman (ECDHE) providing forward secrecy',
      '1-RTT handshake removing legacy cipher suites and static RSA',
      'X.509 certificate chain verification against trust stores',
      'ALPN negotiation selecting http/1.1, h2, or h3',
    ],
    relatedProtocolIds: ['tcp', 'quic', 'http-1-1', 'http-2', 'http-3'],
    typicalUseCases: ['HTTPS', 'Database client-server encryption', 'Service-mesh mTLS', 'DoT/DoH'],
    limitations: [
      'Does not hide destination IP, packet sizes, timing, or unencrypted SNI unless ECH is used',
      'Requires sound certificate lifecycle and revocation management',
    ],
    standards: [
      { label: 'RFC 8446 — The Transport Layer Security (TLS) Protocol Version 1.3', url: 'https://datatracker.ietf.org/doc/html/rfc8446', publisher: 'IETF' },
    ],
    atlasNodeId: 'tls',
  },
  {
    id: 'http-1-1',
    name: 'HTTP/1.1',
    shortName: 'HTTP/1.1',
    category: 'application_web',
    layerContext: 'Application layer over TCP (or TLS + TCP)',
    purpose:
      'Text-based request/response protocol defining methods, status codes, headers, caching semantics, and persistent connections for web resources.',
    communicationModel: 'Sequential client-initiated request/response pairs over persistent TCP connections.',
    keyMechanisms: [
      'Methods (GET, POST, PUT, DELETE) and standardized status codes',
      'Host header enabling virtual hosting',
      'Keep-Alive persistent connections and chunked transfer encoding',
      'Cache-Control, ETag, and conditional validation headers',
    ],
    relatedProtocolIds: ['tcp', 'tls', 'http-2', 'websocket'],
    typicalUseCases: ['REST APIs', 'Legacy client compatibility', 'Reverse-proxy upstream connections'],
    limitations: [
      'Only one in-flight response per TCP connection (application-layer head-of-line blocking)',
      'Uncompressed repetitive ASCII headers increase bandwidth overhead',
    ],
    standards: [
      { label: 'RFC 9112 — HTTP/1.1', url: 'https://datatracker.ietf.org/doc/html/rfc9112', publisher: 'IETF' },
      { label: 'RFC 9110 — HTTP Semantics', url: 'https://datatracker.ietf.org/doc/html/rfc9110', publisher: 'IETF' },
    ],
    atlasNodeId: 'http',
  },
  {
    id: 'http-2',
    name: 'HTTP/2',
    shortName: 'HTTP/2',
    category: 'application_web',
    layerContext: 'Application layer binary framing over TLS + TCP',
    purpose:
      'Preserves HTTP semantics while adding multiplexed binary framing, header compression, and stream prioritization over a single TCP connection.',
    communicationModel: 'Concurrent bidirectional streams multiplexed inside one TCP connection.',
    keyMechanisms: [
      'Binary frame layer (HEADERS, DATA, SETTINGS, RST_STREAM, GOAWAY)',
      'HPACK header compression eliminating redundant header bytes',
      'Per-stream flow control windows alongside connection-level windows',
    ],
    relatedProtocolIds: ['tcp', 'tls', 'http-1-1', 'http-3', 'grpc'],
    typicalUseCases: ['Modern web sites', 'gRPC transport', 'API gateways and multiplexed microservices'],
    limitations: [
      'Shares a single TCP stream, so packet loss still causes transport-level head-of-line blocking across all multiplexed HTTP/2 streams',
    ],
    standards: [
      { label: 'RFC 9113 — HTTP/2', url: 'https://datatracker.ietf.org/doc/html/rfc9113', publisher: 'IETF' },
    ],
    atlasNodeId: 'http',
  },
  {
    id: 'http-3',
    name: 'HTTP/3',
    shortName: 'HTTP/3',
    category: 'application_web',
    layerContext: 'Application layer mapping onto QUIC (over UDP)',
    purpose:
      'Maps HTTP semantics onto QUIC streams so packet loss affects only the impacted stream rather than stalling the entire connection.',
    communicationModel: 'Independently recoverable multiplexed streams over encrypted QUIC transport.',
    keyMechanisms: [
      'QPACK header compression tolerant of out-of-order stream delivery',
      'Eliminates cross-stream head-of-line blocking on lossy networks',
      'Inherits QUIC connection migration and integrated TLS 1.3 handshake',
    ],
    relatedProtocolIds: ['quic', 'udp', 'tls', 'http-2'],
    typicalUseCases: ['High-latency or mobile web browsing', 'CDN edge delivery', 'Loss-prone wireless links'],
    limitations: [
      'Requires fallback to HTTP/2 or HTTP/1.1 when UDP/443 is blocked by firewalls',
    ],
    standards: [
      { label: 'RFC 9114 — HTTP/3', url: 'https://datatracker.ietf.org/doc/html/rfc9114', publisher: 'IETF' },
    ],
    atlasNodeId: 'http',
  },
  {
    id: 'websocket',
    name: 'WebSocket',
    shortName: 'WebSocket',
    category: 'application_web',
    layerContext: 'Full-duplex message framing upgraded from HTTP',
    purpose:
      'Enables persistent, low-overhead bidirectional messaging between a client and server after an initial HTTP Upgrade handshake.',
    communicationModel: 'Persistent full-duplex framed message stream over a single TCP (or TLS) connection.',
    keyMechanisms: [
      'HTTP/1.1 101 Switching Protocols upgrade handshake',
      'Lightweight binary/text frames with client-to-server masking',
      'Ping/Pong control frames for liveness detection',
    ],
    relatedProtocolIds: ['http-1-1', 'tcp', 'tls'],
    typicalUseCases: ['Collaborative editors', 'Live status streams', 'Interactive browser tools'],
    limitations: [
      'Stateful connections complicate horizontal load balancing and graceful restarts',
      'No built-in message replay, pub/sub routing, or backpressure semantics',
    ],
    standards: [
      { label: 'RFC 6455 — The WebSocket Protocol', url: 'https://datatracker.ietf.org/doc/html/rfc6455', publisher: 'IETF' },
    ],
  },
  {
    id: 'ssh',
    name: 'Secure Shell (SSH)',
    shortName: 'SSH',
    category: 'security_naming',
    layerContext: 'Encrypted remote shell & tunneling suite over TCP',
    purpose:
      'Provides strongly authenticated, encrypted remote command execution, file transfer (SFTP), and port forwarding over untrusted networks.',
    communicationModel: 'Binary packet transport layer supporting multiplexed interactive and forwarding channels.',
    keyMechanisms: [
      'Host key verification preventing man-in-the-middle impersonation',
      'Public-key (e.g., Ed25519) or certificate-based user authentication',
      'Multiplexed channels for shells, subsystems (SFTP), and TCP tunnels',
    ],
    relatedProtocolIds: ['tcp', 'tls'],
    typicalUseCases: ['Server administration', 'Git over SSH', 'Bastion jumps and secure tunnels'],
    limitations: [
      'Key rotation and host trust distribution require disciplined operational tooling',
      'TCP session drops break interactive shells on roaming mobile networks without wrappers',
    ],
    standards: [
      { label: 'RFC 4251 — SSH Protocol Architecture', url: 'https://datatracker.ietf.org/doc/html/rfc4251', publisher: 'IETF' },
    ],
  },
  {
    id: 'usb',
    name: 'Universal Serial Bus (USB)',
    shortName: 'USB',
    category: 'hardware_storage',
    layerContext: 'Host-directed peripheral interconnect (Physical + Link + Device Classes)',
    osiNote: 'Peripheral bus spanning electrical connectors, packetized link signaling, host controller scheduling, and HID/mass-storage device classes.',
    purpose:
      'Connects peripherals (keyboards, storage, audio, displays) to a host computer with hot-plug enumeration and power delivery.',
    communicationModel: 'Host-scheduled tree topology using Control, Interrupt, Bulk, and Isochronous transfer types.',
    keyMechanisms: [
      'Device enumeration returning descriptors (e.g., HID keyboard report descriptors)',
      'Interrupt transfers polled at bounded intervals for low-latency input devices',
      'xHCI host controller ring buffers interacting with OS kernel via DMA and interrupts',
    ],
    relatedProtocolIds: ['pcie', 'bluetooth'],
    typicalUseCases: ['Keyboards and mice (HID)', 'External storage', 'Docking stations and webcams'],
    limitations: [
      'Strict host-to-device topology (peers do not talk directly without USB4 tunneling)',
      'Cable length limits without active repeaters or optical extensions',
    ],
    standards: [
      { label: 'USB-IF Specifications Library', url: 'https://www.usb.org/documents', publisher: 'USB-IF' },
    ],
    atlasNodeId: 'hardware-bus',
  },
  {
    id: 'pcie',
    name: 'PCI Express (PCIe)',
    shortName: 'PCIe',
    category: 'hardware_storage',
    layerContext: 'High-speed internal point-to-point serial interconnect',
    osiNote: 'Hardware fabric with Transaction, Data Link, and Physical layers — not a LAN/internet protocol.',
    purpose:
      'Links CPUs directly to high-bandwidth internal devices such as GPUs, NVMe SSDs, NICs, and AI accelerators.',
    communicationModel: 'Packetized, full-duplex point-to-point serial lanes (x1, x4, x8, x16) with memory-mapped I/O and DMA.',
    keyMechanisms: [
      'Transaction Layer Packets (TLPs) for memory reads/writes and completions',
      'Base Address Registers (BARs) mapping device memory/control registers into host address space',
      'Credit-based flow control and MSI/MSI-X interrupts',
    ],
    relatedProtocolIds: ['nvme', 'usb'],
    typicalUseCases: ['CPU-to-GPU command and DMA transfers', 'NVMe storage attachment', 'High-speed NICs'],
    limitations: [
      'Limited physical trace length inside a chassis without retimers or optical links',
      'Still lower bandwidth than dedicated chip-to-chip interconnects (e.g., NVLink/UPI)',
    ],
    standards: [
      { label: 'PCI-SIG Specifications', url: 'https://pcisig.com/specifications', publisher: 'PCI-SIG' },
    ],
    atlasNodeId: 'hardware-bus',
  },
  {
    id: 'nvme',
    name: 'NVM Express (NVMe)',
    shortName: 'NVMe',
    category: 'hardware_storage',
    layerContext: 'Storage register/queue protocol over PCIe (or Fabrics)',
    purpose:
      'Exposes low-latency parallel submission and completion queues directly to flash and non-volatile storage devices.',
    communicationModel: 'Paired circular submission/completion queues shared in host memory via DMA doorbells.',
    keyMechanisms: [
      'Up to 64K independent I/O queues matching multi-core CPU concurrency',
      'Doorbell register writes and MSI-X completion signaling',
      'Namespaces, TRIM/Deallocate, and NVMe over Fabrics (RoCE, TCP, FC)',
    ],
    relatedProtocolIds: ['pcie', 'sata'],
    typicalUseCases: ['High-IOPS database storage', 'OS boot drives', 'AI training checkpoint tiers'],
    limitations: [
      'Higher idle power and controller complexity than legacy SATA on low-cost devices',
    ],
    standards: [
      { label: 'NVM Express Base Specification', url: 'https://nvmexpress.org/specifications/', publisher: 'NVM Express' },
    ],
    atlasNodeId: 'storage-engine',
  },
  {
    id: 'sata',
    name: 'Serial ATA (SATA)',
    shortName: 'SATA',
    category: 'hardware_storage',
    layerContext: 'Legacy serial storage bus interface (AHCI queue model)',
    purpose:
      'Connects mass-storage HDDs and entry SSDs to host controllers via point-to-point serial links.',
    communicationModel: 'Single command queue (up to 32 outstanding commands with NCQ) managed via AHCI.',
    keyMechanisms: [
      'Native Command Queuing (NCQ) reordering up to 32 requests',
      'Hot-plug support and mature OS driver compatibility',
    ],
    relatedProtocolIds: ['nvme', 'pcie'],
    typicalUseCases: ['High-capacity archival HDDs', 'Budget desktop storage'],
    limitations: [
      'SATA III caps theoretical throughput near 600 MB/s and limits queue parallelism vs NVMe',
    ],
    standards: [
      { label: 'SATA-IO Specifications', url: 'https://sata-io.org/developers/resource-library/specifications', publisher: 'SATA-IO' },
    ],
  },
  {
    id: 'bluetooth',
    name: 'Bluetooth (Classic & Low Energy)',
    shortName: 'Bluetooth',
    category: 'link_local',
    layerContext: 'Short-range 2.4 GHz wireless stack (PHY through GATT/HID profiles)',
    osiNote: 'Defines its own controller + host + profile stack rather than mirroring TCP/IP.',
    purpose:
      'Connects low-power personal peripherals (keyboards, headsets, sensors) over short radio ranges.',
    communicationModel: 'Paired host-peripheral links (BR/EDR streams or BLE attribute/GATT notifications).',
    keyMechanisms: [
      'Adaptive frequency hopping across 2.4 GHz channels',
      'HID-over-GATT (HoGP) delivering compact input reports for wireless keyboards',
      'Low-duty-cycle sleep intervals preserving battery life',
    ],
    relatedProtocolIds: ['usb', 'wifi'],
    typicalUseCases: ['Wireless keyboards and mice', 'Audio peripherals', 'Wearables and beacons'],
    limitations: [
      'Limited bandwidth and higher polling jitter than wired USB',
      'Susceptible to 2.4 GHz interference in dense environments',
    ],
    standards: [
      { label: 'Bluetooth Core Specification', url: 'https://www.bluetooth.com/specifications/specs/', publisher: 'Bluetooth SIG' },
    ],
  },
  {
    id: 'mqtt',
    name: 'MQTT v5.0',
    shortName: 'MQTT',
    category: 'messaging_rpc',
    layerContext: 'Lightweight publish/subscribe messaging over TCP/TLS (or WebSocket)',
    purpose:
      'Connects constrained devices and edge gateways to centralized brokers using hierarchical topics and minimal packet framing.',
    communicationModel: 'Decoupled publish/subscribe mediated by a message broker.',
    keyMechanisms: [
      'Topic wildcard subscriptions and retained messages',
      'Three Quality of Service levels: QoS 0 (at most once), 1 (at least once), 2 (exactly once)',
      'Keep-alive pings and Last Will and Testament notifications',
    ],
    relatedProtocolIds: ['tcp', 'tls', 'amqp', 'websocket'],
    typicalUseCases: ['IoT sensor telemetry', 'Edge-to-cloud device control', 'Low-bandwidth mobile updates'],
    limitations: [
      'Broker becomes a central routing dependency unless clustered',
      'Payload schema governance must be handled outside the core protocol',
    ],
    standards: [
      { label: 'MQTT Version 5.0 (OASIS Standard)', url: 'https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html', publisher: 'OASIS' },
    ],
  },
  {
    id: 'amqp',
    name: 'AMQP 1.0',
    shortName: 'AMQP',
    category: 'messaging_rpc',
    layerContext: 'Asynchronous enterprise messaging wire protocol over TCP/TLS',
    purpose:
      'Standardizes reliable, flow-controlled, transactional message queuing and routing between backend services and brokers.',
    communicationModel: 'Peer-to-peer or brokered multiplexed links transferring typed frames with settlement acknowledgments.',
    keyMechanisms: [
      'Credit-based link flow control preventing consumer overload',
      'Explicit message settlement (accepted, rejected, released, modified)',
      'Multiplexed sessions and links inside one TCP/TLS connection',
    ],
    relatedProtocolIds: ['tcp', 'tls', 'mqtt', 'grpc'],
    typicalUseCases: ['Work queues', 'Order and event backbones', 'Cross-language enterprise integration'],
    limitations: [
      'Heavier framing and broker operational complexity than plain HTTP or MQTT',
    ],
    standards: [
      { label: 'AMQP Version 1.0 (OASIS Standard)', url: 'https://docs.oasis-open.org/amqp/core/v1.0/amqp-core-overview-v1.0.html', publisher: 'OASIS' },
    ],
  },
  {
    id: 'grpc',
    name: 'gRPC',
    shortName: 'gRPC',
    category: 'messaging_rpc',
    layerContext: 'RPC framework layered on HTTP/2 (typically with Protocol Buffers)',
    purpose:
      'Provides strongly typed, schema-driven remote procedure calls supporting unary and bidirectional streaming across microservices.',
    communicationModel: 'Client-server RPC mapped onto HTTP/2 POST streams with deadline propagation and cancellation.',
    keyMechanisms: [
      'Interface Definition Language (IDL) generating typed client/server stubs',
      'Unary, server-streaming, client-streaming, and bidirectional streaming calls',
      'Binary protobuf framing plus HTTP/2 trailers carrying RPC status codes',
    ],
    relatedProtocolIds: ['http-2', 'tls', 'tcp'],
    typicalUseCases: ['Internal microservice APIs', 'Streaming model-serving endpoints', 'Control-plane RPCs'],
    limitations: [
      'Direct browser usage requires gRPC-Web proxy translation',
      'Binary payloads are less directly human-readable than JSON during quick debugging',
    ],
    standards: [
      { label: 'gRPC over HTTP/2 Specification', url: 'https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-HTTP2.md', publisher: 'gRPC / CNCF' },
    ],
    atlasNodeId: 'rpc',
  },
];

const PROTOCOL_MAP = new Map<string, ProtocolRecord>(PROTOCOL_RECORDS.map((p) => [p.id, p]));

export function getProtocolById(id: string): ProtocolRecord | null {
  return PROTOCOL_MAP.get(id) ?? null;
}

export function getProtocolsByIds(ids: string[]): ProtocolRecord[] {
  return ids.map((id) => PROTOCOL_MAP.get(id)).filter((p): p is ProtocolRecord => Boolean(p));
}
