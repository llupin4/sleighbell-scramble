# Model performance

Measurements from the llama-server runs that built Sleighbell Scramble. The
game was generated with the Pi coding-agent harness driven by
`unsloth/Qwen4-35B-A3B-GGUF` (UD-Q4_K_XL, two-shard GGUF) on llama-server.

## llama-server log, greenfield session

| Metric | Throughput |
| --- | ---: |
| Typical decode (median of 132 requests) | ~133 tok/s |
| Peak decode (~1,100 output tokens at ~37K context) | ~202 tok/s |
| Decode near 97K context | ~73-80 tok/s |
| Large-batch prefill (15.8K / 33K / 35.4K tokens) | ~3,281 / 5,751 / 4,268 tok/s |
| Fastest prefill (32,973 tokens in 5.73 s) | ~5,751 tok/s |

Cache-hit follow-ups prefill in ~0.1-0.3 s. Their reported tok/s looks low
only because the batches are tiny. Wall-clock session time (~47 min for the
whole game) includes tool execution and test runs, so it is not a generation
throughput figure.

## Operator-run measurement, flicker-fix session

Provided by the operator from the llama-server side. The coding session has
no access to the server log, so these cells are filled from outside data.

| Metric | Measured in this run |
| --- | ---: |
| Timed requests | 195 |
| Total generated tokens | 179,620 |
| Overall decode speed | 129.6 tok/s |
| Decode speed on the 101 requests ending above 65,536 context | 126.0 tok/s |
| Median prompt-processing time per request | 0.23 s |
| MTP draft tokens accepted | 58.6% |

The Three.js extension session has no server-derived figures: the sandbox
cannot reach the llama-server log, so its decode and prefill fields stayed
open for operator-supplied values.