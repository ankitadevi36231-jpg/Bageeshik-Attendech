import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  isSubmitting?: boolean;
  tone?: 'primary' | 'danger';
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'বাতিল করুন',
  isSubmitting = false,
  tone = 'primary',
  children,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isSubmitting, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      onClick={() => {
        if (!isSubmitting) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="w-full max-w-md bg-white rounded-[28px] border border-teal-100 shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="confirm-dialog-title" className="text-lg font-bold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            aria-label="ডায়ালগ বন্ধ করুন"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-[#F4F6F8] transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {description && (
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">{description}</p>
        )}

        {children && <div className="mt-4">{children}</div>}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="px-5 py-2.5 min-h-[42px] text-sm font-semibold text-slate-700 bg-[#F4F6F8] hover:bg-slate-200 rounded-full transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className={`px-6 py-2.5 min-h-[42px] text-sm font-semibold text-white rounded-full transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#12AEB5] hover:bg-[#0E969D] shadow-sm shadow-[#12AEB5]/20'
            }`}
          >
            {isSubmitting ? 'সংরক্ষণ হচ্ছে...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
