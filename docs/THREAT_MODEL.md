# Threat model

Untrusted provider/model output is treated as data and must pass the existing Zod contract and validator before a receipt is issued. A receipt must match the observed contract, resolver, validation, transaction, network, and amount; this prevents replayed or forged settlement evidence in the reducer and receipt gate.

The API validates request shape and origin. Run identifiers scope event streams. The durable log is append-only in normal operation and preserves the original event tape for audit. The local settlement double derives a stable transaction identifier from the attempt id and amount, preventing duplicate settlement for a repeated attempt.

Remaining boundaries: the local JSONL store is single-host persistence, not a replicated database; external x402 credentials and chain finality are unavailable by default; browser authorization and operator identity are outside this demo threat model.
