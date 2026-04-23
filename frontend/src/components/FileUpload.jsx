import React, { useRef, useState } from 'react';
import { Upload, Paperclip, X, Loader2, Eye } from 'lucide-react';
import { Button } from './ui/button';
import { toast } from 'sonner';
import api, { API } from '../lib/api';

/**
 * Props:
 *  value: { file_id, filename } | null
 *  onChange: (FileRef | null) => void
 *  label?: string
 *  accept?: string
 */
export default function FileUpload({ value, onChange, label = 'Adjuntar archivo', accept = 'application/pdf,image/png,image/jpeg,image/jpg,image/webp', compact = false, testId }) {
  const ref = useRef(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (f) => {
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) return toast.error('El archivo supera los 15 MB');
    const fd = new FormData();
    fd.append('file', f);
    setUploading(true);
    try {
      const { data } = await api.post('/files/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange(data);
      toast.success('Archivo subido');
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Error al subir');
    } finally {
      setUploading(false);
      if (ref.current) ref.current.value = '';
    }
  };

  const view = () => {
    if (!value?.file_id) return;
    window.open(`${API}/files/${value.file_id}/download`, '_blank');
  };

  if (compact) {
    return (
      <div className="flex items-center gap-2">
        <input ref={ref} type="file" accept={accept} onChange={(e) => handleFile(e.target.files?.[0])} className="hidden" data-testid={testId}/>
        {value ? (
          <>
            <button type="button" onClick={view} className="text-xs text-cibernos-blue hover:underline flex items-center gap-1 max-w-[160px] truncate">
              <Paperclip className="h-3 w-3"/> <span className="truncate">{value.filename}</span>
            </button>
            <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-rose-600" onClick={() => onChange(null)}><X className="h-3 w-3"/></Button>
          </>
        ) : (
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => ref.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="h-3 w-3 animate-spin"/> : <Upload className="h-3 w-3 mr-1"/>}
            Subir
          </Button>
        )}
      </div>
    );
  }

  return (
    <div>
      <input ref={ref} type="file" accept={accept} onChange={(e) => handleFile(e.target.files?.[0])} className="hidden" data-testid={testId}/>
      {value ? (
        <div className="flex items-center gap-2 border border-slate-200 rounded-md p-2 bg-slate-50">
          <Paperclip className="h-4 w-4 text-slate-500"/>
          <span className="text-sm truncate flex-1">{value.filename}</span>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={view}><Eye className="h-3.5 w-3.5"/></Button>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-rose-600" onClick={() => onChange(null)}><X className="h-4 w-4"/></Button>
        </div>
      ) : (
        <Button type="button" variant="outline" onClick={() => ref.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="h-4 w-4 animate-spin mr-2"/> : <Upload className="h-4 w-4 mr-2"/>}
          {label}
        </Button>
      )}
    </div>
  );
}
