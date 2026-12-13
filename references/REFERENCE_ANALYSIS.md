# Reference and differentiation analysis

Resolve was compared conceptually against Temporal, Restate, Dapr, EventStore, claude-swarm, graph-engineering, HarnessRouter, agentic-commerce, and ground-truth. Their common useful patterns are durable event history, deterministic replay, capability-aware routing, and explicit verification boundaries. Resolve independently implements the smallest local version: append-only event persistence with sequence checks, bounded workflow scheduling, provider health/catalog state, deterministic resolver selection, and receipt-gated settlement.

No source code was copied. External payment execution remains opt-in; local evidence is labeled simulation. The existing Resolve attribution, license, and Git history are preserved.

| Concern | Prior Resolve | V2 direction | Evidence |
| --- | --- | --- | --- |
| State | process-local map | durable append-only JSONL + replay | durable tests |
| Concurrency | one global active flag | bounded independent workers | scheduler test |
| Providers | hardcoded catalog constants | registered, versioned, health-aware catalog | catalog test/API |
| Settlement | sandbox-first | local idempotent double by default; x402 opt-in | payment contracts |
| Recovery | demo ladder | explicit event history and restart reconstruction | event replay |
