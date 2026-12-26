# bair-models

Models and list prices of Anthropic, OpenAI and Google, that can work as agents. To read: [MODELS.md](MODELS.md). For Bair: [`v1/models.json`](v1/models.json), one model per line.

- The entries come from [models.dev](https://models.dev), with its field names (USD per million tokens) and only the fields Bair uses.
- `bair` holds what models.dev doesn't have:
  - `offered: false`: no longer proposed for new choices
  - `cost.cache_write_1h`: price of the one-hour cache
  - `cost_history`: earlier prices with the last day they applied

New models are added once a day. A changed price is compared with the provider's own page before it goes in.

If you see a wrong entry, please report it at [models.dev](https://github.com/anomalyco/models.dev), so that everybody gets the correction.
