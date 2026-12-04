import {articleOutputPlan,matchesArticleOutput,type ArticleOutputMode} from './utils/outputMode';
import {validateAbstractTranslation} from './utils/localAbstractTranslation';
import { repairGeneratedBody, assertArticleBodyStructure, cleanArticleResults } from '../lib/articleStructureGuard';
import {recoverZip} from './utils/zipRecovery';
import {isProviderFailure} from '../lib/hybridArticle';
import {buildLink7LocalFallback,missingArticleSections} from './utils/link7LocalFallback';
import React, { useState, useRef, useEffect } from 'react'; // ZAINNET_LINK7_GEMINI_FAST_FALLBACK_20261112
import { Header } from './components/Header';
import { SkripsiUploader } from './components/SkripsiUploader';
import { JournalPreview } from './components/JournalPreview';
import { SectionEditorModal } from './components/SectionEditorModal';
import { FootnoteManager } from './components/FootnoteManager';
import { SkripsiInput, JournalArticle, FootnoteItem } from './types/journal';
import { buildJournalDocx } from './utils/docxExport';
import { PDFDocument } from 'pdf-lib';
import { triggerBundleDownload, downloadCoverCdOnly, buildFiveFileBundle, convertWordToPdf } from './utils/bundleExport';
import { buildCoverCdDocx } from './utils/coverCdExport';
import { database } from '../storage/client'; // ZAINNET_LINK7_QUOTA_SERVER_GUARD_20261112
import { isSuspiciousFilenameTitle, isValidThesisTitle, extractMetadataFromSkripsiText } from './components/SkripsiUploader';
import { AlertCircle, Loader2, FileText, Archive } from 'lucide-react';
import { JOURNAL_MASTER_CATALOG, findJournalMaster } from './data/journalTemplatesCatalog';
import { JournalFacultyPicker } from './JournalFacultyPicker';
import { buildTemplateArticleWord } from './utils/journalTemplateService';
import { sha256Hex } from './utils/sha256Compat';
import {readNativeSourceNotes,sourceNoteReview} from './utils/sourceNotes';

interface JournalConverterAppProps {
  onGenerationStarted?: () => void;
  onArticleComplete?: (fileName: string) => boolean | void | Promise<boolean | void>;
  reservationId?: string;
  onDownloadsConfirmed?: () => void;
}

// ZAINNET_LINK7_DOWNLOAD_SYNC_FIX_20261112
export default function App({ onGenerationStarted, onArticleComplete, onDownloadsConfirmed, reservationId }: JournalConverterAppProps) {
  const [activeTab, setActiveTab] = useState<'upload' | 'preview' | 'footnotes'>('upload');
  const [article, setArticle] = useState<JournalArticle | null>(null);
  const mountedRef=useRef(true);
  useEffect(()=>{mountedRef.current=true;return()=>{mountedRef.current=false;};},[]);
  const [downloadRequested,setDownloadRequested]=useState('');
  const articleRevision=useRef(0);
  const requestedRevision=useRef(-1);
  const [actualPages,setActualPages]=useState<number|null>(null);
  const [sourceNoteEvidence,setSourceNoteEvidence]=useState<Record<string,string>>({});
  const [reviewRequired,setReviewRequired]=useState(false);
  const [reviewAccepted,setReviewAccepted]=useState(false);
  const [downloadConfirmed,setDownloadConfirmed]=useState(false);
  const [confirmingDownload,setConfirmingDownload]=useState(false);
  const [confirmError,setConfirmError]=useState('');
  const confirmBusy=useRef(false);
  const verifyDownloadReservation=async()=>{
    if(!mountedRef.current)throw new Error('Proses telah ditutup.');
    if(reservationId){
      const {data,error}=await database().rpc('academic_link7_current');
      if(error)throw error;
      if(data?.id!==reservationId)throw new Error('Transaksi telah dibatalkan atau kedaluwarsa. Kembali ke menu utama.');
    }
    if(!mountedRef.current)throw new Error('Proses telah ditutup.');
  };
  const requestDownload=async(blob:Blob,filename:string)=>{
    if(!blob.size)throw new Error('Berkas kosong.');
    if(outputModeRef.current&&!matchesArticleOutput(outputModeRef.current,filename))throw Error('Berkas tidak sesuai pilihan hasil unduhan.');
    const revision=articleRevision.current;
    await verifyDownloadReservation();
    if(revision!==articleRevision.current)throw Error('Artikel berubah; buat ulang file terbaru.');
    triggerBundleDownload(blob,filename);
    requestedRevision.current=revision;
    setDownloadRequested(filename);
    setConfirmError('');
  };
  const confirmSavedDownload=async(filename:string)=>{
    if(!filename||confirmBusy.current||downloadConfirmed)return;
    if(outputModeRef.current&&!matchesArticleOutput(outputModeRef.current,filename)){setConfirmError('Konfirmasi hanya untuk hasil unduhan yang dipilih.');return;}
    if(requestedRevision.current!==articleRevision.current){setConfirmError('Artikel telah direvisi. Unduh file terbaru sebelum konfirmasi.');return;}
    confirmBusy.current=true;setConfirmingDownload(true);setConfirmError('');
    try{
      const ok=await onArticleComplete?.(filename);
      if(ok===false)throw new Error('Konfirmasi transaksi belum tersimpan. Silakan coba konfirmasi kembali.');
      if(mountedRef.current){setDownloadConfirmed(true);onDownloadsConfirmed?.();}
    }catch(e:any){if(mountedRef.current)setConfirmError(e?.message||'Gagal mengonfirmasi unduhan.');}
    finally{confirmBusy.current=false;if(mountedRef.current)setConfirmingDownload(false);}
  };
  // ZAINNET_LINK7_DUA_MODE_TEMPLATE_V1
  const [outputMode,setOutputMode]=useState<ArticleOutputMode|''>('');
  const outputModeRef=useRef<ArticleOutputMode|null>(null);
  const wordOnly=outputMode==='word';
  const [engineMode,setEngineMode]=useState<'local'|'gemini'>('local');
  const wordBusy=useRef(false);
  const [articleMode, setArticleMode] = useState<'choose' | 'normal' | 'template'>('choose');
  const [selectedJournalId, setSelectedJournalId] = useState('');
  const [journalTitleEn,setJournalTitleEn]=useState('');
  const [journalFaculty,setJournalFaculty]=useState('');
  const [mubtadiMasterStatus,setMubtadiMasterStatus]=useState<'checking'|'ready'|'missing'>('checking');
  useEffect(()=>{
    if(selectedJournalId!=='mubtadi')return;
    let active=true;const controller=new AbortController();
    setMubtadiMasterStatus('checking');
    void (async()=>{
      try{
        const resp=await fetch(`${import.meta.env.BASE_URL}articleTemplates/templates/mubtadi/original.docx`,{cache:'no-store',signal:controller.signal});
        if(!resp.ok)throw Error('Master belum tersedia');
        const bytes=await resp.arrayBuffer(),magic=new Uint8Array(bytes);
        if(magic[0]!==80||magic[1]!==75||bytes.byteLength!==1448152)throw Error('Master tidak sesuai');
        const sha=await sha256Hex(bytes);
        if(sha!=='5a4431b24950612724695e3f0893f956421e7f11d2f35d047c40a4dad3877c1d')throw Error('Master berbeda');
        if(active)setMubtadiMasterStatus('ready');
      }catch(e){if(active)setMubtadiMasterStatus('missing');}
    })();
    return()=>{active=false;controller.abort();};
  },[selectedJournalId]);
  const [templateWarnings, setTemplateWarnings] = useState<string[]>([]);
  const templateCache = useRef<{ key: string; blob: Blob } | null>(null);

  const getArticleWord = async (readyArticle: JournalArticle): Promise<Blob> => {
    if (readyArticle.extractive) {
      const missing = missingArticleSections(readyArticle);
      if (missing.length) throw new Error('Lengkapi bagian berikut dari sumber asli sebelum mengunduh: ' + missing.join(', ') + '.');
    }
    if (articleMode !== 'template') return buildJournalDocx(readyArticle);
    if (!findJournalMaster(selectedJournalId)) throw new Error('Jurnal belum dipilih.');
    const key = selectedJournalId + ':' + journalTitleEn + ':' + JSON.stringify(readyArticle);
    if (templateCache.current?.key === key) return templateCache.current.blob;
    const formatted = await buildTemplateArticleWord(readyArticle, selectedJournalId, journalTitleEn.trim());
    templateCache.current = { key, blob: formatted.blob };
    setTemplateWarnings(formatted.warnings);
    return formatted.blob;
  };

  const handleTabChange = (tab: 'upload' | 'preview' | 'footnotes') => {
    // Cegah kembali ke menu unggah skripsi jika naskah artikel sudah berhasil dibuat
    if (article && tab === 'upload') {
      return;
    }
    setActiveTab(tab);
  };
  // ZAINNET_LINK7_GEMINI_FAST_FALLBACK_20261112
  // In-memory progress cache; never saved to localStorage or to a third-party service.
  // Completed stages can be reused if the next stage fails and the same input is re-submitted.
  const stageCache = useRef<{
    rawText: string; settings: string; stage1?: any; stage2?: any; stage3?: any;
  } | null>(null);
  const generationBusy = useRef(false);
  const lastGenerationInput=useRef<SkripsiInput|null>(null);
  const [canResumeStage3,setCanResumeStage3]=useState(false);
  const [referenceWarnings,setReferenceWarnings]=useState<string[]>([]);
  useEffect(()=>{setCanResumeStage3(false);lastGenerationInput.current=null;},[articleMode,selectedJournalId,journalTitleEn,reservationId]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  useEffect(() => {
    if (!isLoading) { setElapsedSeconds(0); return; }
    const startedAt = Date.now();
    const tick = () => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [isLoading]);
  const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
  const [isDownloadingCoverCd, setIsDownloadingCoverCd] = useState(false);
  // ZAINNET_LINK7_ZIP5_20261111: File objects remain in browser memory, not backend storage.
  const [sourceThesis, setSourceThesis] = useState<{ word: File | null; pdf: File | null }>({ word: null, pdf: null });
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [zipElapsedSeconds, setZipElapsedSeconds] = useState(0);
  useEffect(() => {
    if (!isDownloadingZip) { setZipElapsedSeconds(0); return; }
    const start = Date.now();
    setZipElapsedSeconds(0);
    const timer = setInterval(() => setZipElapsedSeconds(Math.floor((Date.now()-start)/1000)),1000);
    return () => clearInterval(timer);
  }, [isDownloadingZip]);
  // ZAINNET_LINK7_LAYOUT_WARN_NONBLOCK_20261111
  const [zipLayoutWarnings, setZipLayoutWarnings] = useState<string[]>([]);
  const [zipAutoFixed, setZipAutoFixed] = useState(0);
  const [zipMessage, setZipMessage] = useState('Untuk ZIP lengkap, unggah skripsi Word (.docx) dan PDF (.pdf) asli.');
  // ZAINNET_LINK7_TWO_DOCX_SAFE_CLOSE_20261109
  // Browser websites cannot observe the OS download manager. Require the user
  // to confirm both Word files exist before returning to the main menu.
  const [wordPairPhase, setWordPairPhase] = useState<'idle' | 'preparing' | 'requested' | 'error'>('idle');
  const [wordPairMessage, setWordPairMessage] = useState('');
  // ZAINNET_LINK7_AUTO_ZIP_V2_20261112: one automatic ZIP, visible concurrent PDF job.
  const [thesisPdfStatus, setThesisPdfStatus] = useState<{
    status: 'idle' | 'running' | 'ready' | 'error' | 'skipped'; message: string;
  }>({ status: 'idle', message: 'Menunggu file Word skripsi.' });
  const zipBusy = useRef(false);
  const zipReadyAssets = useRef<{ article: JournalArticle; templateId: string; thesis: File; blob: Blob; filename: string } | null>(null);
  // ZAINNET_LINK7_PARALLEL_PDF_20261112: early thesis conversion and per-article cache.
  const thesisPdfJob = useRef<{ file: File; promise: Promise<Blob | null> } | null>(null);
  const articleReadyAssets = useRef<{ article: JournalArticle; templateId: string; word: Blob; pdf?: Blob; cover: Blob } | null>(null);
  const measuredArticle = useRef<{ article: JournalArticle; word: Blob; pdf: Blob } | null>(null);
  const startThesisPdfInParallel = (file: File) => {
    if (thesisPdfJob.current?.file === file) return;
    setThesisPdfStatus({
      status: 'running',
      message: 'Konversi skripsi Word ke PDF sedang berjalan di server LibreOffice, bersamaan dengan penyusunan artikel.'
    });
    const promise = convertWordToPdf(file, 'Skripsi.docx')
      .then((pdf) => {
        setThesisPdfStatus({ status: 'ready', message: 'PDF skripsi selesai dan siap dimasukkan ke ZIP.' });
        return pdf;
      })
      .catch((err: unknown) => {
        console.warn('[Link7] PDF skripsi latar belakang gagal; akan dicoba kembali saat ZIP:', err);
        setThesisPdfStatus({ status: 'error', message: 'PDF skripsi gagal diproses di awal. Sistem akan mencoba kembali saat mengemas ZIP.' });
        return null;
      });
    thesisPdfJob.current = { file, promise };
  };
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Selected Zainnet Model State (saved to localStorage so user choice persists)
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    try {
      return localStorage.getItem('zainnet_selected_model') || 'gemini-3.1-flash-lite';
    } catch {
      return 'gemini-3.1-flash-lite';
    }
  });

  const handleSelectModel = (modelId: string) => {
    setSelectedModel(modelId);
    try {
      localStorage.setItem('zainnet_selected_model', modelId);
    } catch {
      // ignore
    }
  };

  // Section Editor Modal state
  const [editorModal, setEditorModal] = useState<{
    isOpen: boolean;
    sectionKey: string;
    sectionTitle: string;
    content: string;
  }>({
    isOpen: false,
    sectionKey: '',
    sectionTitle: '',
    content: '',
  });

  // Generation Progress status state
  const [generationStatus, setGenerationStatus] = useState<{
    stage: number;
    message: string;
    percent: number;
  }>({ stage: 0, message: '', percent: 0 });

  // ZAINNET_LINK7_PERFORMANCE_RETRY_GUARD_V1
  // Hindari pemanggilan ganda endpoint tahap AI bila server sudah mengembalikan error.
  // Tetap gunakan prompt, model, struktur artikel, dan panjang konten yang sama.
  const safeFetchJson = async (
    primaryPath: string,
    options: RequestInit,
    stageName: string,
    maxRetries = 1 // Never duplicate expensive POST stage requests on uncertain network errors.
  ) => {
    const pathsToTry = [
      primaryPath.startsWith('/api/journal7') ? primaryPath : `/api/journal7${primaryPath.replace('/api', '')}`,
      primaryPath.startsWith('/api/journal7') ? primaryPath.replace('/api/journal7', '/api') : primaryPath,
    ];
    let lastErr: Error | null = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      let shouldRetry = false;
      let matchedEndpoint = false;
      for (const targetUrl of pathsToTry) {
        try {
          // Always send the logged-in Supabase session to the protected AI API.
          // A fresh user token is required even if a browser cached an old quota.
          const { data: { session }, error: authError } = await database().auth.getSession();
          if (authError || !session?.access_token) {
            throw new Error('Sesi akun sudah berakhir. Masuk kembali untuk membuat artikel.');
          }
          const requestHeaders = new Headers(options.headers);
          requestHeaders.set('Authorization', `Bearer ${session.access_token}`);
          if(reservationId)requestHeaders.set('X-Zain-Link7-Reservation',reservationId);
          const controller=new AbortController();const deadline=setTimeout(()=>controller.abort(),95000);
          let res:Response;
          try{res=await fetch(targetUrl,{...options,headers:requestHeaders,signal:controller.signal});}finally{clearTimeout(deadline);}
          if (res.status === 404) continue; // URL kedua hanya jika endpoint pertama tidak ada.
          matchedEndpoint = true;
          const contentType = res.headers.get('content-type') || '';
          if (!contentType.includes('application/json')) {
            const error = new Error(`Respons server tidak berupa JSON pada ${stageName} (HTTP ${res.status}).`);
            (error as any).status=res.status;(error as any).retryable = res.status >= 502;
            throw error;
          }
          const data = await res.json();
          if (!res.ok) {
            const message = String(data?.error || `Gagal pada ${stageName} (HTTP ${res.status}).`);
            const error = Object.assign(new Error(message),{status:res.status});
            (error as any).retryable = [502, 503, 504].includes(res.status) ||
              (res.status === 500 && /\b503\b|high demand|UNAVAILABLE|timeout/i.test(message));
            throw error;
          }
          return data;
        } catch (err: any) {
          lastErr = err instanceof Error ? err : new Error(String(err));
          const transient = err?.retryable === true ||
            (err?.retryable === undefined &&
              /Failed to fetch|NetworkError|ECONNRESET|ETIMEDOUT/i.test(String(err?.message || '')));
          if (!transient) throw lastErr; // Jangan panggil ulang AI jika kuota/validasi gagal.
          shouldRetry = true;
          break; // Jangan kirim pekerjaan yang sama ke URL fallback.
        }
      }
      if (!matchedEndpoint && !shouldRetry) {
        throw new Error(`Layanan penyusunan untuk ${stageName} tidak tersedia (404).`);
      }
      if (!shouldRetry || attempt >= maxRetries) break;
      setGenerationStatus((prev) => ({
        ...prev,
        message: `Koneksi ${stageName} terputus; menghubungkan ulang (${attempt}/${maxRetries})...`,
      }));
      await new Promise(resolve => setTimeout(resolve, attempt * 1800));
    }
    throw lastErr || new Error(`Gagal memproses ${stageName}.`);
  };

  const makeSafeWordFileName = (value: string): string =>
    String(value || 'Mahasiswa').trim().slice(0, 45)
      .replace(/[\\/?%*:|"<>]/g, '').replace(/\s+/g, '_') || 'Mahasiswa';

  // Keep the article and the student files from the SAME final AI result.
  // The browser can block an automatic download; manual retry uses the cached ZIP.
  const prepareAndDownloadZip = async (readyArticle: JournalArticle, originalWord: File | null, reviewCleared = false): Promise<boolean> => {
    if (zipBusy.current||outputModeRef.current!=='zip') return false;
    if(!reviewCleared&&reviewRequired&&!reviewAccepted){setWordPairPhase('error');setWordPairMessage('Periksa referensi dan catatan kaki terlebih dahulu, lalu konfirmasi pemeriksaan.');return false;}
    if (!originalWord) {
      setWordPairPhase('error');
      setWordPairMessage('ZIP otomatis membutuhkan skripsi Word .docx asli. Unggah Word pada panel paket lalu pilih Unduh Ulang ZIP; proses penyusunan tidak perlu diulang.');
      return false;
    }
    zipBusy.current = true;
    setIsDownloadingZip(true);
    setWordPairPhase('preparing');
    setWordPairMessage('Artikel selesai. Menyiapkan 5 file dan mengunduh satu ZIP otomatis...');
    setZipMessage('');
    const templateId = articleMode === 'template' ? selectedJournalId : '';
    const revision=articleRevision.current;
    const ensureCurrent=async()=>{await verifyDownloadReservation();if(revision!==articleRevision.current)throw Error('Artikel berubah; buat ulang file terbaru.');};
    let lightCompression=false;
    try {
      return await recoverZip(async()=>{
      await ensureCurrent();
      const cached = zipReadyAssets.current;
      if (cached && cached.article === readyArticle && cached.templateId === templateId && cached.thesis === originalWord) {
        await requestDownload(cached.blob, cached.filename);
        setWordPairPhase('requested');
        setWordPairMessage('ZIP lengkap kembali diminta ke browser. Periksa folder Download.');
        return true;
      }

      let assets = articleReadyAssets.current;
      if (!assets || assets.article !== readyArticle || assets.templateId !== templateId) {
        // One LibreOffice conversion at a time; the early thesis job may still be running.
        if(thesisPdfJob.current?.file===originalWord){setWordPairMessage('Menunggu konversi PDF skripsi selesai sebelum membuat PDF artikel...');await thesisPdfJob.current.promise;}
        setWordPairMessage('Penyusunan artikel selesai. Menyiapkan Word artikel dan Cover CD...');
        const measured = !templateId && measuredArticle.current?.article === readyArticle ? measuredArticle.current : null;
        const [word, cover] = await Promise.all([
          measured?.word ?? getArticleWord(readyArticle), buildCoverCdDocx(readyArticle),
        ]);
        if (word.size < 200 || cover.size < 200) {
          throw new Error('Word artikel atau Cover CD tidak berhasil dibuat.');
        }
        assets = { article: readyArticle, templateId, word, pdf: measured?.pdf, cover };
        articleReadyAssets.current = assets;
      }
      if(!assets.pdf){
        await ensureCurrent();
        setWordPairMessage('Word artikel selesai. Mengonversi PDF artikel di server LibreOffice...');
        const pdf=await convertWordToPdf(assets.word,'Artikel.docx');
        let parsedPdf:PDFDocument;
        try{parsedPdf=await PDFDocument.load(await pdf.arrayBuffer());if(parsedPdf.getPageCount()<1)throw Error('PDF kosong');}
        catch(error){throw Object.assign(new Error('Server tidak mengembalikan berkas PDF artikel valid.'),{status:502});}
        await ensureCurrent();assets.pdf=pdf;setActualPages(parsedPdf.getPageCount());
      }

      setWordPairMessage('Menggabungkan semua berkas: menunggu PDF skripsi yang diproses bersamaan dengan penyusunan artikel...');
      let existingThesisPdf=thesisPdfJob.current?.file===originalWord?await thesisPdfJob.current.promise:null;
      let fixedCount=0;
      if(!existingThesisPdf){
        await ensureCurrent();
        setWordPairMessage('Konversi PDF skripsi belum berhasil; memulihkan PDF skripsi saja...');
        existingThesisPdf=await convertWordToPdf(originalWord,'Skripsi.docx',count=>{fixedCount+=count;});
        await ensureCurrent();
        thesisPdfJob.current={file:originalWord,promise:Promise.resolve(existingThesisPdf)};
        setThesisPdfStatus({status:'ready',message:'PDF skripsi berhasil dipulihkan otomatis.'});
      }
      setZipMessage('Mengemas ZIP lengkap otomatis; tidak perlu menekan tombol Download Paket Lengkap.');
      const { blob, filename, layoutWarnings, autoFixedCount } = await buildFiveFileBundle(
        readyArticle,
        { word: originalWord },
        setZipMessage,
        assets.word,
        { thesisPdf: existingThesisPdf, articlePdf: assets.pdf, coverWord: assets.cover, lightCompression },
      );
      setZipLayoutWarnings(layoutWarnings);
      setZipAutoFixed(n=>Math.max(n,fixedCount+autoFixedCount));
      await ensureCurrent();
      zipReadyAssets.current = { article: readyArticle, templateId, thesis: originalWord, blob, filename };
      await requestDownload(blob, filename);
      setWordPairPhase('requested');
      setWordPairMessage(`ZIP 5 file sudah dibuat dan unduhannya diminta otomatis: ${filename}. Periksa folder Download. Bila Chrome memblokirnya, tekan Unduh Ulang ZIP tanpa memulai penyusunan ulang.`);
      setZipMessage('ZIP selesai dibuat. Tidak ada unduhan Word/PDF terpisah yang berjalan otomatis.');
      // The browser download request is not proof of a saved file. Await confirmation.
      return true;
      },async(error,index)=>{
        await ensureCurrent();
        if((error as any)?.zipPacking)lightCompression=true;
        setWordPairMessage(`Optimasi otomatis ZIP (${index}/2): ${lightCompression?'kompresi ringan':'memulihkan komponen yang gagal'}. Artikel dan file yang sudah selesai tetap digunakan.`);
        setZipMessage('Tidak perlu menekan tombol ulang. Pemulihan otomatis berjalan...');
        await new Promise(resolve=>setTimeout(resolve,index*2500));
        await ensureCurrent();
      });
    } catch (err: any) {
      console.error('[ZAIN.NET Link 7] Auto ZIP:', err);
      setWordPairPhase('error');
      setWordPairMessage(`ZIP belum berhasil setelah pemeriksaan/pemulihan otomatis: ${err?.message || 'Konversi gagal'}. Artikel tetap tersedia. Perbaiki kendala atau tekan Unduh Ulang ZIP untuk mencoba lagi.`);
      setZipMessage(`Paket ZIP belum siap: ${err?.message || 'Periksa server LibreOffice.'}`);
      return false;
    } finally {
      zipBusy.current = false;
      setIsDownloadingZip(false);
    }
  };

  const retryZipDownload = async () => {
    if (outputModeRef.current!=='zip'||!article || zipBusy.current || confirmBusy.current) return;
    const cached=zipReadyAssets.current;
    const templateId=articleMode==='template'?selectedJournalId:'';
    const picker=(window as any).showSaveFilePicker;
    if(cached && cached.article===article && cached.templateId===templateId && cached.thesis===sourceThesis.word && typeof picker==='function'){
      // Supported desktop browsers provide a genuine write-completion signal.
      zipBusy.current=true;setIsDownloadingZip(true);
      try{
        const handle=await picker.call(window,{suggestedName:cached.filename,types:[{description:'Paket ZIP',accept:{'application/zip':['.zip']}}]});
        await verifyDownloadReservation();
        const stream=await handle.createWritable();
        try{await stream.write(cached.blob);await stream.close();}catch(e){try{await stream.abort();}catch{}throw e;}
        if(!mountedRef.current)return;
        requestedRevision.current=articleRevision.current;setDownloadRequested(cached.filename);setWordPairPhase('requested');
        setWordPairMessage('ZIP berhasil disimpan melalui dialog penyimpanan.');
        await confirmSavedDownload(cached.filename);
      }catch(e:any){
        if(e?.name!=='AbortError'&&mountedRef.current)setConfirmError(e?.message||'Gagal menyimpan ZIP. Coba unduh kembali.');
      }finally{zipBusy.current=false;if(mountedRef.current)setIsDownloadingZip(false);}
      return;
    }
    await prepareAndDownloadZip(article, sourceThesis.word);
  };

  const confirmZipDownload = () => {
    if(downloadRequested)void confirmSavedDownload(downloadRequested);
  };

  // Handle Journal AI Generation (Multi-stage process to prevent JSON truncation/timeouts)
  const handleGenerateJournal = async (input: SkripsiInput) => {
    const original = input.originalFile;
    const templateId = articleMode === 'template' ? selectedJournalId : undefined;
    if (articleMode === 'template' && !findJournalMaster(templateId)) {
      setErrorMsg('Pilih master jurnal yang tersedia terlebih dahulu.'); return;
    }
    if(findJournalMaster(templateId)?.requiresEnglishTitle&&!journalTitleEn.trim()){setErrorMsg('Isi judul artikel dalam Bahasa Inggris terlebih dahulu.');return;}
    if (templateId==='mubtadi'&&mubtadiMasterStatus!=='ready') { setErrorMsg('Master MUBTADI belum terverifikasi. Jangan lanjutkan sebelum tersedia.'); return; }
    if(!outputMode){setErrorMsg('Pilih jenis hasil unduhan sebelum membuat artikel.');return;}
    if(outputMode==='zip'&&!original?.name.toLowerCase().endsWith('.docx')){setErrorMsg('Paket ZIP membutuhkan skripsi Word (.docx) asli.');return;}
    if (generationBusy.current) return; // Prevent double-click / duplicate charge.
    outputModeRef.current=outputMode;
    const plan=articleOutputPlan(outputMode);
    generationBusy.current = true;
    lastGenerationInput.current=input;
    setCanResumeStage3(false);
    setReferenceWarnings([]);
    const settings = JSON.stringify({
      metadata: input.metadata, footnoteStyle: input.footnoteStyle,
      pages: input.targetLengthPages, model: input.selectedModel, engineMode,
      methodology: input.methodologyType, templateId, journalTitleEn, reservationId, outputMode,
      file: original ? [original.name, original.size, original.lastModified] : null,
    });
    if (!stageCache.current || stageCache.current.rawText !== input.rawText || stageCache.current.settings !== settings) {
      stageCache.current = { rawText: input.rawText, settings };
    }
    const cached = stageCache.current;
    const totalStartedAt = Date.now();
    // Starting a genuinely new generation opens a new transaction. Merely
    // opening the module or retrying the existing ZIP does not.
    if(!cached.stage1&&!cached.stage2&&!cached.stage3)onGenerationStarted?.();
    articleRevision.current++;requestedRevision.current=-1;setActualPages(null);setReviewAccepted(false);setReviewRequired(false);setSourceNoteEvidence(input.sourceFootnotes||{});
    setSourceThesis({
      word: original?.name.toLowerCase().endsWith('.docx') ? original : null,
      pdf: original?.name.toLowerCase().endsWith('.pdf') ? original : null,
    });
    articleReadyAssets.current = null;
    measuredArticle.current = null;
    zipReadyAssets.current = null;
    setWordPairPhase('idle');
    setDownloadRequested('');setDownloadConfirmed(false);setConfirmError('');
    if(plan.thesisPdf&&original)startThesisPdfInParallel(original);
    else {thesisPdfJob.current=null;setThesisPdfStatus({status:'skipped',message:'Mode artikel Word saja — konversi PDF skripsi tidak diperlukan.'});}
    setZipMessage(plan.zip?'PDF skripsi disiapkan bersama artikel; ZIP lima file akan diunduh setelah siap.':'Hanya artikel Word (.docx) yang akan dibuat dan diunduh.');
    setIsLoading(true);
    setErrorMsg(null);

    const finishArticle = async (readyArticle: JournalArticle, needsReview: boolean) => {
      await verifyDownloadReservation();
      setArticle(readyArticle);
      setActiveTab('preview');
      setReviewRequired(needsReview);
      setGenerationStatus({ stage: 0, message: '', percent: 100 });
      if (needsReview) {
        setWordPairMessage('Artikel siap diperiksa. Periksa sumber dan konfirmasi pemeriksaan sebelum mengunduh.');
        setZipMessage('Draf tersedia dalam sesi ini. Periksa abstrak, referensi, dan catatan kaki sebelum ekspor.');
        return;
      }
      const thesisWord = original?.name.toLowerCase().endsWith('.docx') ? original : null;
      const requested = plan.zip
        ? await prepareAndDownloadZip(readyArticle, thesisWord, true)
        : await prepareWordDownload(readyArticle, true);
      if (requested) stageCache.current = null;
    };
    const generateLocal = async () => {
      setGenerationStatus({ stage: 1, percent: 20, message: 'Memeriksa akses dan membaca struktur skripsi...' });
      await verifyDownloadReservation();
      await safeFetchJson('/api/journal7/authorize-local', { method: 'POST' }, 'Verifikasi akses artikel lokal');
      setGenerationStatus({ stage: 2, percent: 50, message: 'Menyusun artikel dan mencocokkan referensi asli...' });
      const rendered = new WeakMap<JournalArticle, { word: Blob; pdf: Blob }>();
      const local = await buildLink7LocalFallback(input, {
        allowMissingEnglish: articleMode === 'template' && findJournalMaster(selectedJournalId)?.abstractLanguage === 'id-only',
        translate: async a => safeFetchJson('/api/journal7/translate-abstract-local', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ abstractId: a.abstrakIndo, keywordsId: a.keywordsIndo }),
        }, 'Penerjemah lokal'),
        status: message => setGenerationStatus({ stage: 3, percent: 85, message }),
        measure: articleMode === 'template' || !plan.articlePdf ? undefined : async candidate => {
          const thesisJob = thesisPdfJob.current;
          if (thesisJob && thesisJob.file === input.originalFile) await thesisJob.promise;
          await verifyDownloadReservation();
          const word = await buildJournalDocx(candidate);
          const pdf = await convertWordToPdf(word, 'Artikel.docx');
          const pageCount = (await PDFDocument.load(await pdf.arrayBuffer())).getPageCount();
          if (pageCount > 0) rendered.set(candidate, { word, pdf });
          return pageCount;
        },
      });
      await verifyDownloadReservation();
      const assets = rendered.get(local.article);
      if (assets) measuredArticle.current = { article: local.article, ...assets };
      stageCache.current = null;
      setSourceNoteEvidence(local.sourceFootnotes);
      setReferenceWarnings(local.warnings);
      setActualPages(local.pageCount);
      setErrorMsg(null);
      await finishArticle(local.article, local.requiresSourceReview);
    };
    try {
      if(engineMode==='local'){await generateLocal();return;}
      // Stage 1: Metadata, Abstract, Pendahuluan, Metode
      setGenerationStatus({
        stage: 1,
        message: 'Tahap 1/3: Mengekstrak Metadata, Abstrak, Pendahuluan & Metode Penelitian...',
        percent: 30,
      });

      const stage1Data = cached.stage1 ?? await safeFetchJson(
        '/api/journal7/generate-journal/stage1',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...input, templateId }),
        },
        'Tahap 1 (Pendahuluan & Metode)'
      );
      if(!stage1Data?.abstract||!stage1Data?.metadata||!['pendahuluan','metode'].every(k=>typeof stage1Data[k]==='string'&&stage1Data[k].trim().length>=100)||!(typeof stage1Data.abstract.abstrakIndo==='string'&&stage1Data.abstract.abstrakIndo.trim().length>=30)){delete cached.stage1;delete cached.stage2;delete cached.stage3;throw Error('Tahap 1 belum lengkap. Ulangi tahap 1.');}
      if(!stage1Data.abstract.abstrakEnglish?.trim()){
        stage1Data.abstract.abstrakEnglish='';stage1Data.abstract.keywordsEnglish=[];
        if(!(articleMode==='template'&&findJournalMaster(selectedJournalId)?.abstractLanguage==='id-only')){
          try{
            const a=stage1Data.abstract;
            const translated=await safeFetchJson('/api/journal7/translate-abstract-local',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({abstractId:a.abstrakIndo,keywordsId:a.keywordsIndo||[]})},'Penerjemah cadangan');
            validateAbstractTranslation(a,translated);a.abstrakEnglish=translated.abstractEn;a.keywordsEnglish=translated.keywordsEn;
          }catch{/* Optional translation must not block the Indonesian article. */}
        }
      }
      cached.stage1 = stage1Data;
      console.info(`[Link7] Tahap 1 selesai/dipulihkan pada detik ${Math.round((Date.now() - totalStartedAt) / 1000)}.`);

      // Stage 2: Hasil & Pembahasan
      setGenerationStatus({
        stage: 2,
        message: 'Tahap 2/3: Menganalisis & Menyusun Hasil Penelitian Empiris & Pembahasan Mendalam...',
        percent: 65,
      });

      const stage2Data = cached.stage2 ?? await safeFetchJson(
        '/api/journal7/generate-journal/stage2',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawText: input.rawText,
            stage1Data,
            targetLengthPages: input.targetLengthPages,
            selectedModel: input.selectedModel,
            methodologyType: input.methodologyType,
            templateId,
          }),
        },
        'Tahap 2 (Hasil & Pembahasan)'
      );
      if(!['hasil','pembahasan'].every(k=>typeof stage2Data?.[k]==='string'&&stage2Data[k].trim().length>=100)){delete cached.stage2;delete cached.stage3;throw Error('Tahap 2 belum lengkap. Ulangi tahap 2.');}
      // Also validate cached responses and responses from an older backend before stage 3.
      try { stage2Data.hasil=repairGeneratedBody(stage2Data.hasil,'Hasil'); stage2Data.pembahasan=repairGeneratedBody(stage2Data.pembahasan,'Pembahasan'); Object.assign(stage2Data,cleanArticleResults(stage2Data)); if(stage2Data.hasil.trim().length<100||stage2Data.pembahasan.trim().length<100)throw Error('Tahap 2 belum lengkap setelah validasi.'); } catch(error) { delete cached.stage2;delete cached.stage3;throw error; }
      cached.stage2 = stage2Data;
      console.info(`[Link7] Tahap 2 selesai/dipulihkan pada detik ${Math.round((Date.now() - totalStartedAt) / 1000)}.`);

      // Stage 3: Kesimpulan, Footnotes & Daftar Pustaka
      setGenerationStatus({
        stage: 3,
        message: 'Tahap 3/3: Menyusun kesimpulan dengan AI dan mencocokkan referensi asli secara lokal...',
        percent: 90,
      });

      const stage3Data = cached.stage3 ?? await safeFetchJson(
        '/api/journal7/generate-journal/stage3',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawText: input.rawText,
            stage1Data,
            stage2Data,
            footnoteStyle: input.footnoteStyle,
            selectedModel: input.selectedModel,
            methodologyType: input.methodologyType,
            templateId,
          }),
        },
        'Tahap 3 (Kesimpulan & Referensi)'
      );
      if(typeof stage3Data?.kesimpulan!=='string'||stage3Data.kesimpulan.trim().length<100||!Array.isArray(stage3Data.daftarPustaka)||!stage3Data.daftarPustaka.length||!Array.isArray(stage3Data.footnotes)){delete cached.stage3;throw Error('Tahap 3 belum lengkap. Ulangi tahap 3.');}
      cached.stage3 = stage3Data;
      setReferenceWarnings([...new Set([...(Array.isArray(stage3Data.referenceWarnings)?stage3Data.referenceWarnings.filter((v:any)=>typeof v==='string'):[]),...sourceNoteReview(input.sourceFootnotes||{})])]);
      console.info(`[Link7] Tahap 3 selesai/dipulihkan pada detik ${Math.round((Date.now() - totalStartedAt) / 1000)}.`);

      // Merge all 3 stages with authentic title resolution
      const clientTitle = (input.metadata?.judul && !isSuspiciousFilenameTitle(input.metadata.judul) && isValidThesisTitle(input.metadata.judul))
        ? input.metadata.judul.trim()
        : '';
      const stage1Title = (stage1Data.metadata?.judul && !isSuspiciousFilenameTitle(stage1Data.metadata.judul) && isValidThesisTitle(stage1Data.metadata.judul))
        ? stage1Data.metadata.judul.trim()
        : '';
      const fallbackExtracted = extractMetadataFromSkripsiText(input.rawText).judul || '';
      const resolvedTitle = stage1Title || clientTitle || fallbackExtracted || 'ARTIKEL ILMIAH HASIL PENELITIAN';

      const fullArticle: JournalArticle = {
        id: 'art_' + Date.now(),
        createdAt: new Date().toISOString(),
        metadata: {
          ...input.metadata,
          ...(stage1Data.metadata || {}),
          ...input.metadata,
          judul: clientTitle || resolvedTitle,
          nim: input.metadata?.nim || stage1Data.metadata?.nim || '',
          bulanTahun: input.metadata?.bulanTahun || stage1Data.metadata?.bulanTahun || '',
        },
        abstract: stage1Data.abstract,
        pendahuluan: stage1Data.pendahuluan,
        metode: stage1Data.metode,
        hasil: stage2Data.hasil,
        pembahasan: stage2Data.pembahasan,
        kesimpulan: stage3Data.kesimpulan,
        daftarPustaka: stage3Data.daftarPustaka || [],
        footnotes: stage3Data.footnotes || [],
        selectedModel: input.selectedModel || 'gemini-3.1-flash-lite',
        detectedMethodType: stage1Data.detectedMethodType || input.methodologyType,
        methodologyDetails: stage1Data.methodologyDetails,
      };

      if (!fullArticle.pendahuluan || !fullArticle.hasil || !fullArticle.kesimpulan) {
        throw new Error('Hasil belum lengkap. Silakan ulangi proses; sesi belum dianggap selesai.');
      }
      Object.assign(fullArticle,cleanArticleResults(fullArticle));
      assertArticleBodyStructure(fullArticle);
      const needsReview = Boolean(stage3Data.needsReferenceReview || Object.keys(input.sourceFootnotes || {}).length ||
        stage3Data.referenceWarnings?.some((msg: string) => msg.startsWith('Entri belum terstruktur')));
      await finishArticle(fullArticle, needsReview);
    } catch (err: any) {
      console.error('Generation Error:', err);
      if(engineMode==='gemini'&&isProviderFailure(err,true)&&mountedRef.current){
        try{
          await generateLocal();return;
        }catch(localError:any){setErrorMsg('Cadangan lokal belum dapat menyelesaikan artikel: '+String(localError?.message||localError)+'. Jangan membeli ulang; periksa sumber atau coba kembali.');return;}
      }
      const canResume=!!(cached.stage1&&cached.stage2&&!cached.stage3);
      setCanResumeStage3(canResume);
      setErrorMsg((err.message || 'Terjadi kesalahan saat memproses skripsi.')+(canResume?' Tahap 1 dan 2 tersimpan dalam sesi ini. Klik Ulangi Tahap 3; tidak perlu unggah ulang.':''));
    } finally {
      generationBusy.current = false;
      console.info(`[Link7] Durasi total proses yang diamati: ${Math.round((Date.now() - totalStartedAt) / 1000)} detik.`);
      setIsLoading(false);
      setGenerationStatus({ stage: 0, message: '', percent: 0 });
    }
  };

  // Handle Word Export (.docx artikel)
  const prepareWordDownload=async(ready:JournalArticle,reviewCleared=false):Promise<boolean>=>{
    if(outputModeRef.current!=='word'||wordBusy.current||zipBusy.current||confirmBusy.current)return false;
    if(!reviewCleared&&reviewRequired&&!reviewAccepted){setConfirmError('Konfirmasi pemeriksaan sumber terlebih dahulu.');return false;}
    wordBusy.current=true;
    const revision=articleRevision.current;
    setIsDownloadingDocx(true);
    setWordPairMessage('Menyiapkan artikel Word saja...');
    try {
      const formatted=await getArticleWord(ready);
      if(revision!==articleRevision.current)throw Error('Artikel berubah saat ekspor; unduh ulang.');
      const selected=articleMode==='template'?findJournalMaster(selectedJournalId):null;
      const filename=selected&&selected.abstractLanguage!=='id-only'&&(!ready.abstract.abstrakEnglish?.trim()||!ready.abstract.keywordsEnglish?.length)
        ? 'Draf_Artikel_Standar_'+makeSafeWordFileName(ready.metadata.nama)+'.docx'
        : selected
        ? 'Artikel_'+selected.name.replace(/[^a-zA-Z0-9_-]+/g,'_')+'_'+makeSafeWordFileName(ready.metadata.nama)+'.docx'
        : 'Artikel_'+makeSafeWordFileName(ready.metadata.nama)+'.docx';
      await requestDownload(formatted,filename);
      setWordPairPhase('requested');setWordPairMessage('Artikel Word telah diminta ke browser. Konfirmasi setelah file benar-benar tersimpan.');return true;
    } catch (err: any) {
      console.error('Docx Export Error:', err);
      setWordPairPhase('error');setWordPairMessage('Gagal mengunduh artikel Word: '+(err?.message||'Harap coba lagi.'));return false;
    } finally {
      wordBusy.current=false;setIsDownloadingDocx(false);
    }
  };

  const handleDownloadDocx=async()=>{if(article)await prepareWordDownload(article);};

  // ZAINNET_LINK7_AUTO_PDF_FROM_WORD_20261111
  const handleThesisWordPick = async (file?: File) => {
    if (outputModeRef.current!=='zip'||!file || zipBusy.current || confirmBusy.current || downloadConfirmed) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      setZipMessage('Berkas harus berformat Word .docx asli. Jangan hanya mengganti ekstensi.');
      return;
    }
    try{
      const nativeNotes=await readNativeSourceNotes(file);
      if(zipBusy.current||confirmBusy.current)return;
      if(Object.keys(nativeNotes).length){
        setSourceNoteEvidence(nativeNotes);
        setReviewRequired(true);
      }
    }catch(e:any){
      setZipMessage('Catatan kaki Word asli tidak dapat diperiksa: '+(e?.message||'Periksa berkas .docx.'));
      return;
    }
    invalidateExport();
    setSourceThesis(prev => ({ ...prev, word: file }));
    zipReadyAssets.current = null;
    startThesisPdfInParallel(file);
    setZipMessage(`${file.name} diterima. Konversi PDF skripsi dimulai di latar belakang.`);
  };

  // Optional fallback when Chrome blocks the automatic ZIP download.
  const handleDownloadZip = async () => {
    await retryZipDownload();
  };

  // Handle Cover CD Export (.docx)
  const handleDownloadCoverCd = async () => {
    if (!article||outputModeRef.current!=='zip') return;
    setIsDownloadingCoverCd(true);
    try {
      await verifyDownloadReservation();
      await downloadCoverCdOnly(article);
    } catch (err: any) {
      console.error('Cover CD Export Error:', err);
      alert('Gagal mengunduh Cover CD: ' + (err?.message || 'Pastikan Nama, NIM, dan Prodi terisi.'));
    } finally {
      setIsDownloadingCoverCd(false);
    }
  };

  // Open Editor Modal for a specific section
  const handleOpenSectionEditor = (sectionKey: string, sectionTitle: string, currentContent: string) => {
    setEditorModal({
      isOpen: true,
      sectionKey,
      sectionTitle,
      content: currentContent,
    });
  };

  // Save edited section
  const invalidateExport=()=>{
    articleRevision.current++;requestedRevision.current=-1;setDownloadRequested('');setDownloadConfirmed(false);setConfirmError('');setActualPages(null);setReviewAccepted(false);zipReadyAssets.current=null;articleReadyAssets.current=null;measuredArticle.current=null;templateCache.current=null;setWordPairPhase('idle');setWordPairMessage('Artikel telah direvisi. Unduh ulang versi terbaru.');
  };
  const handleSaveSection = (sectionKey: string, newContent: string) => {
    if (!article||confirmBusy.current||zipBusy.current||isDownloadingDocx||downloadConfirmed) return;
    invalidateExport();
    if(sectionKey==='daftarPustaka'){setArticle({...article,daftarPustaka:newContent.split(/\n+/).map(s=>s.trim()).filter(Boolean)});return;}
    if(sectionKey==='keywordsIndo'||sectionKey==='keywordsEnglish'){
      const keywords=[...new Set(newContent.split(/[,;\n]+/).map(value=>value.trim()).filter(Boolean))];
      setArticle({...article,abstract:{...article.abstract,[sectionKey]:keywords}});
      return;
    }

    if (
      sectionKey === 'abstract' ||
      sectionKey === 'abstrakIndo' ||
      sectionKey === 'abstrakInggris' ||
      sectionKey === 'abstrakEnglish'
    ) {
      setArticle({
        ...article,
        abstract: {
          ...article.abstract,
          ...(sectionKey === 'abstrakInggris' || sectionKey === 'abstrakEnglish'
            ? { abstrakEnglish: newContent }
            : { abstrakIndo: newContent }),
        },
      });
    } else {
      setArticle({
        ...article,
        [sectionKey]: newContent,
      });
    }
  };

  // Footnote update
  const handleUpdateFootnotes = (updatedFootnotes: FootnoteItem[]) => {
    if (!article||confirmBusy.current||zipBusy.current||isDownloadingDocx||downloadConfirmed) return;
    invalidateExport();
    setArticle({
      ...article,
      footnotes: updatedFootnotes,
    });
  };

  // During automatic ZIP preparation, show a dedicated, mobile-friendly workspace.
  // No article editor or individual download controls can interrupt this phase.
  if (isDownloadingZip || wordPairPhase === 'preparing') {
    const compression = /^Mengemas ZIP: (\d+)%$/.exec(zipMessage);
    const files = ['Skripsi Word (.docx)', 'Skripsi PDF (.pdf)', 'Artikel Word (.docx)', 'Artikel PDF (.pdf)', 'Cover CD siap print (.docx)'];
    return (
      <main className="min-h-screen bg-slate-100 px-4 py-8 sm:py-12 flex items-start justify-center font-sans text-slate-900">
        <section role="status" aria-live="polite" aria-busy="true" className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-8 text-center">
          <div className="mx-auto w-16 h-16 flex items-center justify-center rounded-full bg-blue-50 text-blue-600"><Loader2 className="w-9 h-9 animate-spin" aria-hidden="true"/></div>
          <p className="mt-5 text-xs font-bold tracking-widest text-emerald-700">PENYUSUNAN ARTIKEL SELESAI</p>
          <h1 className="mt-2 text-xl sm:text-2xl font-extrabold text-slate-900">Menyiapkan Unduhan ZIP</h1>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600">Mohon menunggu sebentar. Saat ini sistem sedang menyiapkan file skripsi PDF dan Word, artikel PDF dan Word, serta file Cover CD siap print.</p>
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4 text-left">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Isi paket lengkap 5 file</p>
            <ul className="space-y-2">{files.map(name=><li key={name} className="flex items-center gap-2 text-sm font-medium text-slate-700"><FileText size={17} className="shrink-0 text-blue-600" aria-hidden="true"/>{name}</li>)}</ul>
          </div>
          <div className="mt-5 rounded-xl bg-blue-50 border border-blue-200 p-3 text-left">
            <div className="flex items-start gap-2"><Archive size={19} className="mt-0.5 shrink-0 text-blue-700" aria-hidden="true"/><div className="min-w-0"><p className="text-sm font-bold text-blue-900 break-words">{zipMessage || wordPairMessage}</p><p className="mt-1 text-xs text-blue-800">Waktu proses ZIP: {Math.floor(zipElapsedSeconds/60)} menit {zipElapsedSeconds%60} detik</p></div></div>
            {compression ? <progress className="mt-3 h-2 w-full accent-blue-600" max={100} value={Math.min(100, Number(compression[1]))} aria-label="Progres pengemasan ZIP"/> : <div className="mt-3 h-2 rounded-full bg-blue-100 overflow-hidden" aria-hidden="true"><div className="h-full w-1/3 rounded-full bg-blue-500 animate-pulse"/></div>}
          </div>
          <p className="mt-5 text-sm font-bold text-slate-800">File ZIP akan diunduh otomatis setelah selesai.</p>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">Jangan tutup halaman, tekan tombol kembali, atau refresh selama proses berlangsung.</p>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-900 antialiased selection:bg-blue-200">
      
      {/* Global Application Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        hasArticle={!!article}
        onDownloadDocx={handleDownloadDocx}
        showWordDownload={wordOnly}
        wordOnly={wordOnly}
        onDownloadCoverCd={wordOnly?undefined:handleDownloadCoverCd}
        isDownloading={isDownloadingDocx || isDownloadingCoverCd}
        selectedModel={selectedModel}
        onSelectModel={handleSelectModel}
      />

      {/* ZAINNET_LINK7_MOBILE_AUTORETURN_V1: compact, mobile-first ZIP status. */}
      {article && (
        <section role="status" aria-live="polite" className="w-full max-w-5xl mx-auto px-3 sm:px-5 pt-3 pb-2">
          <div className="rounded-xl border border-cyan-600/60 bg-slate-900 text-white shadow-md p-3 sm:p-4 min-w-0">
            <div className="flex items-start gap-2 min-w-0">
              <span aria-hidden="true" className="text-emerald-300 text-xl shrink-0">{wordPairPhase === 'requested' ? '✓' : '📦'}</span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm sm:text-base font-bold leading-snug break-words">{wordPairPhase==='requested'?(wordOnly?'Artikel Word Siap':'ZIP 5 File Siap'):reviewRequired&&!reviewAccepted?'Pemeriksaan sumber diperlukan':wordPairPhase==='error'?(wordOnly?'Word Belum Berhasil':'ZIP Belum Berhasil'):(wordOnly?'Artikel Word':'Paket ZIP 5 File')}</h2>
                <p className="text-xs sm:text-sm text-slate-200 mt-1 break-words">{wordPairPhase === 'requested' ? 'Unduhan telah diminta. Periksa folder Download, lalu konfirmasi setelah berkas tersimpan. Jika belum ada, tekan tombol unduh ulang.' : wordPairMessage}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={wordOnly?handleDownloadDocx:retryZipDownload} disabled={isDownloadingDocx||(!wordOnly&&!sourceThesis.word)||(reviewRequired&&!reviewAccepted)||downloadConfirmed}
                className="w-full sm:w-auto min-h-11 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-bold disabled:opacity-50">
                {isDownloadingDocx?'Sedang menyiapkan...':wordOnly?'Unduh Artikel Word':wordPairPhase==='idle'?'Unduh ZIP':'Unduh Ulang ZIP'}
              </button>
              {downloadRequested && (
                <button type="button" onClick={confirmZipDownload} disabled={confirmingDownload || downloadConfirmed} className="w-full sm:w-auto min-h-11 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-sm font-bold disabled:opacity-50">
                   {downloadConfirmed?'Unduhan dikonfirmasi':confirmingDownload?'Memverifikasi transaksi...':'File Sudah Tersimpan — Selesaikan Transaksi'}
                </button>
              )}
            </div>
            {downloadRequested&&<p className="mt-2 text-xs text-cyan-200 break-words">Berkas yang diminta: {downloadRequested}</p>}
            {reviewRequired&&!reviewAccepted&&<div className="mt-3 space-y-2 text-sm"><p>Periksa daftar pustaka di pratinjau dan catatan kaki asli sebelum ekspor.</p><button type="button" onClick={()=>handleTabChange('footnotes')} className="rounded-lg border border-cyan-400 px-3 py-2 text-cyan-100">Periksa catatan kaki sumber</button></div>}
            {!wordOnly&&!sourceThesis.word&&<label className="block mt-3 text-sm">Unggah Word skripsi asli untuk ZIP lengkap<input type="file" accept=".docx" onChange={e=>void handleThesisWordPick(e.target.files?.[0])} className="block mt-2 w-full text-xs"/></label>}
            {reviewRequired&&<label className="block mt-3 text-sm"><input type="checkbox" checked={reviewAccepted} onChange={e=>setReviewAccepted(e.target.checked)}/> Saya sudah memeriksa dan melengkapi referensi serta catatan kaki berdasarkan skripsi asli.</label>}
            {actualPages!==null&&<p className="mt-2 text-sm">Jumlah halaman PDF aktual: {actualPages}. {articleMode==='template'?'Periksa batas jurnal terpilih.':'Target artikel biasa: '+(lastGenerationInput.current?.targetLengthPages||18)+' halaman (tidak dipaksa dengan mengarang data).'}</p>}
            {confirmError&&<p className="mt-2 text-xs text-red-300">{confirmError}</p>}
            <p className="mt-2 text-[11px] leading-relaxed text-slate-300">Periksa folder Download. Klik konfirmasi hanya jika file artikel atau ZIP sudah tersimpan. Jika belum berhasil, coba unduh ulang atau tutup modul untuk membatalkan transaksi saldo yang tertahan.</p>
            <details className="mt-2 text-xs text-slate-300">
              <summary className="cursor-pointer py-1">Rincian paket dan pemeriksaan</summary>
              <div className="mt-2 space-y-2 break-words">
                <p>{wordOnly?'Isi: 1 file artikel Word (.docx).':'Isi: Skripsi Word + PDF, Artikel Word + PDF, dan Cover CD Word.'}</p>
                {!wordOnly&&<p>{sourceThesis.word?`Skripsi: ${sourceThesis.word.name}`:'Skripsi Word belum tersedia.'}</p>}
                {!wordOnly&&!sourceThesis.word && <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => handleThesisWordPick(e.target.files?.[0])} className="w-full max-w-full text-xs" />}
                <p>{zipMessage}</p>
                {zipAutoFixed > 0 && <p>Perbaikan otomatis PDF: {zipAutoFixed} bagian.</p>}
                {templateWarnings.length > 0 && <p>Catatan template ({templateWarnings.length}): {templateWarnings.join('; ')}</p>}
                {zipLayoutWarnings.length > 0 && <p className="text-amber-200">Peringatan tata letak: {zipLayoutWarnings.join('; ')}</p>}
              </div>
            </details>
          </div>
        </section>
      )}

      {/* Main Workspace Body */}
      <main className="flex-1 pb-16">
        
        {/* Error Notification Bar */}
        {canResumeStage3&&!isLoading&&activeTab==='upload'&&!article&&<div className="max-w-5xl mx-auto mt-4 px-4"><button type="button" className="rounded-xl bg-blue-700 text-white px-5 py-3 text-sm font-bold" onClick={()=>{if(lastGenerationInput.current)void handleGenerateJournal(lastGenerationInput.current);}}>Ulangi Tahap 3 saja</button><p className="mt-2 text-xs text-slate-600">Hasil tahap 1 dan 2 disimpan selama halaman ini tetap terbuka. Berkas: {lastGenerationInput.current?.fileName||lastGenerationInput.current?.originalFile?.name||'teks skripsi sebelumnya'}. Gunakan tombol ini hanya untuk berkas dan pengaturan yang sama.</p></div>}
        {article&&referenceWarnings.length>0&&<div role="status" className="max-w-5xl mx-auto mt-4 px-4"><div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><details><summary className="font-semibold cursor-pointer">Pemeriksaan referensi asli ({referenceWarnings.length} catatan)</summary><ul className="list-disc pl-5 mt-2 space-y-1 break-words">{referenceWarnings.map((msg,i)=><li key={i}>{msg}</li>)}</ul></details></div></div>}
        {errorMsg && (
          <div className="max-w-5xl mx-auto mt-6 px-4">
            {errorMsg.includes('https://ai.studio/spend') || errorMsg.includes('Spending Cap') ? (
              <div className="p-5 bg-amber-50 border-2 border-amber-300 text-amber-900 rounded-2xl shadow-sm">
                <div className="flex items-start space-x-3">
                  <AlertCircle className="w-6 h-6 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-bold text-base text-amber-950 mb-1">
                      Layanan Penyusunan Artikel Sementara Terkendala
                    </h3>
                    <p className="text-sm text-amber-800 leading-relaxed mb-3">
                      Kapasitas layanan penyusunan artikel sedang terbatas. Jangan melakukan pembayaran ulang untuk transaksi yang sama; silakan hubungi pengelola ZAIN.NET.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href="https://wa.me/6285231176597"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all"
                      >
                        Hubungi Layanan ZAIN.NET &rarr;
                      </a>
                      <button
                        onClick={() => setErrorMsg(null)}
                        className="text-xs font-semibold text-amber-800 hover:text-amber-950 underline px-2 py-1"
                      >
                        Tutup Pemberitahuan
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="flex items-start sm:items-center space-x-2.5">
                  <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5 sm:mt-0" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
                <button
                  onClick={() => setErrorMsg(null)}
                  className="text-xs font-bold text-rose-700 hover:text-rose-900 hover:underline self-end sm:self-auto flex-shrink-0 px-2 py-1 rounded bg-rose-100/60 sm:bg-transparent"
                >
                  Tutup
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 1: Upload / Input Skripsi (Dihilangkan jika artikel sudah berhasil dibuat) */}
        {activeTab === 'upload' && !article && articleMode === 'choose' && (
          <section className="max-w-5xl mx-auto mt-8 p-5 bg-white rounded-2xl shadow-md">
            <h2 className="text-2xl font-bold text-slate-900">Pilih cara pembuatan artikel</h2>
            <p className="text-slate-600 mt-2 mb-5">Tentukan jenis artikel sebelum mengunggah skripsi.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button type="button" onClick={() => setArticleMode('normal')}
                className="text-left rounded-xl p-5 border-2 border-blue-200 hover:bg-blue-50 focus-visible:outline-4 focus-visible:outline-blue-400">
                <span className="block text-lg font-bold">1. Buat Artikel Biasa</span>
                <span className="block text-sm mt-2 text-slate-600">Tetap menggunakan layanan penyusunan Link 7 dan aturan artikel standar seperti sebelumnya.</span>
              </button>
              <button type="button" onClick={() => setArticleMode('template')}
                className="text-left rounded-xl p-5 border-2 border-emerald-300 hover:bg-emerald-50 focus-visible:outline-4 focus-visible:outline-emerald-400">
                <span className="block text-lg font-bold">2. Buat Artikel dengan Template</span>
                <span className="block text-sm mt-2 text-slate-600">Pilih fakultas, lalu template jurnal sesuai program studi Anda.</span>
              </button>
            </div>
          </section>
        )}
        {activeTab === 'upload' && !article && articleMode === 'template' && (
          <section className="max-w-5xl mx-auto mt-6 p-5 bg-white rounded-2xl shadow-sm border border-emerald-200">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-xl font-bold">Pilih Template Jurnal ({JOURNAL_MASTER_CATALOG.length} jurnal)</h2>
              <button type="button" onClick={() => { setArticleMode('choose'); setJournalFaculty(''); setSelectedJournalId(''); templateCache.current=null; }}
                className="text-sm text-blue-700 underline">Kembali ke pilihan</button>
            </div>
            <JournalFacultyPicker faculty={journalFaculty} journalId={selectedJournalId} disabled={isLoading}
              onFaculty={faculty=>{setJournalTitleEn('');setJournalFaculty(faculty);setSelectedJournalId('');setMubtadiMasterStatus('checking');templateCache.current=null;}}
              onJournal={id=>{setJournalTitleEn('');setSelectedJournalId(id);setMubtadiMasterStatus('checking');templateCache.current=null;}}/>
            {findJournalMaster(selectedJournalId)?.requiresEnglishTitle&&<label className="mt-4 block text-sm font-bold">Judul artikel Bahasa Inggris (wajib)<input value={journalTitleEn} onChange={e=>{setJournalTitleEn(e.target.value);templateCache.current=null;}} disabled={isLoading} className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal" placeholder="Masukkan terjemahan judul yang sudah diperiksa"/></label>}
            {findJournalMaster(selectedJournalId) && (
              <div className="mt-3 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-slate-700">
                <p><strong>Font:</strong> {findJournalMaster(selectedJournalId)?.bodyFont} {findJournalMaster(selectedJournalId)?.bodySize || ''} pt</p>
                <p><strong>Aturan:</strong> {findJournalMaster(selectedJournalId)?.note}</p>
                <a target="_blank" rel="noreferrer" className="text-blue-700 underline" download
                  href={`${import.meta.env.BASE_URL}articleTemplates/${findJournalMaster(selectedJournalId)?.docx}`}>
                  {findJournalMaster(selectedJournalId)?.bundleEntry?'Unduh paket enam master (ZIP)':'Lihat/unduh master DOCX asli'}
                </a>
              </div>
            )}
            <p className="text-xs mt-3 text-amber-800">Naskah disusun otomatis berdasarkan skripsi. Master asli dipakai untuk format Word; hasil wajib diperiksa karena tidak semua format jurnal dapat dijamin identik.</p>
            {selectedJournalId==='mubtadi'&&mubtadiMasterStatus!=='ready'&&<p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{mubtadiMasterStatus==='checking'?'Memeriksa master Word MUBTADI 2026...':'Master MUBTADI 2026 belum tersedia atau belum cocok dengan file asli. Pilih template lain atau hubungi admin. Pembuatan artikel belum dimulai.'}</p>}
            {!selectedJournalId && <p className="text-sm mt-2 text-rose-700">Pilih fakultas lalu template jurnal agar menu unggah skripsi terbuka.</p>}
          </section>
        )}
        {activeTab === 'upload' && !article && (articleMode === 'normal' || (articleMode === 'template' && !!selectedJournalId && (!findJournalMaster(selectedJournalId)?.requiresEnglishTitle || !!journalTitleEn.trim()) && (selectedJournalId!=='mubtadi'||mubtadiMasterStatus==='ready'))) && (
          <div>
            {articleMode === 'normal' && (
              <button type="button" onClick={() => setArticleMode('choose')}
                className="block max-w-5xl mx-auto my-3 text-sm font-medium text-blue-700 underline">
                Ganti mode artikel
              </button>
            )}
          <section className="max-w-5xl mx-auto my-4 px-4">
            <fieldset disabled={isLoading} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <legend className="px-2 font-bold text-slate-900">Pilih mesin dan hasil unduhan sebelum membuat artikel</legend>
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm"><strong>Mesin penyusun artikel</strong><div className="mt-2 flex flex-wrap gap-4"><label><input type="radio" name="article-engine" checked={engineMode==='local'} onChange={()=>setEngineMode('local')} className="mr-2"/>Lokal (default)</label><label><input type="radio" name="article-engine" checked={engineMode==='gemini'} onChange={()=>setEngineMode('gemini')} className="mr-2"/>Gemini (opsional)</label></div><p className="text-xs mt-2">Mesin lokal menyusun artikel dari paragraf asli. Jika abstrak atau rujukan perlu diperiksa, pratinjau akan tampil sebelum unduhan.</p></div>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className={'cursor-pointer rounded-xl border-2 p-4 '+(outputMode==='word'?'border-blue-600 bg-blue-50':'border-slate-200')}>
                  <input type="radio" name="article-output" checked={outputMode==='word'} onChange={()=>setOutputMode('word')} className="mr-2 accent-blue-600"/>
                  <strong>Artikel Word saja (.docx)</strong><p className="mt-2 text-xs text-slate-600">1 file artikel. Tanpa konversi PDF skripsi, Cover CD, atau ZIP.</p>
                </label>
                <label className={'cursor-pointer rounded-xl border-2 p-4 '+(outputMode==='zip'?'border-emerald-600 bg-emerald-50':'border-slate-200')}>
                  <input type="radio" name="article-output" checked={outputMode==='zip'} onChange={()=>setOutputMode('zip')} className="mr-2 accent-emerald-600"/>
                  <strong>Paket lengkap 5 file (.zip)</strong><p className="mt-2 text-xs text-slate-600">Skripsi Word + PDF, artikel Word + PDF, dan Cover CD Word. Memerlukan skripsi DOCX asli.</p>
                </label>
              </div>
              <p className="text-xs text-slate-500 mt-3">Pilih salah satu. Pemeriksaan referensi dan konfirmasi unduhan tetap berlaku.</p>
            </fieldset>
          </section>
          {outputMode&&<SkripsiUploader
            outputMode={outputMode}
            onSubmit={handleGenerateJournal}
            isLoading={isLoading}
            generationStatus={{
              ...generationStatus,
              message: isLoading ? `${generationStatus.message} (${elapsedSeconds} detik berjalan)` : generationStatus.message,
            }}
            thesisPdfStatus={wordOnly?undefined:thesisPdfStatus}
            selectedModel={selectedModel}
            onSelectModel={handleSelectModel}
          />}
          </div>
        )}

        {/* Tab 2: Journal Article Preview & Editor */}
        {activeTab === 'preview' && article && (
          <JournalPreview
            article={article}
            onUpdateArticle={updated=>{if(!confirmBusy.current&&!zipBusy.current&&!isDownloadingDocx&&!downloadConfirmed){invalidateExport();setArticle(updated);}}}
            actualPages={actualPages}
            onDownloadDocx={handleDownloadDocx}
            showWordDownload={wordOnly}
            onDownloadCoverCd={wordOnly?undefined:handleDownloadCoverCd}
            onDownloadBundle={wordOnly?undefined:handleDownloadZip}
            isDownloading={isDownloadingDocx}
            isDownloadingCoverCd={isDownloadingCoverCd}
            isDownloadingBundle={isDownloadingZip}
            onEditSection={handleOpenSectionEditor}
          />
        )}

        {/* Tab 3: Footnote Manager */}
        {activeTab === 'footnotes' && article && (
          <FootnoteManager
            sourceNotes={sourceNoteEvidence}
            reservationId={reservationId}
            footnoteStyle={lastGenerationInput.current?.footnoteStyle}
            footnotes={article.footnotes || []}
            onUpdateFootnotes={handleUpdateFootnotes}
            article={article}
          />
        )}
      </main>

      {/* Section Editor Modal */}
      {article && (
        <SectionEditorModal
          isOpen={editorModal.isOpen}
          onClose={() => setEditorModal({ ...editorModal, isOpen: false })}
          sectionTitle={editorModal.sectionTitle}
          sectionKey={editorModal.sectionKey}
          initialContent={editorModal.content}
          contextTitle={article.metadata.judul}
          selectedModel={article.selectedModel}
          onSave={handleSaveSection}
        />
      )}

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <p>
          ZAIN.NET • Aplikasi Pembuat Artikel Ilmiah Skripsi (IAIN Madura) + Cover CD Word • Sesuai Kaidah Jurnal (Times New Roman 12pt, Spasi 1.5, Margins 3cm & Footnote) • Dikelola melalui sistem pemrosesan akademik ZAIN.NET
        </p>
      </footer>
    </div>
  );
}
