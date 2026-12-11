import React from 'react';
import { MatchRecord } from '../lib/sheetsApi';
import { FileSpreadsheet, X } from 'lucide-react';

interface SaveConfirmModalProps {
  isOpen: boolean;
  record: MatchRecord | null;
  spreadsheetTitle: string;
  sheetTabName: string;
  isSaving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const SaveConfirmModal: React.FC<SaveConfirmModalProps> = ({
  isOpen,
  record,
  spreadsheetTitle,
  sheetTabName,
  isSaving,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen || !record) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-save-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 id="confirm-save-title" className="font-display text-lg font-semibold text-slate-900">
                Save match result to Google Sheets?
              </h2>
              <p className="text-sm text-slate-500">
                This will append a new row to your connected spreadsheet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 border-t border-b border-slate-200 py-4">
          <div className="grid grid-cols-2 gap-y-2.5 text-sm">
            <span className="text-slate-500">Spreadsheet</span>
            <span className="font-medium text-slate-900 truncate">{spreadsheetTitle}</span>

            <span className="text-slate-500">Worksheet Tab</span>
            <span className="font-mono text-xs font-medium text-slate-800">{sheetTabName}</span>

            <span className="text-slate-500">Player X</span>
            <span className="font-medium text-blue-700">{record.playerX}</span>

            <span className="text-slate-500">Player O</span>
            <span className="font-medium text-amber-700">{record.playerO}</span>

            <span className="text-slate-500">Outcome</span>
            <span className="font-semibold text-slate-900">{record.outcome}</span>

            <span className="text-slate-500">Moves &amp; Time</span>
            <span className="font-mono text-xs tabular-nums text-slate-700">
              {record.movesCount} moves · {record.timestamp}
            </span>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSaving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-emerald-600 whitespace-nowrap shrink-0"
          >
            {isSaving ? 'Saving Row...' : 'Confirm & Save'}
          </button>
        </div>
      </div>
    </div>
  );
};
