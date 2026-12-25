/**
 * Vesper Core Extension Contracts (Phase 11 — Modular Extensibility)
 *
 * Keeps Vesper Core decoupled and plugin-ready so future extensions (e.g., Vesper CIL Pro)
 * can attach cleanly through standardized interfaces without rewriting Core.
 * Deliberately excludes specialist-agent orchestration from Core.
 */

export type VesperModuleCategory =
  | 'reasoning'
  | 'knowledge'
  | 'memory'
  | 'learning'
  | 'model_registry'
  | 'coding'
  | 'website'
  | 'database'
  | 'observability'
  | 'security'
  | 'extension';

export interface VesperModuleHealth {
  ok: boolean;
  status: 'healthy' | 'degraded' | 'unavailable';
  detail: string;
  checkedAt: string;
}

export interface VesperCoreModule {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly category: VesperModuleCategory;
  readonly capabilities: readonly string[];
  getHealth: () => Promise<VesperModuleHealth> | VesperModuleHealth;
}

export interface VesperExtensionDescriptor {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly apiContractVersion: '1.0';
  readonly description: string;
  readonly enabled: boolean;
  readonly hooks: readonly string[];
}

export interface VesperExtensionRegistry {
  register(module: VesperCoreModule): void;
  get(id: string): VesperCoreModule | undefined;
  list(): VesperCoreModule[];
  checkAllHealth(): Promise<Array<{ id: string; name: string; version: string; category: VesperModuleCategory; health: VesperModuleHealth }>>;
}

class DefaultExtensionRegistry implements VesperExtensionRegistry {
  private readonly modules = new Map<string, VesperCoreModule>();

  register(module: VesperCoreModule): void {
    this.modules.set(module.id, module);
  }

  get(id: string): VesperCoreModule | undefined {
    return this.modules.get(id);
  }

  list(): VesperCoreModule[] {
    return Array.from(this.modules.values());
  }

  async checkAllHealth() {
    const entries = this.list();
    return Promise.all(
      entries.map(async (mod) => {
        try {
          const health = await mod.getHealth();
          return {
            id: mod.id,
            name: mod.name,
            version: mod.version,
            category: mod.category,
            health,
          };
        } catch (err) {
          return {
            id: mod.id,
            name: mod.name,
            version: mod.version,
            category: mod.category,
            health: {
              ok: false,
              status: 'unavailable' as const,
              detail: err instanceof Error ? err.message : 'Health check threw an error.',
              checkedAt: new Date().toISOString(),
            },
          };
        }
      }),
    );
  }
}

export const VESPER_CORE_VERSION = '2.0.0-core';
export const vesperExtensionRegistry: VesperExtensionRegistry = new DefaultExtensionRegistry();

export function getRegisteredExtensionsManifest(): VesperExtensionDescriptor[] {
  return vesperExtensionRegistry.list().map((mod) => ({
    id: mod.id,
    name: mod.name,
    version: mod.version,
    apiContractVersion: '1.0',
    description: `${mod.category} module (${mod.capabilities.join(', ')})`,
    enabled: true,
    hooks: [...mod.capabilities],
  }));
}
