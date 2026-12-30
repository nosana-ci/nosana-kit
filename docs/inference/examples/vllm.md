# vLLM

[vLLM](https://github.com/vllm-project/vllm) serves language models behind an OpenAI-compatible API.

The up-to-date vLLM job definitions are kept as templates, in two places:

- **[Nosana Deploy dashboard](https://deploy.nosana.com/deployments/create/)**: filter the templates by `vLLM` and deploy one, or search for any Hugging Face chat model and serve it with vLLM.
- **[Nosana Templates](https://github.com/nosana-ci/pipeline-templates/tree/main/templates)** on GitHub: the job definition of every template, to copy or adapt.

## Templates that use vLLM

| Template | What it runs |
| --- | --- |
| [Qwen](https://github.com/nosana-ci/pipeline-templates/tree/main/templates/Qwen) | Qwen 3.8 27B. Pick a variant marked vLLM; the others use Ollama |
| [Nanonets OCR 2](https://github.com/nosana-ci/pipeline-templates/tree/main/templates/Nanonets-OCR2) | OCR models, 1.5B and 3B |
| [Cosmos 3 Nano](https://github.com/nosana-ci/pipeline-templates/tree/main/templates/Cosmos3-Nano) | NVIDIA's multimodal world model, through vLLM-Omni |

Each template's README lists its variants, the VRAM they need and how to call the API.

## Post a template with the CLI

Save the template's job definition as `vllm.json`, pick a [GPU market](/deployments/gpu-markets) with enough VRAM, and post it:

```sh:no-line-numbers
nosana job post --file vllm.json --market <MARKET_ADDRESS>
```
