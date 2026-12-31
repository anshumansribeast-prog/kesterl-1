import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { PRIMARY_MODEL } from '../../src/utils/modelRouter.ts';
import { getModelCapabilities } from '../core/modelRegistry.ts';
import type { HardwareTelemetryReport, ModelInspectionReport } from './types.ts';

const execFileAsync = promisify(execFile);

const MIN_SAFE_FREE_RAM_MB = 256;
const MIN_SAFE_FREE_DISK_GB = 0.5;
const MAX_SAFE_GPU_TEMP_C = 86;

let cachedProbe: { value: HardwareTelemetryReport; expiresAt: number } | null = null;

async function probeNvidiaGpu(): Promise<{
  gpuAvailable: boolean;
  gpuName: string | null;
  gpuVramTotalMb: number | null;
  gpuVramFreeMb: number | null;
  gpuTempC: number | null;
}> {
  try {
    const { stdout } = await execFileAsync(
      'nvidia-smi',
      [
        '--query-gpu=name,memory.total,memory.free,temperature.gpu',
        '--format=csv,noheader,nounits',
      ],
      { timeout: 2500 },
    );
    const firstLine = stdout.trim().split('\n')[0]?.trim();
    if (!firstLine) {
      return {
        gpuAvailable: false,
        gpuName: null,
        gpuVramTotalMb: null,
        gpuVramFreeMb: null,
        gpuTempC: null,
      };
    }
    const [name, totalStr, freeStr, tempStr] = firstLine.split(',').map((s) => s.trim());
    return {
      gpuAvailable: true,
      gpuName: name || 'NVIDIA GPU',
      gpuVramTotalMb: Number.isFinite(Number(totalStr)) ? Number(totalStr) : null,
      gpuVramFreeMb: Number.isFinite(Number(freeStr)) ? Number(freeStr) : null,
      gpuTempC: Number.isFinite(Number(tempStr)) ? Number(tempStr) : null,
    };
  } catch {
    return {
      gpuAvailable: false,
      gpuName: null,
      gpuVramTotalMb: null,
      gpuVramFreeMb: null,
      gpuTempC: null,
    };
  }
}

async function probePythonPackages(): Promise<{
  pythonVersion: string | null;
  pytorchAvailable: boolean;
  transformersAvailable: boolean;
  peftAvailable: boolean;
  datasetsAvailable: boolean;
}> {
  const probeScript = [
    'import json, sys, importlib.util',
    'mods = ["torch", "transformers", "peft", "datasets"]',
    'res = {"ver": sys.version.split()[0], "mods": {m: importlib.util.find_spec(m) is not None for m in mods}}',
    'print(json.dumps(res))',
  ].join('\n');

  try {
    const { stdout } = await execFileAsync('python3', ['-c', probeScript], {
      timeout: 3000,
    });
    const parsed = JSON.parse(stdout.trim()) as {
      ver?: string;
      mods?: Record<string, boolean>;
    };
    return {
      pythonVersion: parsed.ver || null,
      pytorchAvailable: Boolean(parsed.mods?.torch),
      transformersAvailable: Boolean(parsed.mods?.transformers),
      peftAvailable: Boolean(parsed.mods?.peft),
      datasetsAvailable: Boolean(parsed.mods?.datasets),
    };
  } catch {
    return {
      pythonVersion: null,
      pytorchAvailable: false,
      transformersAvailable: false,
      peftAvailable: false,
      datasetsAvailable: false,
    };
  }
}

async function probeOllama(): Promise<{ reachable: boolean; models: string[] }> {
  const baseUrl = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  if (!baseUrl) return { reachable: false, models: [] };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { reachable: false, models: [] };
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = Array.isArray(data.models)
      ? data.models.map((m) => String(m.name || '')).filter(Boolean)
      : [];
    return { reachable: true, models };
  } catch {
    return { reachable: false, models: [] };
  }
}

export function resolveTrainingDataRoot(): string {
  return path.resolve(process.env.VESPER_DATA_DIR || path.join(process.cwd(), 'data'));
}

export async function inspectHardwareTelemetry(
  options?: { forceRefresh?: boolean; skipExternalProbes?: boolean },
): Promise<HardwareTelemetryReport> {
  const now = Date.now();
  if (!options?.forceRefresh && cachedProbe && now < cachedProbe.expiresAt) {
    return cachedProbe.value;
  }

  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const ramTotalMb = Math.round(totalBytes / (1024 * 1024));
  const ramFreeMb = Math.round(freeBytes / (1024 * 1024));
  const ramUsedPct = totalBytes > 0 ? Math.round(((totalBytes - freeBytes) / totalBytes) * 100) : 0;

  let diskTotalGb = 0;
  let diskFreeGb = 0;
  try {
    const rootDir = resolveTrainingDataRoot();
    fs.mkdirSync(rootDir, { recursive: true });
    const stats = fs.statfsSync(rootDir);
    const bsize = Number(stats.bsize || 4096);
    diskTotalGb = Number(((Number(stats.blocks) * bsize) / (1024 ** 3)).toFixed(1));
    diskFreeGb = Number(((Number(stats.bavail) * bsize) / (1024 ** 3)).toFixed(1));
  } catch {
    diskTotalGb = 0;
    diskFreeGb = 0;
  }

  const cpus = os.cpus();
  const loadAvg1m = Number((os.loadavg()[0] ?? 0).toFixed(2));

  const [gpu, py, ollama] = options?.skipExternalProbes
    ? [
        {
          gpuAvailable: false,
          gpuName: null,
          gpuVramTotalMb: null,
          gpuVramFreeMb: null,
          gpuTempC: null,
        },
        {
          pythonVersion: null,
          pytorchAvailable: false,
          transformersAvailable: false,
          peftAvailable: false,
          datasetsAvailable: false,
        },
        { reachable: false, models: [] },
      ]
    : await Promise.all([probeNvidiaGpu(), probePythonPackages(), probeOllama()]);

  const safetyReasons: string[] = [];
  if (ramFreeMb < MIN_SAFE_FREE_RAM_MB) {
    safetyReasons.push(`Low free RAM (${ramFreeMb} MB < ${MIN_SAFE_FREE_RAM_MB} MB threshold).`);
  }
  if (diskFreeGb > 0 && diskFreeGb < MIN_SAFE_FREE_DISK_GB) {
    safetyReasons.push(`Low free storage (${diskFreeGb} GB < ${MIN_SAFE_FREE_DISK_GB} GB threshold).`);
  }
  if (gpu.gpuTempC !== null && gpu.gpuTempC >= MAX_SAFE_GPU_TEMP_C) {
    safetyReasons.push(`GPU temperature high (${gpu.gpuTempC}°C >= ${MAX_SAFE_GPU_TEMP_C}°C).`);
  }

  const report: HardwareTelemetryReport = {
    checkedAt: new Date().toISOString(),
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    cpuModel: cpus[0]?.model || 'CPU Host',
    cpuCores: Math.max(1, cpus.length),
    loadAvg1m,
    ramTotalMb,
    ramFreeMb,
    ramUsedPct,
    diskTotalGb,
    diskFreeGb,
    gpuAvailable: gpu.gpuAvailable,
    gpuName: gpu.gpuName,
    gpuVramTotalMb: gpu.gpuVramTotalMb,
    gpuVramFreeMb: gpu.gpuVramFreeMb,
    gpuTempC: gpu.gpuTempC,
    pythonVersion: py.pythonVersion,
    pytorchAvailable: py.pytorchAvailable,
    transformersAvailable: py.transformersAvailable,
    peftAvailable: py.peftAvailable,
    datasetsAvailable: py.datasetsAvailable,
    ollamaReachable: ollama.reachable,
    ollamaModels: ollama.models,
    safeToTrain: safetyReasons.length === 0,
    safetyReasons,
  };

  cachedProbe = { value: report, expiresAt: now + 15_000 };
  return report;
}

export function evaluateResourceSafety(
  hw: HardwareTelemetryReport,
  thresholds?: { minFreeRamMb?: number; minFreeDiskGb?: number; maxGpuTempC?: number },
): { safeToTrain: boolean; reasons: string[] } {
  const minRam = thresholds?.minFreeRamMb ?? MIN_SAFE_FREE_RAM_MB;
  const minDisk = thresholds?.minFreeDiskGb ?? MIN_SAFE_FREE_DISK_GB;
  const maxTemp = thresholds?.maxGpuTempC ?? MAX_SAFE_GPU_TEMP_C;

  const reasons: string[] = [];
  if (hw.ramFreeMb < minRam) {
    reasons.push(`Available RAM ${hw.ramFreeMb} MB is below ${minRam} MB safety floor.`);
  }
  if (hw.diskFreeGb > 0 && hw.diskFreeGb < minDisk) {
    reasons.push(`Available disk ${hw.diskFreeGb} GB is below ${minDisk} GB safety floor.`);
  }
  if (hw.gpuTempC !== null && hw.gpuTempC >= maxTemp) {
    reasons.push(`GPU temperature ${hw.gpuTempC}°C exceeded ${maxTemp}°C threshold.`);
  }
  return { safeToTrain: reasons.length === 0, reasons };
}

export function inspectVesperModels(
  hardware: HardwareTelemetryReport,
  activeAdapterVersion: string | null,
): ModelInspectionReport {
  const caps = getModelCapabilities(PRIMARY_MODEL);
  const loraScriptPath = path.resolve(process.cwd(), 'scripts', 'train_lora.py');
  const loraScriptExists = fs.existsSync(loraScriptPath);
  const fullLoraReady =
    loraScriptExists &&
    hardware.gpuAvailable &&
    hardware.pytorchAvailable &&
    hardware.transformersAvailable &&
    hardware.peftAvailable;

  return {
    primaryChatProvider: 'kestrel-native',
    primaryChatModel: activeAdapterVersion
      ? `vesper-adaptive-${activeAdapterVersion.replace(/^vesper-adapter-?/i, '')}`
      : 'vesper-adaptive-v1',
    primaryChatContextWindow: caps?.contextWindowTokens ?? 128_000,
    primaryChatWeightsTunable: true,
    primaryChatNote:
      '100% independent across normal chat, coding, Website Builder, Image Studio, and Video Studio (zero Gemini or external LLM API dependency). Live public internet pipeline (Wikipedia, MDN, StackOverflow, DuckDuckGo, News RSS) runs on every query when enabled.',
    activeAdapterVersion,
    trainableLocalTarget: fullLoraReady
      ? 'Qwen/Qwen2.5-0.5B-Instruct (PEFT LoRA)'
      : hardware.ollamaReachable && hardware.ollamaModels[0]
        ? `ollama:${hardware.ollamaModels[0]} + vesper-neural-adapter`
        : 'vesper-neural-ngram-retrieval-adapter',
    trainableMethod: fullLoraReady ? 'lora_peft_gpu' : 'cpu_statistical_neural_adapter',
    loraScriptReady: loraScriptExists,
    loraScriptPath,
  };
}
