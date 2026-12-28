"""
Vesper — Genuine Vertex AI Supervised Fine-Tuning (SFT) Pipeline.

NOTE:
- Direct Gemini Developer API keys (AI Studio) do NOT support ai.tunings.* for
  Gemini models (confirmed via live SDK probe).
- Real parameter-efficient fine-tuning (LoRA/SFT) requires Google Cloud Vertex AI
  with a billed GCP project, a GCS bucket, and IAM authentication.
- This script does NOT fake training. Run with --dry-run to validate local JSONL
  files before uploading to GCS and launching a real Vertex AI SFT job.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path


def validate_jsonl(path: Path) -> int:
    if not path.exists():
        raise FileNotFoundError(f"Dataset file not found: {path}")
    count = 0
    with path.open("r", encoding="utf-8") as fh:
        for line_no, raw in enumerate(fh, start=1):
            line = raw.strip()
            if not line:
                continue
            record = json.loads(line)
            contents = record.get("contents")
            if not isinstance(contents, list) or len(contents) < 2:
                raise ValueError(f"{path}:{line_no} must contain >=2 'contents' turns")
            for idx, turn in enumerate(contents):
                expected_role = "user" if idx % 2 == 0 else "model"
                if turn.get("role") != expected_role:
                    raise ValueError(
                        f"{path}:{line_no} turn {idx} expected role={expected_role}, got {turn.get('role')}"
                    )
                parts = turn.get("parts") or []
                if not parts or not str(parts[0].get("text", "")).strip():
                    raise ValueError(f"{path}:{line_no} turn {idx} missing non-empty text part")
            if contents[-1].get("role") != "model":
                raise ValueError(f"{path}:{line_no} final turn must be 'model'")
            count += 1
    if count == 0:
        raise ValueError(f"{path} contains zero examples")
    return count


def main() -> int:
    parser = argparse.ArgumentParser(description="Launch a real Vertex AI SFT job for Vesper.")
    parser.add_argument("--project", help="GCP Project ID (required unless --dry-run)")
    parser.add_argument("--location", default="us-central1", help="Vertex AI region")
    parser.add_argument(
        "--source-model",
        default="gemini-2.5-flash",
        help="Confirm a currently supported Vertex AI tunable base model before running",
    )
    parser.add_argument("--train-file", default="data/training/vesper_sft_train.jsonl")
    parser.add_argument("--val-file", default="data/training/vesper_sft_val.jsonl")
    parser.add_argument("--train-gcs-uri", help="gs://<bucket>/vesper/vesper_sft_train.jsonl")
    parser.add_argument("--val-gcs-uri", help="gs://<bucket>/vesper/vesper_sft_val.jsonl")
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--adapter-size", type=int, default=4, choices=[1, 4, 8, 16])
    parser.add_argument("--learning-rate-multiplier", type=float, default=1.0)
    parser.add_argument("--display-name", default="vesper-sft-v1")
    parser.add_argument("--dry-run", action="store_true", help="Validate JSONL locally without launching a cloud job")
    args = parser.parse_args()

    train_count = validate_jsonl(Path(args.train_file))
    val_count = validate_jsonl(Path(args.val_file))
    print(f"[OK] Validated train={train_count} examples, val={val_count} examples.")

    if args.dry_run:
        print("[DRY RUN] No Vertex AI job submitted. Model weights were NOT modified.")
        return 0

    if not args.project or not args.train_gcs_uri or not args.val_gcs_uri:
        print(
            "[ERROR] --project, --train-gcs-uri, and --val-gcs-uri are required for a real Vertex AI SFT run.",
            file=sys.stderr,
        )
        return 2

    import vertexai
    from vertexai.tuning import sft

    vertexai.init(project=args.project, location=args.location)
    job = sft.train(
        source_model=args.source_model,
        train_dataset=args.train_gcs_uri,
        validation_dataset=args.val_gcs_uri,
        epochs=args.epochs,
        adapter_size=args.adapter_size,
        learning_rate_multiplier=args.learning_rate_multiplier,
        tuned_model_display_name=args.display_name,
    )

    print(f"[SUBMITTED] Vertex AI SFT job: {job.resource_name}")
    while not job.has_ended:
        time.sleep(30)
        job.refresh()
        print(f"  status={job.state}")

    if job.has_succeeded:
        print(f"[DONE] Tuned model name: {job.tuned_model_name}")
        print(f"[DONE] Tuned endpoint:   {job.tuned_model_endpoint_name}")
        return 0

    print(f"[FAILED] Job ended in state={job.state}: {job.error}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
