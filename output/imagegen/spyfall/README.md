# Spyfall illustrations

The batch contains 62 prompts: 15 locations with four roles each, one spy and one card back. Role files use the location slug and role index 1–4 in the prompt list.

Set OPENAI_API_KEY in your terminal environment and ensure the CLI has network access. Generation incurs API usage charges. From the repository root, run:

```sh
python3 "$HOME/.codex/skills/.system/imagegen/scripts/image_gen.py" generate-batch --input output/imagegen/spyfall/prompts.jsonl --out-dir output/imagegen/spyfall/originals --concurrency 3
python3 output/imagegen/spyfall/crop.py
```

Cropping requires Pillow. It creates 1000 × 1400 PNGs in `cropped/` and leaves originals intact. Review portraits before using them as cards.
