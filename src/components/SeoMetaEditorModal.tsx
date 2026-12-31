import { useEffect, useState } from 'react';
import { Check, Globe, Image as ImageIcon, Sparkles, X } from 'lucide-react';
import { extractSeoMetaTags, injectSeoMetaTags, type SeoMetaTags } from '../utils/seoMetaInjector';

interface SeoMetaEditorModalProps {
  isOpen: boolean;
  htmlContent: string;
  onClose: () => void;
  onSave: (updatedHtml: string) => void;
}

export function SeoMetaEditorModal({
  isOpen,
  htmlContent,
  onClose,
  onSave,
}: SeoMetaEditorModalProps) {
  const [tags, setTags] = useState<SeoMetaTags>({
    title: '',
    description: '',
    ogImage: '',
    author: '',
    twitterCard: 'summary_large_image',
  });
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isOpen && htmlContent) {
      setTags(extractSeoMetaTags(htmlContent));
      setSavedNotice(false);
    }
  }, [isOpen, htmlContent]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = injectSeoMetaTags(htmlContent, tags);
    onSave(updated);
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 900);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SEO & OpenGraph Meta Editor"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 lg:backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#D8E0EE] bg-[#FFFFFF] shadow-2xl dark:border-[#252D40] dark:bg-[#111522]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D8E0EE] px-6 py-4 dark:border-[#252D40]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#8B5CF6]/15 text-[#8B5CF6]">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                SEO &amp; OpenGraph Meta Editor
              </h2>
              <p className="text-xs text-[#526079] dark:text-[#929AAF]">
                Customize page titles, descriptions, and social preview cards for search engines and social sharing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close SEO editor"
            className="rounded-lg p-1.5 text-[#526079] hover:bg-[#EEF2F9] dark:text-[#929AAF] dark:hover:bg-[#252D40]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
              Page Title <span className="font-normal text-[#526079]">(Recommended: 50–60 chars)</span>
            </label>
            <input
              type="text"
              required
              value={tags.title}
              onChange={(e) => setTags({ ...tags, title: e.target.value })}
              className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
              Meta Description <span className="font-normal text-[#526079]">(Recommended: 150–160 chars)</span>
            </label>
            <textarea
              rows={3}
              required
              value={tags.description}
              onChange={(e) => setTags({ ...tags, description: e.target.value })}
              className="w-full resize-none rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
              OpenGraph Preview Image URL (<code className="font-mono text-xs">og:image</code>)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                required
                value={tags.ogImage}
                onChange={(e) => setTags({ ...tags, ogImage: e.target.value })}
                className="flex-1 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                Author Meta
              </label>
              <input
                type="text"
                value={tags.author}
                onChange={(e) => setTags({ ...tags, author: e.target.value })}
                className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#F5F7FF]">
                Twitter Card Type
              </label>
              <select
                value={tags.twitterCard}
                onChange={(e) => setTags({ ...tags, twitterCard: e.target.value as 'summary' | 'summary_large_image' })}
                className="w-full rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#252D40] dark:bg-[#090B12] dark:text-[#F5F7FF]"
              >
                <option value="summary_large_image">Summary Large Image</option>
                <option value="summary">Summary Card</option>
              </select>
            </div>
          </div>

          {/* Social Share Preview Card */}
          <div className="mt-4 rounded-xl border border-[#D8E0EE] bg-[#F6F8FC] p-3.5 dark:border-[#252D40] dark:bg-[#090B12]">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#526079] uppercase dark:text-[#929AAF]">
              <Sparkles className="h-3 w-3 text-[#8B5CF6]" />
              <span>Social Share Card Preview</span>
            </div>
            <div className="overflow-hidden rounded-lg border border-[#D8E0EE] bg-white dark:border-[#252D40] dark:bg-[#101525]">
              {tags.ogImage && (
                <div className="aspect-video w-full overflow-hidden bg-black/10">
                  <img src={tags.ogImage} alt="Preview" className="h-full w-full object-cover" />
                </div>
              )}
              <div className="p-3">
                <div className="font-display font-semibold text-xs text-[#0F172A] dark:text-[#F5F7FF] truncate">
                  {tags.title || 'Page Title'}
                </div>
                <div className="mt-1 text-[11px] text-[#526079] dark:text-[#929AAF] line-clamp-2">
                  {tags.description || 'Page meta description preview...'}
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#D8E0EE] dark:border-[#252D40]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#D8E0EE] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#EEF2F9] dark:border-[#252D40] dark:bg-[#101525] dark:text-[#F5F7FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7C3AED]"
            >
              {savedNotice ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Updated!</span>
                </>
              ) : (
                <span>Apply Meta Tags</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
