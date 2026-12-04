// Versioned, server-initiated liveness; legacy clients ignore this packet.
// No application commands or credentials travel from browsers to the relay.
export const RELAY_HEARTBEAT_VERSION=1;
export const RELAY_HEARTBEAT_INTERVAL_MS=15000;
export const RELAY_HEARTBEAT_TIMEOUT_MS=60000;
export const RELAY_HANDSHAKE_TIMEOUT_MS=30000;
