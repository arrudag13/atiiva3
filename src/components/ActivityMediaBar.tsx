import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  X,
  Youtube,
} from 'lucide-react';
import type { MediaResourceItem } from '../types/index.ts';

export interface ActivityMediaBarProps {
  mediaResources?: MediaResourceItem[];
  links?: string;
  extraTexts?: Array<string | null | undefined>;
  requiresPrintableSheet?: boolean;
  onOpenPrintableSheet?: () => void;
  isStudent?: boolean;
  compact?: boolean;
  showHeading?: boolean;
  headingLabel?: string;
  contextTitle?: string;
  className?: string;
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{6,20}$/;

export function isSafeHttpUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractSafeYoutubeId(rawUrl: string, candidateId?: string): string | undefined {
  if (candidateId && YOUTUBE_ID_REGEX.test(candidateId.trim())) {
    return candidateId.trim();
  }
  if (!isSafeHttpUrl(rawUrl)) return undefined;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtu.be')) {
      const seg = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
      return YOUTUBE_ID_REGEX.test(seg) ? seg : undefined;
    }
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const vParam = parsed.searchParams.get('v') || '';
      if (YOUTUBE_ID_REGEX.test(vParam)) return vParam;
      const match = parsed.pathname.match(/\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{6,20})/i);
      if (match && YOUTUBE_ID_REGEX.test(match[1])) return match[1];
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function classifyMediaResource(
  rawUrl: string,
  explicitLabel?: string,
  explicitType?: MediaResourceItem['type'],
  explicitYoutubeId?: string
): MediaResourceItem | null {
  const cleanUrl = String(rawUrl || '').trim().replace(/[.,;:!?)\]]+$/, '');
  if (!isSafeHttpUrl(cleanUrl)) return null;

  let host = '';
  try {
    host = new URL(cleanUrl).hostname.toLowerCase();
  } catch {
    return null;
  }

  const youtubeId = extractSafeYoutubeId(cleanUrl, explicitYoutubeId);
  if (youtubeId || explicitType === 'youtube') {
    if (!youtubeId) {
      // Fall back to external link if claimed youtube but no valid video ID
      return {
        type: 'link',
        url: cleanUrl,
        label: explicitLabel?.trim() || 'Vídeo / Link Externo',
      };
    }
    return {
      type: 'youtube',
      url: cleanUrl,
      label: explicitLabel?.trim() || 'Vídeo YouTube',
      youtubeId,
    };
  }

  if (
    explicitType === 'drive' ||
    host.includes('drive.google.com') ||
    host.includes('docs.google.com') ||
    host.includes('slides.google.com') ||
    host.includes('sheets.google.com')
  ) {
    return {
      type: 'drive',
      url: cleanUrl,
      label: explicitLabel?.trim() || 'Anexo Google Drive',
    };
  }

  const readableHost = host.replace(/^www\./, '');
  return {
    type: 'link',
    url: cleanUrl,
    label: explicitLabel?.trim() || readableHost || 'Anexo Externo',
  };
}

export function extractNormalizedMediaResources(
  mediaResources?: MediaResourceItem[],
  links?: string,
  extraTexts?: Array<string | null | undefined>
): MediaResourceItem[] {
  const result: MediaResourceItem[] = [];
  const seenUrls = new Set<string>();

  const pushUnique = (item: MediaResourceItem | null) => {
    if (!item) return;
    const key = item.url.trim().toLowerCase();
    if (seenUrls.has(key)) return;
    seenUrls.add(key);
    result.push(item);
  };

  if (Array.isArray(mediaResources)) {
    for (const rawItem of mediaResources) {
      if (!rawItem?.url) continue;
      pushUnique(
        classifyMediaResource(rawItem.url, rawItem.label, rawItem.type, rawItem.youtubeId)
      );
    }
  }

  const textSources = [links, ...(extraTexts || [])]
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .join('\n');

  if (textSources) {
    const matches = textSources.match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
    for (const match of matches) {
      pushUnique(classifyMediaResource(match));
    }
  }

  return result;
}

export const ActivityMediaBar: React.FC<ActivityMediaBarProps> = ({
  mediaResources,
  links,
  extraTexts,
  requiresPrintableSheet = false,
  onOpenPrintableSheet,
  isStudent = false,
  compact = false,
  showHeading = false,
  headingLabel,
  contextTitle,
  className = '',
}) => {
  const [activeVideo, setActiveVideo] = useState<MediaResourceItem | null>(null);

  const normalizedMedia = useMemo(
    () => extractNormalizedMediaResources(mediaResources, links, extraTexts),
    [mediaResources, links, extraTexts]
  );

  const showPrintableButton = useMemo(() => {
    if (isStudent || typeof onOpenPrintableSheet !== 'function') return false;
    if (requiresPrintableSheet) return true;

    const combinedText = [links, ...(extraTexts || [])]
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .join(' ');
    const mentionsPdf = /\b(?:pdf|imprima|imprim[ií]vel|folha\s*a4|cartelas?|anexo\s*para\s*impress[ãa]o)\b/i.test(
      combinedText
    );
    const hasDirectPdfLink = normalizedMedia.some((m) => /\.pdf(?:\?|$)/i.test(m.url));
    return mentionsPdf && !hasDirectPdfLink;
  }, [isStudent, onOpenPrintableSheet, requiresPrintableSheet, links, extraTexts, normalizedMedia]);

  useEffect(() => {
    if (!activeVideo) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveVideo(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeVideo]);

  if (normalizedMedia.length === 0 && !showPrintableButton) {
    return null;
  }

  const chipPadding = compact
    ? 'px-2.5 py-1.5 text-[11px] min-h-[34px]'
    : 'px-3 py-2 text-xs min-h-[40px]';

  return (
    <>
      <div className={`space-y-1.5 ${className}`} onClick={(e) => e.stopPropagation()}>
        {showHeading && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
            {headingLabel ||
              `Mídia, Anexos & Folha Imprimível (${normalizedMedia.length + (showPrintableButton ? 1 : 0)})`}
          </span>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {normalizedMedia.map((media, idx) => {
            if (media.type === 'youtube' && media.youtubeId && YOUTUBE_ID_REGEX.test(media.youtubeId)) {
              return (
                <div key={`${media.url}-${idx}`} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveVideo(media);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold transition cursor-pointer ${chipPadding}`}
                    title={`Assistir "${media.label}" no player embutido`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current text-rose-600 shrink-0" />
                    <span className="truncate max-w-[180px]">
                      Assistir Vídeo{media.label && media.label !== 'Vídeo YouTube' ? ` · ${media.label}` : ''}
                    </span>
                  </button>
                  <a
                    href={media.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition ${chipPadding}`}
                    title="Abrir no YouTube em nova guia"
                    aria-label="Abrir no YouTube"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0 text-slate-500" />
                    <span className="hidden sm:inline">Abrir no YouTube</span>
                  </a>
                </div>
              );
            }

            const isDrive = media.type === 'drive';
            return (
              <a
                key={`${media.url}-${idx}`}
                href={media.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={`inline-flex items-center gap-1.5 rounded-lg border font-bold transition ${chipPadding} ${
                  isDrive
                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                    : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200'
                }`}
                title={media.url}
              >
                {isDrive ? (
                  <FolderOpen className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                ) : (
                  <Link2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                )}
                <span className="truncate max-w-[200px]">
                  Abrir Anexo / Drive
                  {media.label &&
                  media.label !== 'Anexo Google Drive' &&
                  media.label !== 'Anexo Externo'
                    ? ` · ${media.label}`
                    : ''}
                </span>
                <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
              </a>
            );
          })}

          {showPrintableButton && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenPrintableSheet?.();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold transition cursor-pointer ${chipPadding}`}
              title="Gerar Folha Imprimível A4 e Gabarito do Professor"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Gerar Folha Imprimível A4</span>
            </button>
          )}
        </div>
      </div>

      {/* Modal Centralizado 16:9 com Player YouTube Nocookie */}
      {activeVideo &&
        activeVideo.youtubeId &&
        YOUTUBE_ID_REGEX.test(activeVideo.youtubeId) &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs no-print"
            onClick={() => setActiveVideo(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`Player de vídeo: ${activeVideo.label}`}
          >
            <div
              className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                    <Youtube className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-extrabold font-['Outfit'] text-white truncate">
                      {activeVideo.label || 'Vídeo Pedagógico'}
                    </h4>
                    {contextTitle && (
                      <p className="text-[11px] text-slate-400 truncate">{contextTitle}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={activeVideo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition"
                  >
                    <span>Abrir no YouTube</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveVideo(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                    aria-label="Fechar player de vídeo"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-3 sm:p-4 bg-black">
                <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?rel=0`}
                    title={activeVideo.label || 'Vídeo YouTube'}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
