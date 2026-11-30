import React, { useState } from 'react';
import { ExternalLink, Image as ImageIcon, Video } from 'lucide-react';
import { parseVideoUrl } from '../utils/media.ts';

interface QuestionMediaDisplayProps {
  imageUrl?: string;
  imageCaption?: string;
  videoUrl?: string;
  videoCaption?: string;
  variant?: 'teacher' | 'student' | 'print';
  uppercaseMode?: boolean;
}

export const QuestionMediaDisplay: React.FC<QuestionMediaDisplayProps> = ({
  imageUrl,
  imageCaption,
  videoUrl,
  videoCaption,
  variant = 'teacher',
  uppercaseMode = false,
}) => {
  const [imgError, setImgError] = useState(false);

  const cleanImageUrl = (imageUrl || '').trim();
  const cleanVideoUrl = (videoUrl || '').trim();

  if (!cleanImageUrl && !cleanVideoUrl) return null;

  const parsedVideo = cleanVideoUrl ? parseVideoUrl(cleanVideoUrl) : null;
  const textCaseClass = uppercaseMode ? 'uppercase' : '';

  return (
    <div className="mt-3 space-y-3">
      {/* Immagine allegata alla domanda */}
      {cleanImageUrl && (
        <figure className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
          {!imgError ? (
            <img
              src={cleanImageUrl}
              alt={imageCaption?.trim() || 'Immagine allegata al quesito'}
              onError={() => setImgError(true)}
              className={`mx-auto w-full rounded-md bg-white object-contain ${
                variant === 'print' ? 'max-h-56' : 'max-h-72'
              }`}
            />
          ) : (
            <div className="flex items-center gap-2 rounded-md border border-dashed border-slate-300 bg-white px-3 py-3 text-xs text-slate-600">
              <ImageIcon className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="truncate">
                Immagine non caricabile direttamente ({cleanImageUrl})
              </span>
            </div>
          )}

          {imageCaption?.trim() && (
            <figcaption
              className={`mt-2 text-center text-xs text-slate-600 ${textCaseClass}`}
            >
              {imageCaption.trim()}
            </figcaption>
          )}
        </figure>
      )}

      {/* Video allegato alla domanda */}
      {cleanVideoUrl && (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
          {variant === 'print' ? (
            <div className="space-y-1 text-xs text-slate-700">
              <div className={`font-semibold ${textCaseClass}`}>
                Video allegato alla domanda
                {videoCaption?.trim() ? `: ${videoCaption.trim()}` : ''}
              </div>
              {!cleanVideoUrl.startsWith('data:video/') ? (
                <div className="font-mono text-[11px] break-all text-slate-600 normal-case">
                  {cleanVideoUrl}
                </div>
              ) : (
                <div className="text-[11px] text-slate-600">
                  Clip video disponibile nella versione digitale interattiva.
                </div>
              )}
            </div>
          ) : parsedVideo?.kind === 'youtube' || parsedVideo?.kind === 'vimeo' ? (
            <div className="space-y-2">
              <div className="aspect-video w-full overflow-hidden rounded-md bg-slate-900">
                <iframe
                  src={parsedVideo.embedUrl}
                  title={videoCaption?.trim() || 'Video didattico allegato alla domanda'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span className={`font-medium ${textCaseClass}`}>
                  {videoCaption?.trim() || 'Video didattico di supporto'}
                </span>
                <a
                  href={parsedVideo.watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline normal-case"
                >
                  <span>Apri video</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : parsedVideo?.kind === 'video_file' ? (
            <div className="space-y-2">
              <video
                src={parsedVideo.src}
                controls
                playsInline
                preload="metadata"
                className="max-h-80 w-full rounded-md bg-slate-950"
              />
              {videoCaption?.trim() && (
                <div className={`text-xs font-medium text-slate-600 ${textCaseClass}`}>
                  {videoCaption.trim()}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Video className="h-4 w-4 shrink-0 text-blue-700" />
                <div className="min-w-0">
                  <div className={`font-semibold text-slate-800 ${textCaseClass}`}>
                    {videoCaption?.trim() || 'Video collegato alla domanda'}
                  </div>
                  <div className="truncate font-mono text-[11px] text-slate-500 normal-case">
                    {cleanVideoUrl}
                  </div>
                </div>
              </div>
              <a
                href={parsedVideo?.watchUrl || cleanVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0 normal-case"
              >
                <span>Guarda video</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
