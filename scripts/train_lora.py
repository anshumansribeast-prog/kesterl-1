#!/usr/bin/env python3
"""
Vesper Real LoRA Fine-Tuning Runner (PyTorch + HuggingFace Transformers + PEFT)

Executes genuine parameter-efficient fine-tuning (LoRA) on an open-weight causal LM
when GPU + torch + transformers + peft + datasets are installed on the host.
Reports structured JSON metrics on stdout for Vesper Intelligence Lab ingestion.
"""
import argparse
import json
import math
import os
import sys
import time


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Vesper PEFT LoRA Fine-Tuning Runner")
    parser.add_argument("--dataset", required=True, help="Path to train.jsonl split")
    parser.add_argument("--val-dataset", required=False, default="", help="Path to validation.jsonl split")
    parser.add_argument("--base-model", default="Qwen/Qwen2.5-0.5B-Instruct")
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--epochs", type=int, default=2)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--lora-r", type=int, default=8)
    parser.add_argument("--max-seq-len", type=int, default=512)
    return parser.parse_args()


def load_jsonl_records(path: str):
    records = []
    if not path or not os.path.exists(path):
        return records
    with open(path, "r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            prompt = str(row.get("prompt", "")).strip()
            completion = str(row.get("completion", "")).strip()
            if prompt and completion:
                records.append({"text": f"### Instruction:\n{prompt}\n\n### Response:\n{completion}"})
    return records


def main() -> int:
    args = parse_args()
    started = time.time()

    try:
        import torch
        from datasets import Dataset
        from peft import LoraConfig, TaskType, get_peft_model
        from transformers import (
            AutoModelForCausalLM,
            AutoTokenizer,
            DataCollatorForLanguageModeling,
            Trainer,
            TrainingArguments,
        )
    except ImportError as exc:
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": f"Missing required GPU/ML dependency: {exc}",
                    "hint": "Install torch, transformers, peft, and datasets on a CUDA/MPS machine to run neural LoRA fine-tuning.",
                }
            )
        )
        return 2

    train_rows = load_jsonl_records(args.dataset)
    val_rows = load_jsonl_records(args.val_dataset)
    if len(train_rows) < 2:
        print(json.dumps({"ok": False, "error": "Insufficient training samples in train.jsonl"}))
        return 3

    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    dtype = torch.float16 if device in ("cuda", "mps") else torch.float32

    tokenizer = AutoTokenizer.from_pretrained(args.base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model = AutoModelForCausalLM.from_pretrained(args.base_model, torch_dtype=dtype)
    lora_cfg = LoraConfig(
        task_type=TaskType.CAUSAL_LM,
        r=args.lora_r,
        lora_alpha=args.lora_r * 2,
        lora_dropout=0.05,
        bias="none",
    )
    model = get_peft_model(model, lora_cfg)

    def tokenize_fn(batch):
        return tokenizer(
            batch["text"],
            truncation=True,
            max_length=args.max_seq_len,
            padding="max_length",
        )

    train_ds = Dataset.from_list(train_rows).map(tokenize_fn, batched=True, remove_columns=["text"])
    val_ds = (
        Dataset.from_list(val_rows).map(tokenize_fn, batched=True, remove_columns=["text"])
        if len(val_rows) > 0
        else None
    )

    os.makedirs(args.output_dir, exist_ok=True)
    training_args = TrainingArguments(
        output_dir=args.output_dir,
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=args.batch_size,
        learning_rate=args.lr,
        logging_steps=5,
        save_strategy="epoch",
        eval_strategy="epoch" if val_ds is not None else "no",
        fp16=(device == "cuda"),
        report_to="none",
        remove_unused_columns=False,
    )

    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=train_ds,
        eval_dataset=val_ds,
        data_collator=DataCollatorForLanguageModeling(tokenizer=tokenizer, mlm=False),
    )

    train_result = trainer.train()
    eval_metrics = trainer.evaluate() if val_ds is not None else {}

    model.save_pretrained(args.output_dir)
    tokenizer.save_pretrained(args.output_dir)

    train_loss = float(train_result.training_loss)
    val_loss = float(eval_metrics.get("eval_loss", train_loss))
    elapsed_ms = int((time.time() - started) * 1000)

    print(
        json.dumps(
            {
                "ok": True,
                "device": device,
                "base_model": args.base_model,
                "output_dir": args.output_dir,
                "train_samples": len(train_rows),
                "val_samples": len(val_rows),
                "train_loss": round(train_loss, 4),
                "val_loss": round(val_loss, 4),
                "perplexity": round(math.exp(min(12.0, val_loss)), 3),
                "duration_ms": elapsed_ms,
            }
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
