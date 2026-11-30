import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSearch,
  Search,
} from 'lucide-react';
import { FileTypeIcon } from '../components/FileTypeIcon';
import {
  AppPage,
  FileCategory,
  RecoverableFileType,
  RecoveredFileEntry,
  RecoveryStatus,
} from '../types/recovery';
import { formatBytes, formatHexOffset } from '../utils/formatters';

interface ScanResultsPageProps {
  results: RecoveredFileEntry[];
  sourceName: string;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onClearSelection: () => void;
  onPreviewFile: (entry: RecoveredFileEntry) => void;
  onRequestRecover: (entries: RecoveredFileEntry[]) => void;
  onNavigate: (page: AppPage) => void;
}

type CategoryFilter = 'all' | FileCategory;
type StatusFilter = 'all' | RecoveryStatus;
type TypeFilter = 'all' | RecoverableFileType;

export function ScanResultsPage({
  results,
  sourceName,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onPreviewFile,
  onRequestRecover,
  onNavigate,
}: ScanResultsPageProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const reconstructedTotal = useMemo(
    () => results.filter((r) => r.status === 'reconstructed').length,
    [results]
  );
  const detectedOnlyTotal = results.length - reconstructedTotal;

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return results.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.originalName || ''} ${item.type} ${item.validationStatus} ${item.confidence} ${formatHexOffset(
          item.startOffset
        )}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [results, categoryFilter, typeFilter, statusFilter, searchQuery]);

  const filteredIds = useMemo(() => filteredResults.map((r) => r.id), [filteredResults]);
  const allFilteredSelected =
    filteredIds.length > 0 && filteredIds.every((id) => selectedIds.has(id));

  const selectedEntries = useMemo(
    () => results.filter((r) => selectedIds.has(r.id)),
    [results, selectedIds]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: results.length,
      images: 0,
      documents: 0,
      archives: 0,
      other: 0,
    };
    for (const r of results) {
      counts[r.category] = (counts[r.category] || 0) + 1;
    }
    return counts;
  }, [results]);

  if (results.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-12 text-center">
        <FileSearch className="mx-auto h-10 w-10 text-slate-600" aria-hidden="true" />
        <h1 className="mt-4 font-display text-xl font-semibold text-white">
          No Scan Results Available
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Run a signature scan on a disk image (.img, .dd, .raw) or accessible USB files to inspect
          detected and reconstructed items.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('start-recovery')}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500"
        >
          Start New Recovery
        </button>
      </div>
    );
  }

  const categoryTabs: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: `All files (${categoryCounts.all})` },
    { id: 'images', label: `Images (${categoryCounts.images})` },
    { id: 'documents', label: `Documents (${categoryCounts.documents})` },
    { id: 'archives', label: `Archives (${categoryCounts.archives})` },
    { id: 'other', label: `Other files (${categoryCounts.other})` },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Scan Results</h1>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            Source: <span className="font-mono text-slate-200">{sourceName}</span>
            <span className="mx-2 text-slate-600">·</span>
            <span>{results.length} detected</span>
            <span className="mx-2 text-slate-600">·</span>
            <span className="text-emerald-400">{reconstructedTotal} reconstructed</span>
            <span className="mx-2 text-slate-600">·</span>
            <span className="text-amber-400">{detectedOnlyTotal} partial / detected only</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              allFilteredSelected ? onClearSelection() : onSelectAll(filteredIds)
            }
            className="rounded-lg border border-slate-700 bg-[#0C1424] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            {allFilteredSelected ? 'Deselect All' : `Select All (${filteredIds.length})`}
          </button>

          <button
            type="button"
            disabled={selectedEntries.length === 0}
            onClick={() => onRequestRecover(selectedEntries)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Recover Selected ({selectedEntries.length})
          </button>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#0C1424] p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#060B14] p-1">
          {categoryTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                categoryFilter === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            aria-label="Filter by file type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            className="rounded-lg border border-slate-700 bg-[#060B14] px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="all">All File Types</option>
            <option value="JPG">JPG</option>
            <option value="PNG">PNG</option>
            <option value="PDF">PDF</option>
            <option value="DOCX">DOCX</option>
            <option value="ZIP">ZIP</option>
            <option value="TXT">TXT</option>
          </select>

          <select
            aria-label="Filter by recovery status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-lg border border-slate-700 bg-[#060B14] px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="reconstructed">Reconstructed Only</option>
            <option value="detected_only">Detected Only / Candidates</option>
          </select>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, type, offset..."
              className="w-full rounded-lg border border-slate-700 bg-[#060B14] py-2 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none sm:w-56"
            />
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0C1424]">
        {filteredResults.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No detected files match the current filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#080F1D] text-slate-400">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all filtered files"
                      checked={allFilteredSelected}
                      onChange={() =>
                        allFilteredSelected ? onClearSelection() : onSelectAll(filteredIds)
                      }
                      className="h-4 w-4 rounded border-slate-600 bg-[#060B14] text-blue-600 focus:ring-cyan-500"
                    />
                  </th>
                  <th className="px-4 py-3 font-medium">File Name</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium text-right">Est. Size</th>
                  <th className="px-4 py-3 font-medium">Start / End Offset</th>
                  <th className="px-4 py-3 font-medium">Validation &amp; Confidence</th>
                  <th className="px-4 py-3 font-medium">Preview</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredResults.map((entry) => {
                  const isChecked = selectedIds.has(entry.id);
                  return (
                    <tr
                      key={entry.id}
                      className={`transition-colors ${
                        isChecked ? 'bg-blue-950/30' : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${entry.name}`}
                          checked={isChecked}
                          onChange={() => onToggleSelect(entry.id)}
                          className="h-4 w-4 rounded border-slate-600 bg-[#060B14] text-blue-600 focus:ring-cyan-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <FileTypeIcon type={entry.type} className="h-4 w-4 shrink-0" />
                          <div className="min-w-0">
                            <div className="max-w-[220px] truncate font-mono text-xs font-medium text-slate-100">
                              {entry.name}
                            </div>
                            {entry.textSnippet && (
                              <div className="max-w-[220px] truncate text-[11px] text-slate-500">
                                {entry.textSnippet}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
                        {entry.type}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                        {entry.size !== null
                          ? formatBytes(entry.size)
                          : entry.estimatedSize !== null
                          ? `~${formatBytes(entry.estimatedSize)} (Cand.)`
                          : 'Unknown'}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                        <div className="text-cyan-300">{formatHexOffset(entry.startOffset)}</div>
                        <div className="text-[11px] text-slate-500">
                          {entry.endOffset !== null ? formatHexOffset(entry.endOffset) : 'End Unknown'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {entry.status === 'reconstructed' ? (
                          <div title={entry.statusReason}>
                            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {entry.validationStatus}
                            </span>
                            <div className="text-[11px] text-slate-400">
                              Confidence: {entry.confidence}
                            </div>
                          </div>
                        ) : (
                          <div title={entry.statusReason}>
                            <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {entry.validationStatus}
                            </span>
                            <div className="text-[11px] text-slate-400">
                              Confidence: {entry.confidence}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={
                            entry.previewAvailable ? 'text-slate-300' : 'text-slate-500'
                          }
                        >
                          {entry.previewAvailable ? 'Available' : 'Metadata Only'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onPreviewFile(entry)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#060B14] px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestRecover([entry])}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-600/90 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-blue-500"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            Recover
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
