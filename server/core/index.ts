/**
 * Vesper Core — Unified Facade & Registry Bootstrap
 *
 * Registers every Core module into vesperExtensionRegistry so health checks,
 * diagnostics, and future extensions (e.g., Vesper CIL Pro) attach through
 * one clean contract without specialist-agent orchestration inside Core.
 */

import {
  VESPER_CORE_VERSION,
  getRegisteredExtensionsManifest,
  vesperExtensionRegistry,
} from './contracts.ts';
import { codingIntelligenceModule } from './codingIntelligence.ts';
import { databaseAdapter, databaseAdapterModule } from './databaseAdapter.ts';
import { intentEngineModule } from './intentEngine.ts';
import { learningEngineModule } from './learningEngine.ts';
import { memoryLayersModule } from './memoryLayers.ts';
import { listRegisteredModels, modelRegistryModule } from './modelRegistry.ts';
import { observability, observabilityModule } from './observability.ts';
import { reasoningEngineModule } from './reasoningEngine.ts';
import { taskPlannerModule } from './taskPlanner.ts';

let bootstrapped = false;

export function ensureVesperCoreBootstrapped(): void {
  if (bootstrapped) return;
  bootstrapped = true;
  vesperExtensionRegistry.register(intentEngineModule);
  vesperExtensionRegistry.register(reasoningEngineModule);
  vesperExtensionRegistry.register(memoryLayersModule);
  vesperExtensionRegistry.register(learningEngineModule);
  vesperExtensionRegistry.register(modelRegistryModule);
  vesperExtensionRegistry.register(codingIntelligenceModule);
  vesperExtensionRegistry.register(databaseAdapterModule);
  vesperExtensionRegistry.register(observabilityModule);
  vesperExtensionRegistry.register(taskPlannerModule);
}

ensureVesperCoreBootstrapped();

export async function getVesperArchitectureSnapshot() {
  ensureVesperCoreBootstrapped();
  const [moduleHealth, dbDiagnostics] = await Promise.all([
    vesperExtensionRegistry.checkAllHealth(),
    databaseAdapter.getDiagnostics(),
  ]);

  return {
    coreVersion: VESPER_CORE_VERSION,
    capturedAt: new Date().toISOString(),
    modules: moduleHealth,
    extensions: getRegisteredExtensionsManifest(),
    modelRegistry: listRegisteredModels().map((m) => ({
      id: m.id,
      provider: m.provider,
      displayName: m.displayName,
      tier: m.tier,
      capabilities: m.capabilities,
      limitations: m.limitations,
    })),
    database: dbDiagnostics,
    observability: observability.getSnapshot(),
  };
}

export * from './contracts.ts';
export * from './intentEngine.ts';
export * from './reasoningEngine.ts';
export * from './memoryLayers.ts';
export * from './learningEngine.ts';
export * from './modelRegistry.ts';
export * from './codingIntelligence.ts';
export * from './databaseAdapter.ts';
export * from './observability.ts';
export * from './taskPlanner.ts';
