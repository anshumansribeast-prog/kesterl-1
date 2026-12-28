# Vesper Fine-Tuning Pipeline (Vertex AI)

## Capability Boundary (Verified Live)
- Calling `ai.tunings.list()` via the `@google/genai` SDK with this environment's AI Studio Developer `GEMINI_API_KEY` returned:
  > *"This method is only supported by the Gemini Enterprise Agent Platform (previously known as Vertex AI)."*
- Therefore, **no neural weight fine-tuning has been executed** in this workspace.
- `server/trainingLoop.ts` performs **RAG knowledge-base ingestion**, NOT gradient-based fine-tuning.

## Artifacts Included
- `data/training/vesper_sft_train.jsonl` — 30 stratified training examples (3 per category across all 10 categories) in official Vertex AI Gemini JSONL format.
- `data/training/vesper_sft_val.jsonl` — 10 disjoint validation examples (1 per category).
- `data/training/manifest.json` — SHA-256 checksums, validation report, category counts, and `modelWeightsModified: false`.
- `training/vertex_ai_sft_pipeline.py` — Genuine Vertex AI `sft.train(...)` runner with `--dry-run` local validation.

## Prerequisites to Execute a Real Fine-Tuning Run
1. A billed Google Cloud Project with Vertex AI API enabled (`aiplatform.googleapis.com`).
2. A Google Cloud Storage (GCS) bucket in the same region as training (e.g. `us-central1`).
3. Authenticated IAM credentials (`roles/aiplatform.user` and GCS write access).
4. Python 3.10+ with `google-cloud-aiplatform` installed (`pip install google-cloud-aiplatform`).
5. Scale up the curated seed dataset (`>= 100–500` domain-verified examples minimum for measurable generalization gains; 30 train examples is a verified starter/smoke-test corpus).

## Step-by-Step Commands
```bash
# 1. Validate locally (no cloud cost, no weight changes)
python3 training/vertex_ai_sft_pipeline.py --dry-run

# 2. Upload JSONL splits to GCS
gsutil cp data/training/vesper_sft_train.jsonl gs://<YOUR_BUCKET>/vesper/
gsutil cp data/training/vesper_sft_val.jsonl   gs://<YOUR_BUCKET>/vesper/

# 3. Launch supervised fine-tuning on Vertex AI (incurs GCP billing)
python3 training/vertex_ai_sft_pipeline.py \
  --project <YOUR_GCP_PROJECT_ID> \
  --location us-central1 \
  --source-model <SUPPORTED_TUNABLE_BASE_MODEL> \
  --train-gcs-uri gs://<YOUR_BUCKET>/vesper/vesper_sft_train.jsonl \
  --val-gcs-uri gs://<YOUR_BUCKET>/vesper/vesper_sft_val.jsonl \
  --epochs 3 \
  --adapter-size 4 \
  --display-name vesper-sft-v1
```

## Checkpoints & Rollback
- Record the returned `tuned_model_name`, `tuned_model_endpoint_name`, `manifest.json` SHA-256 checksums, and evaluation benchmark results before routing production traffic.
- Never replace the production model until the tuned endpoint beats the pretrained baseline on the 10-category evaluation suite.

## Alternative: Open-Weight LoRA/QLoRA
- If you prefer self-hosted GPU fine-tuning outside Vertex AI, convert `vesper_sft_train.jsonl` into chat-template format for an open-weight **Gemma** model and train with PEFT/LoRA on A100/L4 GPUs.
