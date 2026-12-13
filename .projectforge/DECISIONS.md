# Decisions

- Use a durable JSONL event log with sequence validation for the local deployment. It preserves append-only events and recovery without introducing Kafka or a database server; a production deployment can replace the persistence port.
- Use a bounded scheduler for isolation and backpressure. No process-wide active flag remains.
- Default to a clearly labeled local settlement double. External x402 settlement is opt-in and retains receipt verification.
