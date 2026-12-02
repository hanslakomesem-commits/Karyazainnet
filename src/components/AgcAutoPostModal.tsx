import React from 'react';
import type { AgcPost } from '../types';
interface AgcAutoPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostsGenerated?: (posts: AgcPost[]) => void;
  onNavigateToAgcBlog?: () => void;
  totalAgcPostsCount?: number;
}
// Compatibility for any remaining callers. No generation controls or API calls.
export const AgcAutoPostModal: React.FC<AgcAutoPostModalProps> = ({ isOpen, onClose }) => isOpen ? (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
    <div role="dialog" aria-modal="true" aria-label="Status AGC" className="rounded-xl bg-white p-6 text-slate-900 max-w-md">
      <h3 className="font-bold">Auto Post AGC nonaktif permanen</h3>
      <p className="text-sm mt-2">Artikel yang telah dipublikasikan tetap dapat dibaca.</p>
      <button type="button" onClick={onClose} className="mt-4 rounded bg-slate-800 px-4 py-2 text-white">Tutup</button>
    </div>
  </div>
) : null;
