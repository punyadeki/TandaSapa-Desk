import React, { useMemo, useState } from 'react';
import { Copy, Download, FileUp } from 'lucide-react';
import { Project } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Field';
import { useFeedback } from '../../components/ui/Feedback';
import { exportProjectsToCSV, parseSpreadsheetText } from '../../utils/formatters';
import { isoToday } from '../../utils/status';

interface ImportExportModalProps {
  open: boolean;
  onClose: () => void;
  projects: Project[];
  onImport: (projects: Partial<Project>[]) => void;
}

function parse(text: string): Partial<Project>[] {
  const t = text.trim();
  if (!t) return [];
  if (t.startsWith('[') || t.startsWith('{')) {
    const data = JSON.parse(t);
    return Array.isArray(data) ? data : Array.isArray(data.projects) ? data.projects : [data];
  }
  return parseSpreadsheetText(t);
}

export const ImportExportModal: React.FC<ImportExportModalProps> = ({ open, onClose, projects, onImport }) => {
  const { toast, confirm } = useFeedback();
  const [text, setText] = useState('');

  const preview = useMemo(() => {
    try {
      return { rows: parse(text), error: '' };
    } catch (e: any) {
      return { rows: [] as Partial<Project>[], error: e?.message || 'Format tidak dikenali' };
    }
  }, [text]);

  const download = (content: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };
  const date = isoToday();

  const runImport = async () => {
    if (!preview.rows.length) return;
    const ok = await confirm({
      title: `Import ${preview.rows.length} project?`,
      message: 'Project baru ditambahkan (data lama tidak ditimpa) dan langsung tersimpan ke Firestore.',
      confirmLabel: 'Import'
    });
    if (!ok) return;
    onImport(preview.rows);
    toast(`${preview.rows.length} project diimport`);
    setText('');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Import" accent="& export" description="Pindahkan data project dari / ke Google Sheets, Excel, atau file backup.">
      <div className="space-y-8">
        <section>
          <p className="eyebrow mb-3">Export · {projects.length} project</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={Download} onClick={() => download(exportProjectsToCSV(projects), `tandasapa-project-${date}.csv`, 'text/csv;charset=utf-8')}>
              CSV untuk Google Sheets
            </Button>
            <Button
              icon={Copy}
              onClick={async () => {
                await navigator.clipboard.writeText(exportProjectsToCSV(projects));
                toast('CSV tersalin — tempel di sel A1 Google Sheets');
              }}
            >
              Salin CSV
            </Button>
            <Button icon={Download} onClick={() => download(JSON.stringify(projects, null, 2), `tandasapa-project-${date}.json`, 'application/json')}>
              JSON
            </Button>
          </div>
        </section>

        <section>
          <p className="eyebrow mb-3">Import</p>
          <label className="mb-3 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 px-4 py-6 text-sm text-zinc-500 transition-colors hover:border-zinc-500 hover:text-zinc-900">
            <FileUp className="h-4 w-4" />
            Pilih file .csv, .tsv atau .json
            <input
              type="file"
              accept=".csv,.tsv,.txt,.json"
              className="sr-only"
              onChange={e => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setText(String(reader.result || ''));
                reader.readAsText(file);
              }}
            />
          </label>
          <Textarea rows={6} value={text} onChange={e => setText(e.target.value)} placeholder="…atau tempel isi sheet / JSON di sini" className="font-mono text-xs" />
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className={`text-xs ${preview.error ? 'text-rose-600' : 'text-zinc-500'}`}>
              {preview.error ? preview.error : text.trim() ? `${preview.rows.length} baris terbaca${preview.rows[0]?.client ? ` · mis. ${preview.rows[0].client}` : ''}` : 'Kolom mengikuti format export CSV di atas.'}
            </p>
            <Button variant="primary" disabled={!preview.rows.length} onClick={runImport}>
              Import {preview.rows.length || ''}
            </Button>
          </div>
        </section>
      </div>
    </Modal>
  );
};
