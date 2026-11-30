import {
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  File as FileIcon,
} from 'lucide-react';
import { RecoverableFileType } from '../types/recovery';

interface FileTypeIconProps {
  type: RecoverableFileType;
  className?: string;
}

export function FileTypeIcon({ type, className = 'w-4 h-4' }: FileTypeIconProps) {
  switch (type) {
    case 'JPG':
    case 'PNG':
      return <FileImage className={`${className} text-cyan-400`} aria-hidden="true" />;
    case 'PDF':
      return <FileText className={`${className} text-rose-400`} aria-hidden="true" />;
    case 'DOCX':
      return <FileSpreadsheet className={`${className} text-blue-400`} aria-hidden="true" />;
    case 'ZIP':
      return <FileArchive className={`${className} text-amber-400`} aria-hidden="true" />;
    case 'TXT':
      return <FileText className={`${className} text-slate-300`} aria-hidden="true" />;
    default:
      return <FileIcon className={`${className} text-slate-400`} aria-hidden="true" />;
  }
}
