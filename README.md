# bair-models

Models and list prices of Anthropic, OpenAI and Google, as Bair reads them: [`v1/models.json`](v1/models.json).

- The entries come from [models.dev](https://models.dev) unchanged, in its format (USD per million tokens).
- `bair` holds what models.dev doesn't have:
  - `offered: false`: no longer proposed for new choices
  - `cost.cache_write_1h`: price of the one-hour cache
  - `cost_history`: earlier prices with the last day they applied

New models are added once a day. A changed price is compared with the provider's own page before it goes in.

If you see a wrong entry, please report it at [models.dev](https://github.com/anomalyco/models.dev), so that everybody gets the correction.
