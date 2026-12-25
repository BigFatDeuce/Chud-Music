import { toast } from '@/store/toasts';
import { errorText } from './format';
import { tr } from '@shared/i18n';

// Playlists saved to a file, or read from files: both chosen in the system's dialog (main process).

/** This playlist, or all of them. */
export async function exportPlaylists(id?: number): Promise<void> {
  try {
    const file = await (id === undefined ? window.chud.playlists.exportAll() : window.chud.playlists.exportOne(id));
    if (file) toast({ title: tr(id === undefined ? 'pls.exported' : 'pl.exported'), body: file });
  } catch (e) {
    toast({ kind: 'error', title: tr('pls.exportFailed'), body: errorText(e) });
  }
}

export async function importPlaylists(): Promise<void> {
  try {
    const n = await window.chud.playlists.importFiles();
    if (n) toast({ title: tr('pl.imported', { n }) });
  } catch (e) {
    toast({ kind: 'error', title: tr('set.importFailed'), body: errorText(e) });
  }
}
