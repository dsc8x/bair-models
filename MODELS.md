# Models

USD per million tokens. Long prompts can cost more; the exact steps are in [v1/models.json](v1/models.json).

## Anthropic

| Model | Id | Context | Input | Output | Cached input | Since |
|---|---|--:|--:|--:|--:|---|
| Claude Opus 5.6 | `claude-opus-5-6` | 1,000,000 | $4 | $20 | $0.2 | 2026-12-21 |
| Claude Sonnet 5.6 | `claude-sonnet-5-6` | 1,000,000 | $2 | $10 | $0.1 | 2026-12-21 |
| Claude Fable 5.2 | `claude-fable-5-2` | 1,000,000 | $8 | $40 | $0.2 | 2026-11-09 |
| Claude Haiku 5.5 | `claude-haiku-5-5` | 1,000,000 | $0.1 | $0.5 | $0.01 | 2026-10-07 |

## OpenAI

| Model | Id | Context | Input | Output | Cached input | Since |
|---|---|--:|--:|--:|--:|---|
| GPT-6 Luna Healthcare | `gpt-6-luna-healthcare` | 1,050,000 | $0.1 | $0.5 | $0.01 | 2026-12-11 |
| GPT-6.1 Terra Healthcare | `gpt-6.1-terra-healthcare` | 1,050,000 | $1 | $5 | $0.05 | 2026-12-11 |
| GPT-6.3 Astra | `gpt-6.3-astra` | 1,050,000 | $8 | $40 | $0.4 | 2026-12-11 |
| GPT-6.3 Astra Healthcare | `gpt-6.3-astra-healthcare` | 1,050,000 | $8 | $40 | $0.4 | 2026-12-11 |
| GPT-6 Astra Healthcare | `gpt-6-astra-healthcare` | 1,050,000 | $10 | $50 | $1 | 2026-11-24 |
| GPT-6.1 Sol Healthcare | `gpt-6.1-sol-healthcare` | 1,050,000 | $2 | $10 | $0.1 | 2026-11-24 |
| GPT-6.2 Astra Healthcare | `gpt-6.2-astra-healthcare` | 1,050,000 | $8 | $40 | $0.4 | 2026-11-24 |
| GPT-6.2 Sol Healthcare | `gpt-6.2-sol-healthcare` | 1,050,000 | $2 | $10 | $0.1 | 2026-11-24 |
| GPT-6.2 Astra | `gpt-6.2-astra` | 1,050,000 | $8 | $40 | $0.4 | 2026-11-17 |
| GPT-6.2 Sol | `gpt-6.2-sol` | 1,050,000 | $2 | $10 | $0.1 | 2026-11-17 |
| GPT-6.1 Terra | `gpt-6.1-terra` | 1,050,000 | $1 | $5 | $0.05 | 2026-10-26 |
| GPT-6.1 Sol | `gpt-6.1-sol` | 1,050,000 | $2 | $10 | $0.1 | 2026-09-29 |
| GPT-6 Luna | `gpt-6-luna` | 1,050,000 | $0.1 | $0.5 | $0.01 | 2026-09-22 |
| GPT-6 Sol | `gpt-6-sol` | 1,050,000 | $2 | $10 | $0.2 | 2026-09-22 |
| GPT-6 Astra | `gpt-6-astra` | 1,050,000 | $10 | $50 | $1 | 2026-09-04 |
| GPT-5.6 | `gpt-5.6` | 1,050,000 | $5 | $30 | $0.5 | 2026-07-09 |
| GPT-5.6 Luna | `gpt-5.6-luna` | 1,050,000 | $0.2 | $1.2 | $0.02 | 2026-07-09 |
| GPT-5.6 Sol | `gpt-5.6-sol` | 1,050,000 | $5 | $30 | $0.5 | 2026-07-09 |
| GPT-5.6 Terra | `gpt-5.6-terra` | 1,050,000 | $2 | $12 | $0.2 | 2026-07-09 |
| GPT-5.5 | `gpt-5.5` | 1,050,000 | $5 | $30 | $0.5 | 2026-04-23 |
| GPT-5.5 Pro | `gpt-5.5-pro` | 1,050,000 | $30 | $180 | – | 2026-04-23 |
| GPT-5.4 mini | `gpt-5.4-mini` | 400,000 | $0.75 | $4.5 | $0.075 | 2026-03-17 |
| GPT-5.4 | `gpt-5.4` | 1,050,000 | $2.5 | $15 | $0.25 | 2026-03-05 |
| GPT-5.4 Pro | `gpt-5.4-pro` | 1,050,000 | $30 | $180 | – | 2026-03-05 |
| GPT-5.2 | `gpt-5.2` | 400,000 | $1.75 | $14 | $0.175 | 2025-12-11 |
| GPT-5.2 Pro | `gpt-5.2-pro` | 400,000 | $21 | $168 | – | 2025-12-11 |

## Google

| Model | Id | Context | Input | Output | Cached input | Since |
|---|---|--:|--:|--:|--:|---|
| Gemini Helium | `gemini-helium` | 1,048,576 | $1.5 | $7.5 | $0.075 | 2026-12-18 |
| Gemini 4 Neon | `gemini-4-neon` | 1,048,576 | $3 | $15 | $0.15 | 2026-11-18 |
| Gemini 4 Hydrogen | `gemini-4-hydrogen` | 1,048,576 | $1.5 | $7.5 | $0.075 | 2026-11-12 |
| Gemini 4 Carbon | `gemini-4-carbon` | 1,048,576 | $4 | $20 | $0.2 | 2026-11-10 |
| Gemini 3.8 Flash | `gemini-3.8-flash` | 1,048,576 | $1.5 | $7.5 | $0.15 | 2026-09-02 |
| Gemini Flash Latest | `gemini-flash-latest` | 1,048,576 | $1.5 | $7.5 | $0.15 | 2026-09-02 |
| Gemini 3.5 Flash Lite | `gemini-3.5-flash-lite` | 1,048,576 | $0.3 | $2.5 | $0.03 | 2026-07-21 |
| Gemini 3.6 Flash | `gemini-3.6-flash` | 1,048,576 | $1.5 | $7.5 | $0.15 | 2026-07-21 |
| Gemini Flash-Lite Latest | `gemini-flash-lite-latest` | 1,048,576 | $0.3 | $2.5 | $0.03 | 2026-07-21 |
| Gemini 3.1 Flash Lite | `gemini-3.1-flash-lite` | 1,048,576 | $0.25 | $1.5 | $0.025 | 2026-05-07 |
| Deep Research Max Preview (Apr-21-2026) | `deep-research-max-preview-04-2026` | 1,048,576 | $2 | $12 | $0.2 | 2026-04-21 |
| Deep Research Preview (Apr-21-2026) | `deep-research-preview-04-2026` | 1,048,576 | $2 | $12 | $0.2 | 2026-04-21 |
| Gemma 4 26B A4B IT | `gemma-4-26b-a4b-it` | 262,144 | $0 | $0 | – | 2026-04-02 |
| Gemma 4 31B IT | `gemma-4-31b-it` | 262,144 | $0 | $0 | – | 2026-04-02 |
| Gemini 3.1 Flash Live Preview | `gemini-3.1-flash-live-preview` | 131,072 | $0.75 | $4.5 | – | 2026-03-26 |
| Gemini 3.1 Pro Preview | `gemini-3.1-pro-preview` | 1,048,576 | $2 | $12 | $0.2 | 2026-02-19 |
| Gemini 3.1 Pro Preview Custom Tools | `gemini-3.1-pro-preview-customtools` | 1,048,576 | $2 | $12 | $0.2 | 2026-02-19 |
| Gemini Pro Latest | `gemini-pro-latest` | 1,048,576 | $2 | $12 | $0.2 | 2026-02-19 |
| Gemini 3 Flash Preview | `gemini-3-flash-preview` | 1,048,576 | $0.5 | $3 | $0.05 | 2025-12-17 |
| Gemini 2.5 Flash-Lite | `gemini-2.5-flash-lite` | 1,048,576 | $0.1 | $0.4 | $0.01 | 2025-07-22 |
