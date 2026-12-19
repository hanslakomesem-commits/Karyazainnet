import {AiEngineIndicator,type AiEngine} from '../components/AiEngineIndicator';
import React, { useState, useEffect, useRef } from 'react';
import { SignedPagesUpload } from './components/SignedPagesUpload';
import { Navbar } from './components/Navbar';
import { FileUpload } from './components/FileUpload';
import { useOperationTimer } from './components/OperationTimer';
import type { OperationRun } from './lib/operationTimer';
import { MetadataEditor } from './components/MetadataEditor';
import { SectionSplitterView } from './components/SectionSplitterView';
import { ThumbnailGrid } from './components/ThumbnailGrid';
import { ManualRangeModal } from './components/ManualRangeModal';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminPanelView } from './components/AdminPanelView';
import { BatchSplitterView } from './components/BatchSplitterView';

import {
  AnalysisProgress,
  PageTextInfo,
  SectionRange,
  ThesisMetadata,
} from './types';
import { extractPdfText, forceHighPrecisionOcr, recoverSparsePages, recoverOcrPages, openSignedPdfPreview } from './lib/pdfExtractor';
import { extractDocxText } from './lib/docxExtractor';
import { convertImagesToPdfBuffer } from './lib/imageToPdf';
import {
  detectMetadataFromText,
  detectSectionsFromText,
} from './lib/heuristicsDetector';
import { getProdiCode } from './lib/prodiMapping';
import { backendUrl } from '../utils/deploymentBridge';
import { createSampleThesisPdf } from './lib/sampleThesisGenerator';
import type * as pdfjsLib from 'pdfjs-dist';

export interface PisahSkripsiAppProps {
  onExportComplete?: (fileName: string) => void | Promise<void>;
  onBackToHome?: () => void;
  isStandalone?: boolean;
  recoveryLocalOnly?: boolean;
  recoveryLink?: 1|2|3;
}

export default function App({
  onExportComplete,
  onBackToHome,
  isStandalone = false,
  recoveryLocalOnly = false,
  recoveryLink = 3,
}: PisahSkripsiAppProps = {}) {
  const [darkMode, setDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'splitter' | 'admin'>('splitter');

  // Admin authentication state (saved in localStorage for permanent login)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    return !recoveryLocalOnly && localStorage.getItem('admin_logged_in') === 'true';
  });
  const [showAdminLoginModal, setShowAdminLoginModal] = useState(false);

  const handleLogoutAdmin = () => {
    localStorage.removeItem('admin_logged_in');
    setIsAdminLoggedIn(false);
    setActiveTab('splitter');
  };

  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [pdfDoc, setPdfDoc] = useState<any | null>(null);
  useEffect(()=>()=>{if(pdfDoc)void pdfDoc.destroy().catch(()=>{});},[pdfDoc]);
  const [pagesText, setPagesText] = useState<PageTextInfo[]>([]);
  const [extractionEngine,setExtractionEngine]=useState<'browser'|'render'|'ocr'>('browser');
  const retrySource=useRef<{buffer:ArrayBuffer;name:string;size:number}|null>(null);
  const [signedBusy,setSignedBusy]=useState(false);
  const sourceVersion=useRef(0);
  const [sourceKey,setSourceKey]=useState(0);
  const [pdfRevision,setPdfRevision]=useState(0);
  const resetSignedState=()=>{setExtractionEngine('browser');sourceVersion.current++;setSourceKey(sourceVersion.current);setSignedBusy(false);setPdfRevision(n=>n+1);};

  // Batch Multi-File state
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [isReScanningOcr, setIsReScanningOcr] = useState<boolean>(false);

  // Never show sample student data for a real uploaded document.
  const [metadata, setMetadata] = useState<ThesisMetadata>({
    nama: '', nim: '', prodi: '', prodiCode: '', judul: '', email: '',
  });

  const [sections, setSections] = useState<SectionRange[]>([]);
  const [metadataEngine,setMetadataEngine]=useState<AiEngine>('local');
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const analysisTimer=useOperationTimer();

  // Modals state
  const [previewModal, setPreviewModal] = useState<{ url: string | null; title: string }>({
    url: null,
    title: '',
  });
  const [manualSectionModal, setManualSectionModal] = useState<SectionRange | null>(null);

  // Apply dark mode class to root HTML
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Process loaded PDF or Word ArrayBuffer
  const processPdfBuffer = async (buffer: ArrayBuffer, name: string, size: number, existingRun?:OperationRun) => {
    const run=existingRun??analysisTimer.start("Analisis otomatis");
    const updateProgress=(next:AnalysisProgress)=>{if(analysisTimer.isCurrent(run))setProgress(next);};
    resetSignedState();
    // Owned file buffer: PDF.js copies before transfer, so no second full-file clone.
    const safeBuffer = buffer;
    retrySource.current={buffer:safeBuffer,name,size};
    const isWord = name.toLowerCase().endsWith('.docx') || name.toLowerCase().endsWith('.doc');

    // A file is not considered ready until its pages are actually extracted.
    setPdfBuffer(null);
    setPdfDoc(null);
    setPagesText([]);
    setSections([]);
    setFileName(name);
    setFileSize(size);
    setMetadata({ nama: '', nim: '', prodi: '', prodiCode: '', judul: '', email: '' });

    updateProgress({
      step: 'reading',
      message: isWord ? 'Membaca dokumen Word (.docx)...' : 'Membaca dokumen PDF...',
      percentage: 10,
    });

    try {
      if(recoveryLocalOnly&&isWord)throw Error('Gunakan PDF skripsi asli untuk pemisahan halaman fisik.');
      let pages: PageTextInfo[] = [];
      let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;


      // Step 1: Extract Text Page by Page
      updateProgress({
        step: 'extracting_text',
        message: isWord
          ? 'Mengekstrak naskah dari file Word...'
          : 'Mengekstrak teks halaman & mendeteksi OCR jika diperlukan...',
        percentage: 30,
      });

      if (isWord) {
        const docxResult = await extractDocxText(safeBuffer, (curr, tot) => {
          updateProgress({
            step: 'extracting_text',
            message: `Memproses struktur naskah Word (${curr} bagian)...`,
            percentage: 50,
          });
        });
        pages = docxResult.pages;
        loadedDoc = null;
      } else {
        const pdfResult = await extractPdfText(safeBuffer, (curr, tot) => {
          const pct = 30 + Math.floor((curr / tot) * 30);
          updateProgress({
            step: 'extracting_text',
            message: `Membaca halaman ${curr} dari ${tot}...`,
            percentage: pct,
          });
        }, () => {
          updateProgress({ step: 'extracting_text', message: 'Pembacaan browser gagal. Membaca otomatis melalui Render ZAIN.NET atau OCR...', percentage: 31 });
        }, recoveryLocalOnly, recoveryLink === 3, false, (curr,tot)=>updateProgress({step:"ocr",message:`OCR halaman scan ${curr} dari ${tot}...`,percentage:60+Math.floor(curr/tot*9)}));
        if(!analysisTimer.isCurrent(run)){if(pdfResult.pdfDoc)void pdfResult.pdfDoc.destroy().catch(()=>{});return;}
        setExtractionEngine(pdfResult.engine || 'browser');
        pages = pdfResult.pages;
        loadedDoc = pdfResult.pdfDoc;
        if(recoveryLink===3){
          updateProgress({step:'ocr',message:'Memeriksa halaman scan otomatis...',percentage:61});
          pages=await recoverSparsePages(safeBuffer,pages,(curr,tot)=>updateProgress({
            step:'ocr',message:`OCR halaman scan ${curr} dari ${tot}...`,percentage:61+Math.floor(curr/tot*8)
          }),loadedDoc,()=>{if(analysisTimer.isCurrent(run))setExtractionEngine("render");});
        }
      }

      if(!analysisTimer.isCurrent(run)){if(loadedDoc)void loadedDoc.destroy().catch(()=>{});return;}
      if (pages.length === 0) {
        throw new Error('Tidak ada halaman yang berhasil diekstrak dari dokumen.');
      }
      setPdfDoc(loadedDoc);
      setPagesText(pages);
      setPdfBuffer(safeBuffer);

      // Step 2: Instant Client-side Heuristic Detection
      updateProgress({
        step: 'ai_analysis',
        message: 'Menganalisis struktur skripsi dan metadata cover...',
        percentage: 70,
      });

      const detectedMeta = detectMetadataFromText(pages, name);
      setMetadata(detectedMeta);setMetadataEngine('local');

      const detectedSections = detectSectionsFromText(pages, detectedMeta,!isWord&&recoveryLink===3);
      if(recoveryLocalOnly && recoveryLink===3 && pages.length>5 && !detectedSections.some(sec=>sec.detected && sec.key==='BAB_I')) throw Error('BAB I belum terdeteksi otomatis. Coba ulang dengan PDF asli yang jelas.');
      setSections(detectedSections);

      if(!recoveryLocalOnly){
      // Step 3: Optional server refinement. Local parsing must not wait indefinitely.
      const refineController = new AbortController();
      const refineTimeout = setTimeout(() => refineController.abort(), 15000);
      try {
        const aiRes = await fetch(backendUrl('/api/analyze-thesis'), {
          signal: refineController.signal,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pages: pages.map(p => ({ pageNumber: p.pageNumber, text: p.text })),
            totalPages: pages.length,
          }),
        });

        if(!analysisTimer.isCurrent(run))return;
        if (aiRes.ok) {
          const aiData = await aiRes.json();
          if(!analysisTimer.isCurrent(run))return;
          if (aiData.metadata&&aiData.success!==false&&['nama','nim','prodi','judul','email'].some(k=>typeof aiData.metadata[k]==='string'&&aiData.metadata[k].trim())) {
            setMetadataEngine('hybrid');
            const updatedJudul = aiData.metadata.judul || detectedMeta.judul;
            const updatedNama = aiData.metadata.nama || detectedMeta.nama;
            const updatedProdi = aiData.metadata.prodi || detectedMeta.prodi;
            const updatedEmail = aiData.metadata.email || detectedMeta.email;

            setMetadata(prev => ({
              ...prev,
              nama: updatedNama,
              nim: aiData.metadata.nim || prev.nim,
              prodi: updatedProdi,
              judul: updatedJudul,
              email: updatedEmail,
            }));
          }
          // Server metadata may enrich the cover, but unverified server ranges
          // must never overwrite locally validated physical page boundaries.
          // Single-file and batch processing now share the same section detector.

        }
      } catch (aiErr) {
        console.warn('Penyempurnaan server dilewati; hasil deteksi lokal tetap tersedia:', aiErr);
      } finally {
        clearTimeout(refineTimeout);
      }
      }

      if(!analysisTimer.isCurrent(run))return;
      analysisTimer.finish(run,'success',pages.length,isWord?'bagian':'halaman');
      updateProgress({
        step: 'done',
        message: 'Analisis otomatis selesai!',
        percentage: 100,
      });
    } catch (err: any) {
      if(!analysisTimer.isCurrent(run))return;
      analysisTimer.finish(run,'error');
      console.error('Error processing PDF:', err);
      setPdfBuffer(null);
      setPdfDoc(null);
      setPagesText([]);
      setSections([]);
      updateProgress({
        step: 'error',
        message: `Gagal membaca dokumen: ${err?.message || 'Format file tidak didukung'}`,
        percentage: 0,
      });
    }
  };

  const handleFileSelect = async (file: File) => {
    setBatchFiles([]);
    const run=analysisTimer.start("Analisis otomatis");
    retrySource.current=null;
    setFileName(file.name);setFileSize(file.size);
    setProgress({step:"reading",message:"Membaca file...",percentage:5});
    const ext = file.name.toLowerCase();
    const isImage =
      ext.endsWith('.jpg') ||
      ext.endsWith('.jpeg') ||
      ext.endsWith('.png') ||
      ext.endsWith('.webp') ||
      ext.endsWith('.bmp') ||
      file.type.startsWith('image/');

    try {
    if (isImage) {
      setProgress({
        step: 'reading',
        message: 'Mengonversi gambar naskah (JPG/PNG) ke format PDF...',
        percentage: 15,
      });
      const convertedBuffer = await convertImagesToPdfBuffer([file]);
      if(analysisTimer.isCurrent(run))await processPdfBuffer(convertedBuffer, `${file.name.replace(/\.[^/.]+$/, '')}.pdf`, file.size,run);
    } else {
      const arrayBuffer = await file.arrayBuffer();
      if(analysisTimer.isCurrent(run))await processPdfBuffer(arrayBuffer, file.name, file.size,run);
    }
    }catch(error){
      analysisTimer.finish(run,"error");
      if(analysisTimer.isCurrent(run))setProgress({step:"error",message:"Gagal membaca file: "+String((error as Error)?.message||error),percentage:0});
    }
  };

  const handleBatchSelect = (files: File[]) => {
    handleReset();
    setBatchFiles(files);
  };

  const handleReScanOcr = async () => {
    if (!pdfBuffer) return;
    const run=analysisTimer.start("Re-Scan OCR");
    const updateProgress=(next:AnalysisProgress)=>{if(analysisTimer.isCurrent(run))setProgress(next);};
    setIsReScanningOcr(true);
    try {
      updateProgress({
        step: 'ocr',
        message: 'Menjalankan High-Precision Tesseract OCR (Scale 2.0)...',
        percentage: 20,
      });

      const ocrRunner=recoveryLink===3 ? (b:ArrayBuffer,cb:(c:number,t:number)=>void)=>recoverOcrPages(b,undefined,cb) : forceHighPrecisionOcr;
      const ocrPages = await ocrRunner(pdfBuffer, (curr, tot) => {
        const pct = 20 + Math.floor((curr / tot) * 70);
        updateProgress({
          step: 'ocr',
          message: `Melakukan OCR Tesseract halaman ${curr} dari ${tot}...`,
          percentage: pct,
        });
      });

      if(!analysisTimer.isCurrent(run))return;
      if (!ocrPages.some(p=>p.text.trim())) throw Error('OCR tidak menemukan teks.');
      setPagesText(ocrPages);
      setExtractionEngine('ocr');

      // Re-detect metadata & sections
      const detectedMeta = detectMetadataFromText(ocrPages, fileName || '');
      setMetadata(detectedMeta);

      const detectedSections = detectSectionsFromText(ocrPages, detectedMeta,recoveryLink===3);
      setSections(detectedSections);

      updateProgress({
        step: 'done',
        message: 'Re-Scan OCR selesai! Struktur bab diperbarui.',
        percentage: 100,
      });
      analysisTimer.finish(run,'success',ocrPages.length,'halaman');
      alert('Re-Scan OCR Presisi Tinggi selesai! Struktur bab telah diperbarui secara akurat.');
    } catch (err) {
      if(!analysisTimer.isCurrent(run))return;
      analysisTimer.finish(run,'error');
      console.error('Error during forced OCR:', err);
      updateProgress({step:'done',message:'OCR gagal. Hasil sebelumnya tetap tersedia.',percentage:100});
      alert('Gagal melakukan Re-Scan OCR.');
    } finally {
      if(analysisTimer.isCurrent(run))setIsReScanningOcr(false);
    }
  };

  const handleSampleSelect = async () => {
    setBatchFiles([]);
    const sampleBuffer = await createSampleThesisPdf();
    processPdfBuffer(sampleBuffer, 'Skripsi_Lengkap_M_RIFQI_HKI.pdf', sampleBuffer.byteLength);
  };

  const handleReset = () => {
    analysisTimer.reset();
    setIsReScanningOcr(false);
    retrySource.current=null;
    resetSignedState();
    setPdfBuffer(null);
    setFileName(null);
    setFileSize(null);
    setPdfDoc(null);
    setPagesText([]);
    setSections([]);
    setBatchFiles([]);
    setProgress(null);
    setMetadata({ nama: '', nim: '', prodi: '', prodiCode: '', judul: '', email: '' });
  };

  const handleUpdateSectionRange = (key: string, startPage: number, endPage: number) => {
    setSections(prev =>
      prev.map(sec => {
        if (sec.key === key) {
          const pageNumbers=sec.pageNumbers?.filter(p=>p>=startPage&&p<=endPage);
          if(pageNumbers&&(!pageNumbers.length||pageNumbers[0]!==startPage||pageNumbers.at(-1)!==endPage))return sec;
          const pageCount = pageNumbers?.length??(endPage >= startPage ? endPage - startPage + 1 : 0);
          return {
            ...sec,
            startPage,
            endPage,
            pageCount,
            pageNumbers:sec.pageNumbers?.filter(p=>p>=startPage&&p<=endPage),
            detected: startPage > 0 && endPage >= startPage,
            notes: `Manual: Halaman ${startPage}–${endPage}`,
          };
        }
        return sec;
      })
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200 font-sans pb-16">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        hasFile={!!pdfBuffer}
        isAdminLoggedIn={isAdminLoggedIn}
        onOpenAdminLogin={() => setShowAdminLoginModal(true)}
        onBackToHome={onBackToHome}
        isStandalone={isStandalone}
        recoveryLocalOnly={recoveryLocalOnly}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {recoveryLocalOnly&&<div className="rounded-xl border border-emerald-200 bg-white p-3 text-sm text-slate-800"><strong>Menu 2 — Link {recoveryLink} {recoveryLink===3?"• V4.22":""}</strong><p>Pemisah PDF internal ZAIN.NET • Admin Neon • Tanpa potongan saldo. Gunakan PDF asli. Pembaca PDF paralel; OCR halaman scan pada HP menggunakan unggahan ringkas ke server Render ZAIN.NET, sedangkan PC menggunakan OCR lokal dengan cadangan server.</p></div>}
        {!recoveryLocalOnly&&activeTab === 'admin' ? (
          <AdminPanelView
            onLogoutAdmin={handleLogoutAdmin}
            onNavigateToTab={(tab) => setActiveTab(tab)}
          />
        ) : (
          <>
            {/* Upload Zone */}
            <FileUpload
              recoveryLocalOnly={recoveryLocalOnly}
              onFileSelect={handleFileSelect}
              onBatchSelect={handleBatchSelect}
              onSampleSelect={handleSampleSelect}
              fileName={fileName}
              fileSize={fileSize}
              progress={progress}
              timing={analysisTimer.timing}
              onReset={handleReset}
              batchCount={batchFiles.length}
            />

            {/* Batch Multi-File Mode */}
            {batchFiles.length > 0 && (
              <BatchSplitterView
                files={batchFiles}
                recoveryLocalOnly={recoveryLocalOnly}
                onResetBatch={handleReset}
                onExportComplete={onExportComplete}
                onSelectSingleFile={(file, buffer, pgText, meta, secs) => {
                  resetSignedState();
                  setPdfBuffer(buffer);
                  setFileName(file.name);
                  setFileSize(file.size);
                  setPagesText(pgText);
                  setMetadata(meta);setMetadataEngine('unknown');
                  setSections(secs);
                  setBatchFiles([]);
                }}
              />
            )}

            {pdfBuffer && fileName?.toLowerCase().endsWith('.pdf') && (!progress||progress.step==='done') && !isReScanningOcr && (
              <SignedPagesUpload recoveryLocalOnly={recoveryLocalOnly} key={sourceKey} buffer={pdfBuffer} pages={pagesText} sections={sections} metadata={metadata} onBusy={setSignedBusy}
                onApplied={async (merged,nextPages,nextSections)=>{
                  const version=sourceVersion.current;
                  const loaded=await openSignedPdfPreview(merged).catch(()=>null);
                  if(version!==sourceVersion.current){if(loaded)void loaded.destroy().catch(()=>{});return;}
                  if(loaded&&loaded.numPages!==nextPages.length){void loaded.destroy().catch(()=>{});throw Error('Jumlah halaman hasil berbeda; PDF lama dipertahankan.');}
                  if(pdfDoc)void pdfDoc.destroy().catch(()=>{});
                  setPdfDoc(loaded);setPdfBuffer(merged);setFileSize(merged.byteLength);setPagesText(nextPages);setSections(nextSections);setPdfRevision(n=>n+1);
                }}/>
            )}
            {pdfBuffer && signedBusy && <div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-900 p-4 text-sm">Terapkan atau batalkan halaman tambahan sebelum memisahkan file. Pratinjau PDF asli tersedia di bawah.</div>}
            {pdfBuffer && signedBusy && <ThumbnailGrid pdfDoc={pdfDoc} pagesText={pagesText} sections={sections}/>}
            {recoveryLocalOnly && recoveryLink===3 && progress?.step==='error' && <button type="button" className="rounded-lg border border-blue-300 px-4 py-2 text-sm font-semibold text-blue-700" onClick={()=>{const source=retrySource.current;if(source)void processPdfBuffer(source.buffer,source.name,source.size);}}>Coba analisis otomatis lagi</button>}
            {recoveryLocalOnly && recoveryLink===3 && pdfBuffer && progress?.step==='done' && <p className="text-sm text-emerald-700">V4.22 — Analisis otomatis: {extractionEngine==='render'?'Render ZAIN.NET (pembacaan/OCR)':extractionEngine==='ocr'?'OCR':'mesin PDF perangkat'} • {pagesText.length} halaman fisik</p>}
            {pdfBuffer && !signedBusy && (
              <>
                <div className="flex flex-wrap gap-2 mb-2"><AiEngineIndicator engine={metadataEngine} scope="Metadata"/><AiEngineIndicator engine="local" scope="Batas halaman"/></div>
                {/* Metadata Editor */}
                <MetadataEditor
                  metadata={metadata}
                  onChange={(updated) => {
                    setMetadata(updated);
                    // regenerate section filenames
                    setSections(prev =>
                      prev.map(sec => {
                        const suffix = sec.key;
                        const filename = `${updated.nama}_${updated.nim}_${suffix}_${updated.prodiCode}.pdf`.replace(/\s+/g, '_');
                        return { ...sec, filename };
                      })
                    );
                  }}
                />

                {/* Section Splitter View */}
                <SectionSplitterView
                  key={pdfRevision}
                  sections={sections}
                  metadata={metadata}
                  pdfBuffer={pdfBuffer}
                  pagesText={pagesText}
                  onUpdateSectionRange={handleUpdateSectionRange}
                  onOpenPreview={(url, title) => setPreviewModal({ url, title })}
                  onOpenManualModal={(sec) => setManualSectionModal(sec)}
                  onReScanOcr={handleReScanOcr}
                  isReScanningOcr={isReScanningOcr}
                  isAdminLoggedIn={isAdminLoggedIn}
                  onExportComplete={onExportComplete}
                />

                {/* Thumbnail Grid & Keyword Search */}
                <ThumbnailGrid
                  pdfDoc={pdfDoc}
                  pagesText={pagesText}
                  sections={sections}
                />
              </>
            )}
          </>
        )}
      </main>

      {/* Admin Login Modal */}
      {!recoveryLocalOnly&&<AdminLoginModal
        isOpen={showAdminLoginModal}
        onClose={() => setShowAdminLoginModal(false)}
        onLoginSuccess={() => {
          setIsAdminLoggedIn(true);
          setActiveTab('admin');
        }}
      />}

      {/* Manual Range Modal */}
      <ManualRangeModal
        section={manualSectionModal}
        totalPages={pagesText.length}
        onClose={() => setManualSectionModal(null)}
        onSave={handleUpdateSectionRange}
      />

      {/* PDF Preview Modal */}
      <PdfPreviewModal
        url={previewModal.url}
        title={previewModal.title}
        onClose={() => setPreviewModal({ url: null, title: '' })}
      />
    </div>
  );
}



