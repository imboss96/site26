import React from 'react';
import { Download, FileText } from 'lucide-react';
import { SupportMessageAttachment } from '../lib/customerSupportService';

const formatFileSize = (size: number) => {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

export const SupportMessageAttachments: React.FC<{ attachments: SupportMessageAttachment[] }> = ({ attachments }) => {
  if (attachments.length === 0) return null;

  return (
    <div className="mt-2 space-y-2">
      {attachments.map(attachment => (
        <div key={attachment.storage_path}>
          {attachment.url && attachment.mime_type.startsWith('image/') ? (
            <a href={attachment.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg">
              <img
                src={attachment.url}
                alt={attachment.file_name}
                loading="lazy"
                className="max-h-56 max-w-full rounded-lg object-contain"
              />
            </a>
          ) : attachment.url && attachment.mime_type.startsWith('video/') ? (
            <video
              controls
              preload="metadata"
              src={attachment.url}
              className="max-h-56 max-w-full rounded-lg"
            >
              Your browser does not support video playback.
            </video>
          ) : attachment.url ? (
            <a
              href={attachment.url}
              download={attachment.file_name}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-lg border border-current/15 bg-white/10 px-2.5 py-2 text-xs hover:bg-white/20"
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{attachment.file_name}</span>
              <span className="shrink-0 opacity-70">{formatFileSize(attachment.file_size)}</span>
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <p role="status" className="rounded-lg bg-slate-100 px-2.5 py-2 text-xs text-slate-600">
              {attachment.file_name}: {attachment.error || 'This attachment is currently unavailable.'}
            </p>
          )}
        </div>
      ))}
    </div>
  );
};
