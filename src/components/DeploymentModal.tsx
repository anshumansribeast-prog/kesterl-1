import { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Globe, Server, Terminal, X } from 'lucide-react';
import {
  ENV_EXAMPLE_CONTENT,
  NETLIFY_CONFIG_CONTENT,
  VERCEL_CONFIG_CONTENT,
  downloadDeploymentConfigs,
} from '../utils/deploymentExport';

interface DeploymentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type DeployTab = 'vercel' | 'netlify' | 'env';

export function DeploymentModal({ isOpen, onClose }: DeploymentModalProps) {
  const [activeTab, setActiveTab] = useState<DeployTab>('vercel');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kestrel Deployment Center"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E6E3DA] bg-[#FFFFFF] shadow-2xl dark:border-[#3A3832] dark:bg-[#21201D]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E3DA] px-6 py-4 dark:border-[#3A3832]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D97757]/15 text-[#D97757]">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#1A1918] dark:text-[#F0EEE6]">
                Kestrel Deployment Center
              </h2>
              <p className="text-xs text-[#6E6B63] dark:text-[#A39F95]">
                Publish your autonomous AI assistant and web studio to Vercel or Netlify in minutes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close deployment center"
            className="rounded-lg p-1.5 text-[#6E6B63] hover:bg-[#F3F1EA] dark:text-[#A39F95] dark:hover:bg-[#3A3832]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex border-b border-[#E6E3DA] bg-[#FAF9F5] px-6 py-2.5 dark:border-[#3A3832] dark:bg-[#1A1917]">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('vercel')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'vercel'
                  ? 'bg-[#1A1918] text-white dark:bg-[#F0EEE6] dark:text-[#1A1918]'
                  : 'text-[#6E6B63] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:text-[#F0EEE6]'
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              <span>Vercel Deployment</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('netlify')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'netlify'
                  ? 'bg-[#1A1918] text-white dark:bg-[#F0EEE6] dark:text-[#1A1918]'
                  : 'text-[#6E6B63] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:text-[#F0EEE6]'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>Netlify Deployment</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('env')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'env'
                  ? 'bg-[#1A1918] text-white dark:bg-[#F0EEE6] dark:text-[#1A1918]'
                  : 'text-[#6E6B63] hover:text-[#1A1918] dark:text-[#A39F95] dark:hover:text-[#F0EEE6]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Environment &amp; Secrets</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm text-[#1A1918] dark:text-[#F0EEE6]">
          {activeTab === 'vercel' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display font-semibold text-base mb-1">Deploying to Vercel</h3>
                <p className="text-xs text-[#6E6B63] dark:text-[#A39F95] leading-relaxed">
                  Vercel natively supports Node.js backend routes and Vite React single-page applications. Follow these steps to publish your instance:
                </p>
              </div>

              <ol className="list-decimal list-inside space-y-2 text-xs leading-relaxed text-[#6E6B63] dark:text-[#A39F95]">
                <li>Push your repository to GitHub, GitLab, or Bitbucket.</li>
                <li>Import the project into your <a href="https://vercel.com" target="_blank" rel="noopener noreferrer" className="text-[#D97757] underline inline-flex items-center gap-0.5">Vercel Dashboard <ExternalLink className="h-2.5 w-2.5" /></a>.</li>
                <li>Ensure the Build Command is set to <code className="font-mono bg-[#FAF9F5] dark:bg-[#292824] px-1 py-0.5 rounded">npm run build</code> and Output Directory is <code className="font-mono bg-[#FAF9F5] dark:bg-[#292824] px-1 py-0.5 rounded">dist</code>.</li>
                <li>Add your production environment variables (e.g., <code className="font-mono bg-[#FAF9F5] dark:bg-[#292824] px-1 py-0.5 rounded">GEMINI_API_KEY</code>) in Project Settings → Environment Variables.</li>
              </ol>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-xs text-[#6E6B63] dark:text-[#A39F95]">vercel.json configuration</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(VERCEL_CONFIG_CONTENT, 'vercel')}
                    className="inline-flex items-center gap-1 rounded bg-[#FAF9F5] dark:bg-[#292824] px-2 py-1 text-[11px] font-medium hover:text-[#D97757]"
                  >
                    {copiedKey === 'vercel' ? <Check className="h-3 w-3 text-[#D97757]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedKey === 'vercel' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl bg-[#1A1917] p-3.5 font-mono text-xs text-[#F0EEE6] leading-relaxed">
                  {VERCEL_CONFIG_CONTENT}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'netlify' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display font-semibold text-base mb-1">Deploying to Netlify</h3>
                <p className="text-xs text-[#6E6B63] dark:text-[#A39F95] leading-relaxed">
                  Netlify provides continuous deployment and serverless function support for static sites and full-stack APIs.
                </p>
              </div>

              <ol className="list-decimal list-inside space-y-2 text-xs leading-relaxed text-[#6E6B63] dark:text-[#A39F95]">
                <li>Connect your Git repository to <a href="https://netlify.com" target="_blank" rel="noopener noreferrer" className="text-[#D97757] underline inline-flex items-center gap-0.5">Netlify <ExternalLink className="h-2.5 w-2.5" /></a>.</li>
                <li>Netlify will automatically detect <code className="font-mono bg-[#FAF9F5] dark:bg-[#292824] px-1 py-0.5 rounded">netlify.toml</code> in your project root.</li>
                <li>Set build command: <code className="font-mono bg-[#FAF9F5] dark:bg-[#292824] px-1 py-0.5 rounded">npm run build</code> and publish directory: <code className="font-mono bg-[#FAF9F5] dark:bg-[#292824] px-1 py-0.5 rounded">dist</code>.</li>
                <li>Configure your environment variables in Site settings → Environment variables.</li>
              </ol>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-xs text-[#6E6B63] dark:text-[#A39F95]">netlify.toml configuration</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(NETLIFY_CONFIG_CONTENT, 'netlify')}
                    className="inline-flex items-center gap-1 rounded bg-[#FAF9F5] dark:bg-[#292824] px-2 py-1 text-[11px] font-medium hover:text-[#D97757]"
                  >
                    {copiedKey === 'netlify' ? <Check className="h-3 w-3 text-[#D97757]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedKey === 'netlify' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl bg-[#1A1917] p-3.5 font-mono text-xs text-[#F0EEE6] leading-relaxed">
                  {NETLIFY_CONFIG_CONTENT}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'env' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display font-semibold text-base mb-1">Production Environment Variables</h3>
                <p className="text-xs text-[#6E6B63] dark:text-[#A39F95] leading-relaxed">
                  Make sure to configure these secrets in your hosting provider's dashboard before your first production deployment.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-xs text-[#6E6B63] dark:text-[#A39F95]">.env.production.example</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(ENV_EXAMPLE_CONTENT, 'env')}
                    className="inline-flex items-center gap-1 rounded bg-[#FAF9F5] dark:bg-[#292824] px-2 py-1 text-[11px] font-medium hover:text-[#D97757]"
                  >
                    {copiedKey === 'env' ? <Check className="h-3 w-3 text-[#D97757]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedKey === 'env' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl bg-[#1A1917] p-3.5 font-mono text-xs text-[#F0EEE6] leading-relaxed">
                  {ENV_EXAMPLE_CONTENT}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E3DA] bg-[#FAF9F5] px-6 py-4 dark:border-[#3A3832] dark:bg-[#1A1917]">
          <span className="text-xs text-[#6E6B63] dark:text-[#A39F95]">
            Download configuration files to drop straight into your git repository.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadDeploymentConfigs}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97757] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#C66242]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Deployment Configs</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E6E3DA] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#1A1918] transition-colors hover:bg-[#F3F1EA] dark:border-[#3A3832] dark:bg-[#292824] dark:text-[#F0EEE6]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
