import {chooseDownloadableWord,buildEditableRecoveryDraft,issueText,assertUsableWord} from './utils/draftDownload';
import {ArticleProcessingBanner} from './components/ArticleProcessingBanner';
import {translateInBrowser} from './utils/localAbstractTranslation';
import {isEntitlementFailure} from './utils/geminiPlan';
import {matchProgram,resolveAutoProgram,requiresArticleCover} from './utils/autoJournal';
import {exportReadiness} from './utils/exportReadiness';
import {sanitizePublicServiceText,summarizeArticleWarnings} from './utils/publicCopy';
import {syncArticleReferences} from './utils/referenceSync';
import {articleOutputPlan,matchesArticleOutputs,dispatchArticleOutputs,type DownloadAsset,type ArticleOutputMode} from './utils/outputMode';
import {recoverZip,waitForBackendRecovery} from './utils/zipRecovery';
import {buildLink7LocalFallback,missingArticleSections} from './utils/link7LocalFallback';
import React, { useState, useRef, useEffect } from 'react';
import { Header } from './components/Header';
import { SkripsiUploader } from './components/SkripsiUploader';
import { JournalPreview } from './components/JournalPreview';
import { SectionEditorModal } from './components/SectionEditorModal';
import { FootnoteManager } from './components/FootnoteManager';
import { SkripsiInput, JournalArticle, FootnoteItem } from './types/journal';
import { buildJournalDocx } from './utils/docxExport';
import { PDFDocument } from 'pdf-lib';
import { triggerBundleDownload, downloadCoverCdOnly, buildFiveFileBundle, prepareArticleAndCoverFiles, convertWordToPdf } from './utils/bundleExport';
import { buildCoverCdDocx } from './utils/coverCdExport';
import { database } from '../storage/client'; // ZAINNET_LINK7_QUOTA_SERVER_GUARD_20261112
import { AlertCircle } from 'lucide-react';
import { JOURNAL_MASTER_CATALOG, findJournalMaster } from './data/journalTemplatesCatalog';
import { JournalFacultyPicker } from './JournalFacultyPicker';
import { buildTemplateArticleWord,verifyAdditionalJournalsReady } from './utils/journalTemplateService';
import { sha256Hex } from './utils/sha256Compat';
import {readNativeSourceNotes} from './utils/sourceNotes';

interface JournalConverterAppProps {
  onGenerationStarted?: () => void;
  onArticleComplete?: (fileName: string) => boolean | void | Promise<boolean | void>;
  reservationId?: string;
  onDownloadsConfirmed?: () => void;
  isAdmin?: boolean;
}

// ZAINNET_LINK7_DOWNLOAD_SYNC_FIX_20261112
export default function App({ onGenerationStarted, onArticleComplete, onDownloadsConfirmed, reservationId, isAdmin=false }: JournalConverterAppProps) {
  const [activeTab, setActiveTab] = useState<'upload' | 'preview' | 'footnotes'>('upload');
  const [article, setArticle] = useState<JournalArticle | null>(null);
  const mountedRef=useRef(true);
  useEffect(()=>{mountedRef.current=true;return()=>{mountedRef.current=false;};},[]);
  const [downloadRequested,setDownloadRequested]=useState('');
  // Browser dispatch is not a signal that the device finished saving a file.
  const [showDownloadScreen,setShowDownloadScreen]=useState(false);
  const [autoReturnPaused,setAutoReturnPaused]=useState(false);
  const articleRevision=useRef(0);
  const requestedRevision=useRef(-1);
  const [actualPages,setActualPages]=useState<number|null>(null);
  const [sourceNoteEvidence,setSourceNoteEvidence]=useState<Record<string,string>>({});
  const [reviewRequired,setReviewRequired]=useState(false);
  const readyDownload=useRef<{assets:DownloadAsset[];revision:number}|null>(null);
  const [downloadConfirmed,setDownloadConfirmed]=useState(false);
  const [manualAssets,setManualAssets]=useState<{url:string;filename:string}[]>([]);
  const manualUrls=useRef<string[]>([]);
  const clearManualAsset=()=>{manualUrls.current.forEach(url=>URL.revokeObjectURL(url));manualUrls.current=[];setManualAssets([]);};
  useEffect(()=>()=>{manualUrls.current.forEach(url=>URL.revokeObjectURL(url));},[]);
  const [exportError,setExportError]=useState('');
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
  const requestDownload=async(blob:Blob,filename:string)=>requestDownloadAssets([{blob,filename}]);
  const requestDownloadAssets=async(assets:DownloadAsset[])=>{
    if(!assets.length||assets.some(a=>!a.blob.size))throw new Error('Berkas kosong.');
    const filenames=assets.map(a=>a.filename);
    if(!outputModeRef.current||!matchesArticleOutputs(outputModeRef.current,filenames,articleCoverRef.current))throw Error('Berkas tidak sesuai pilihan hasil unduhan.');
    const revision=articleRevision.current;
    await verifyDownloadReservation();
    if(revision!==articleRevision.current)throw Error('Artikel berubah; buat ulang file terbaru.');
    // Retain validated bytes before asking the browser to dispatch a download.
    readyDownload.current={assets,revision};
    clearManualAsset();
    const links=assets.map(a=>({url:URL.createObjectURL(a.blob),filename:a.filename}));
    manualUrls.current=links.map(a=>a.url);setManualAssets(links);
    dispatchArticleOutputs(assets,triggerBundleDownload);
    requestedRevision.current=revision;
    setDownloadRequested(filenames.join(' + '));
    setShowDownloadScreen(true);
    setConfirmError('');
    await completeRequestedDownload(filenames);
  };
  const completeRequestedDownload=async(filenames:string[])=>{
    if(!filenames.length||confirmBusy.current||downloadConfirmed)return;
    if(!outputModeRef.current||!matchesArticleOutputs(outputModeRef.current,filenames,articleCoverRef.current)){setConfirmError('Berkas tidak sesuai pilihan hasil unduhan.');return;}
    const filename=filenames.join(' + ');
    if(requestedRevision.current!==articleRevision.current){setConfirmError('Artikel telah direvisi. Unduh file terbaru.');return;}
    confirmBusy.current=true;setConfirmingDownload(true);setConfirmError('');
    try{
      const ok=await onArticleComplete?.(filename);
      if(ok===false)throw new Error('Transaksi belum tersimpan. Gunakan Unduh Ulang untuk mencoba sesi yang sama.');
      if(mountedRef.current)setDownloadConfirmed(true);
    }catch(e:any){if(mountedRef.current)setConfirmError(e?.message||'Gagal menyimpan transaksi.');}
    finally{confirmBusy.current=false;if(mountedRef.current)setConfirmingDownload(false);}
  };
  // ZAINNET_LINK7_DUA_MODE_TEMPLATE_V1
  const [outputMode,setOutputMode]=useState<ArticleOutputMode|''>('');
  const outputModeRef=useRef<ArticleOutputMode|null>(null);
  const wordOnly=outputMode==='word';
  const libraryPackage=outputMode==='zip-split'&&isAdmin;
  useEffect(()=>{
    if(!isAdmin&&outputMode==='zip-split'){
      setOutputMode('');
      outputModeRef.current=null;
    }
  },[isAdmin,outputMode]);
  const articleCoverRef=useRef(false);
  const wordBusy=useRef(false);
  const [articleMode, setArticleMode] = useState<'choose' | 'normal' | 'template'>('template');
  const [autoTemplate,setAutoTemplate]=useState(true);
  const [programEvidence,setProgramEvidence]=useState({prodi:'',coverProdi:'',hasSource:false,confirmed:false,articleCover:false});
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
  const detectedProgram=resolveAutoProgram(programEvidence);
  const autoJournalId=detectedProgram?.templateId||'';
  const wordWithCover=wordOnly&&(article?articleCoverRef.current:programEvidence.hasSource&&programEvidence.articleCover);
  const selectedMaster=findJournalMaster(selectedJournalId);
  const [additionalReady,setAdditionalReady]=useState<{id:string;status:'checking'|'ready'|'missing'}>({id:'',status:'checking'});
  useEffect(()=>{
    if(articleMode!=='template'||!autoTemplate)return;
    setSelectedJournalId(autoJournalId);
    setJournalFaculty(detectedProgram?.faculty||'');
    setJournalTitleEn('');
  },[articleMode,autoTemplate,autoJournalId,detectedProgram?.faculty]);
  useEffect(()=>{
    if(!selectedMaster?.bundleEntry)return;
    let active=true;const id=selectedMaster.id;
    setAdditionalReady({id,status:'checking'});
    verifyAdditionalJournalsReady().then(()=>{if(active)setAdditionalReady({id,status:'ready'});}).catch(()=>{if(active)setAdditionalReady({id,status:'missing'});});
    return()=>{active=false;};
  },[selectedMaster?.id]);
  const templateBlock=articleMode!=='template'?'':!programEvidence.hasSource?'Unggah skripsi terlebih dahulu.':
    autoTemplate&&(!autoJournalId||selectedJournalId!==autoJournalId)?(detectedProgram?'Template '+detectedProgram.name+' belum tersedia. Pilih manual atau artikel biasa.':'Prodi cover belum terverifikasi atau belum cocok dengan katalog. Periksa dan konfirmasi prodi, atau pilih manual.'):
    !selectedMaster?.hasMaster?'Pilih template jurnal yang tersedia.':
    selectedMaster.id==='mubtadi'&&mubtadiMasterStatus!=='ready'?'Master MUBTADI belum terverifikasi.':
    selectedMaster.bundleEntry&&(additionalReady.id!==selectedMaster.id||additionalReady.status!=='ready')?'Paket master jurnal belum terverifikasi.':'';
  const [templateWarnings, setTemplateWarnings] = useState<string[]>([]);
  const templateCache = useRef<{ key: string; blob: Blob } | null>(null);

  const readiness=(a:JournalArticle)=>exportReadiness(a,articleMode!=='template'||findJournalMaster(selectedJournalId)?.abstractLanguage!=='id-only');
  const exportWordInfo=useRef(new WeakMap<Blob,{draft:boolean;fallback:boolean;warnings:string[]}>());
  const publishWordInfo=(blob:Blob)=>{const info=exportWordInfo.current.get(blob);if(info)setTemplateWarnings(info.warnings);return info;};
  // Cache title translation per source so page fitting and ZIP export do not
  // repeat network calls. Never label untranslated Indonesian as English.
  const translatedTitleCache=useRef<{key:string;promise:Promise<string>}|null>(null);
  const resolveEnglishTitle=async(a:JournalArticle):Promise<string>=>{
    if(articleMode!=='template'||!findJournalMaster(selectedJournalId)?.requiresEnglishTitle)return journalTitleEn.trim();
    const source=a.metadata.judul?.trim()||'';
    const supplied=journalTitleEn.trim()||a.metadata.judulEnglish?.trim()||'';
    if(supplied&&supplied.toLowerCase()!==source.toLowerCase())return supplied;
    if(!source)return '';
    const key=selectedJournalId+':'+source;
    if(translatedTitleCache.current?.key===key)return translatedTitleCache.current.promise;
    const promise=(async()=>{
      const normalize=(s:string)=>s.replace(/\s+/g,' ').trim();
      const numbers=(s:string)=>(s.match(/\d+/g)||[]).sort().join('|');
      const validate=(value:unknown)=>{
        if(typeof value!=='string')throw Error('Judul Inggris kosong.');
        const title=normalize(value);
        if(!title||title.toLowerCase()===normalize(source).toLowerCase()||numbers(title)!==numbers(source))throw Error('Terjemahan judul belum valid.');
        return title;
      };
      const payload={abstractId:source,keywordsId:[]};
      const translateServer=async(endpoint:string,timeout:number)=>validate((await safeFetchJson(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)},'Penerjemahan judul artikel',1,timeout))?.abstractEn);
      const attempts=[
        ...(source.length>=20?[()=>translateServer('/api/journal7/translate-abstract-gemini',25000)]:[]),
        async()=>validate((await translateInBrowser({abstrakIndo:source,keywordsIndo:[],abstrakEnglish:'',keywordsEnglish:[]})).abstractEn),
        ...(source.length>=20?[()=>translateServer('/api/journal7/translate-abstract-local',30000)]:[]),
      ];
      for(const attempt of attempts){try{return await attempt();}catch(error){if(isEntitlementFailure(error))throw error;}}
      return '';
    })();
    translatedTitleCache.current={key,promise};
    return promise;
  };
  const getArticleWord = async (readyArticle: JournalArticle): Promise<Blob> => {
    const quality=readiness(readyArticle);
    const titleEn=await resolveEnglishTitle(readyArticle);
    const key=articleMode+':'+selectedJournalId+':'+titleEn+':'+JSON.stringify(readyArticle);
    if(templateCache.current?.key===key){publishWordInfo(templateCache.current.blob);return templateCache.current.blob;}
    const standard=async()=>({blob:await buildJournalDocx(readyArticle),warnings:[] as string[],draft:quality.draft});
    const formatted=articleMode==='template'
      ? await buildTemplateArticleWord(readyArticle,selectedJournalId,titleEn)
      : await chooseDownloadableWord(
          standard,
          async reason=>{
            const warnings=['Ekspor Word utama gagal; file cadangan digunakan.'];
            try{const recovered=await standard();await assertUsableWord(recovered.blob);return {...recovered,warnings};}
            catch(error){return {blob:await buildEditableRecoveryDraft(readyArticle),warnings:[...warnings,'Draf pemulihan: posisi catatan kaki tidak dijamin; nomor dan teks asli dipertahankan. '+issueText(error)]};}
          });
    if(articleMode==='template'&&formatted.templateApplied!==true)throw Error('Master jurnal tidak berhasil diterapkan. Unduhan standar tidak akan diberikan sebagai pengganti template.');
    await assertUsableWord(formatted.blob);
    const info={draft:quality.draft||!!formatted.draft,fallback:!!formatted.fallback,warnings:[...new Set([...quality.warnings,...formatted.warnings])]};
    exportWordInfo.current.set(formatted.blob,info);
    templateCache.current={key,blob:formatted.blob};
    publishWordInfo(formatted.blob);
    return formatted.blob;
  };

  const handleTabChange = (tab: 'upload' | 'preview' | 'footnotes') => {
    // Cegah kembali ke menu unggah skripsi jika naskah artikel sudah berhasil dibuat
    if (article && tab === 'upload') {
      return;
    }
    setActiveTab(tab);
  };
  const generationBusy = useRef(false);
  const lastGenerationInput=useRef<SkripsiInput|null>(null);
  const [referenceWarnings,setReferenceWarnings]=useState<string[]>([]);
  useEffect(()=>{lastGenerationInput.current=null;},[articleMode,selectedJournalId,journalTitleEn,reservationId]);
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
  // Browser download dispatch is not proof of OS file persistence. Keep a retry in this session.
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
  const measuredArticle = useRef<{ article: JournalArticle; templateId: string; word: Blob; pdf: Blob } | null>(null);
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
    maxRetries = 1, // Never duplicate expensive POST stage requests on uncertain network errors.
    timeoutMs = 95000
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
          const controller=new AbortController();const deadline=setTimeout(()=>controller.abort(),timeoutMs);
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
  const prepareAndDownloadZip = async (readyArticle: JournalArticle, originalWord: File | null): Promise<boolean> => {
    if (zipBusy.current||(outputModeRef.current!=='zip'&&outputModeRef.current!=='zip-split')||(outputModeRef.current==='zip-split'&&!isAdmin)) return false;
    if (!originalWord) {
      setWordPairPhase('error');
      setWordPairMessage('ZIP otomatis membutuhkan skripsi Word .docx asli. Unggah Word pada panel paket lalu pilih Unduh Ulang ZIP; proses penyusunan tidak perlu diulang.');
      return false;
    }
    zipBusy.current = true;
    setIsDownloadingZip(true);
    setWordPairPhase('preparing');
    setWordPairMessage(libraryPackage?'Artikel selesai. Menyiapkan folder CD dan PERPUS otomatis...':'Artikel selesai. Menyiapkan 5 file dan mengunduh satu ZIP otomatis...');
    setZipMessage('');
    const templateId = articleMode === 'template' ? selectedJournalId : '';
    const revision=articleRevision.current;
    const ensureCurrent=async()=>{if(outputModeRef.current==='zip-split'&&!isAdmin)throw Error('Paket pemisahan file hanya tersedia untuk administrator.');await verifyDownloadReservation();if(revision!==articleRevision.current)throw Error('Artikel berubah; buat ulang file terbaru.');};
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
        const measured = measuredArticle.current?.templateId === templateId && measuredArticle.current.article === readyArticle ? measuredArticle.current : null;
        readiness(readyArticle);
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
        { thesisPdf: existingThesisPdf, articlePdf: assets.pdf, coverWord: assets.cover, lightCompression, draftArticle:readiness(readyArticle).draft||!!publishWordInfo(assets.word)?.draft, includeLibrary:outputModeRef.current==='zip-split' },
      );
      setZipLayoutWarnings(layoutWarnings);
      setZipAutoFixed(n=>Math.max(n,fixedCount+autoFixedCount));
      await ensureCurrent();
      zipReadyAssets.current = { article: readyArticle, templateId, thesis: originalWord, blob, filename };
      await requestDownload(blob, filename);
      setWordPairPhase('requested');
      setWordPairMessage(`ZIP ${libraryPackage?'CD + PERPUS':'5 file'} sudah dibuat dan unduhannya diminta otomatis: ${filename}. Periksa folder Download. Bila Chrome memblokirnya, tekan Unduh Ulang ZIP tanpa memulai penyusunan ulang.`);
      setZipMessage('ZIP selesai dibuat. Tidak ada unduhan Word/PDF terpisah yang berjalan otomatis.');
      // The transaction uses the browser dispatch signal, not OS file persistence.
      return true;
      },async(error,index)=>{
        await ensureCurrent();
        if((error as any)?.zipPacking)lightCompression=true;
        setWordPairMessage(`Optimasi otomatis ZIP (${index}/2): ${lightCompression?'kompresi ringan':'memulihkan komponen yang gagal'}. Artikel dan file yang sudah selesai tetap digunakan.`);
        setZipMessage('Tidak perlu menekan tombol ulang. Pemulihan otomatis berjalan...');
        if((error as any)?.zipPacking)await new Promise(resolve=>setTimeout(resolve,index*1500));
        else {
          setZipMessage('Menunggu layanan pemrosesan kembali siap; artikel tidak disusun ulang...');
          await waitForBackendRecovery(async()=>{
            const response=await fetch('/api/journal7/health',{cache:'no-store',signal:AbortSignal.timeout(5000)});
            if(!response.ok)return false;
            const status=await response.json();return status?.status==='ok'&&status?.resourceBusy!==true;
          },ms=>new Promise(resolve=>setTimeout(resolve,ms)));
          await new Promise(resolve=>setTimeout(resolve,index*2000));
        }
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

  const retryReadyDownload=async():Promise<boolean>=>{
    const cached=readyDownload.current;
    if(!cached||cached.revision!==articleRevision.current||(outputModeRef.current==='zip-split'&&!isAdmin)||!matchesArticleOutputs(outputModeRef.current!,cached.assets.map(a=>a.filename),articleCoverRef.current))return false;
    if(confirmBusy.current||wordBusy.current||zipBusy.current)return true;
    try {
      if(!downloadConfirmed)await verifyDownloadReservation();
      dispatchArticleOutputs(cached.assets,triggerBundleDownload);
      const filenames=cached.assets.map(a=>a.filename);
      requestedRevision.current=cached.revision;
      setDownloadRequested(filenames.join(' + '));
      setShowDownloadScreen(true);
      if(!downloadConfirmed)await completeRequestedDownload(filenames);
    }catch(e:any){setConfirmError(e?.message||'Gagal mengunduh ulang berkas.');}
    return true;
  };
  const retryZipDownload = async () => {
    if ((outputModeRef.current!=='zip'&&outputModeRef.current!=='zip-split')||(outputModeRef.current==='zip-split'&&!isAdmin)||!article || zipBusy.current || confirmBusy.current) return;
    if(await retryReadyDownload())return;
    if(!downloadConfirmed)await prepareAndDownloadZip(article, sourceThesis.word);
  };

  // Handle Journal AI Generation (Multi-stage process to prevent JSON truncation/timeouts)
  const handleGenerateJournal = async (input: SkripsiInput) => {
    if(templateBlock){setErrorMsg(templateBlock);return;}
    if(articleMode==='template'&&autoTemplate&&matchProgram(input.metadata.prodi)?.templateId!==selectedJournalId){setErrorMsg('Prodi berubah. Periksa template otomatis sebelum membuat artikel.');return;}
    const original = input.originalFile;
    const templateId = articleMode === 'template' ? selectedJournalId : undefined;
    if (articleMode === 'template' && !findJournalMaster(templateId)) {
      setErrorMsg('Pilih master jurnal yang tersedia terlebih dahulu.'); return;
    }
    if (templateId==='mubtadi'&&mubtadiMasterStatus!=='ready') { setErrorMsg('Master MUBTADI belum terverifikasi. Jangan lanjutkan sebelum tersedia.'); return; }
    if(!outputMode){setErrorMsg('Pilih jenis hasil unduhan sebelum membuat artikel.');return;}
    if(outputMode==='zip-split'&&!isAdmin){setErrorMsg('Pilihan paket pemisahan file hanya tersedia untuk administrator.');return;}
    if(outputMode!=='word'&&!original?.name.toLowerCase().endsWith('.docx')){setErrorMsg('Paket ZIP membutuhkan skripsi Word (.docx) asli.');return;}
    if (generationBusy.current || confirmBusy.current || downloadConfirmed) return; // Prevent double-click / duplicate charge.
    const includeCover=outputMode==='word'&&requiresArticleCover(input.rawText,input.metadata.prodi);
    if(includeCover&&(!/^\d{7,15}$/.test(input.metadata.nim||'')||!input.metadata.judul?.trim()||! /^(?:JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+(?:19|20)\d{2}$/i.test(input.metadata.bulanTahun||''))){setErrorMsg('Lengkapi NIM, judul serta bulan dan tahun asli untuk Cover CD.');return;}
    articleCoverRef.current=includeCover;
    outputModeRef.current=outputMode;
    const plan=articleOutputPlan(outputMode,includeCover);
    generationBusy.current = true;
    lastGenerationInput.current=input;
    translatedTitleCache.current=null;
    setReferenceWarnings([]);setTemplateWarnings([]);
    const totalStartedAt = Date.now();
    // Starting a genuinely new generation opens a new transaction. Merely
    // opening the module or retrying the existing ZIP does not.
    onGenerationStarted?.();
    articleRevision.current++;requestedRevision.current=-1;setActualPages(null);clearManualAsset();setExportError('');readyDownload.current=null;setReviewRequired(false);setSourceNoteEvidence(input.sourceFootnotes||{});
    setSourceThesis({
      word: original?.name.toLowerCase().endsWith('.docx') ? original : null,
      pdf: original?.name.toLowerCase().endsWith('.pdf') ? original : null,
    });
    articleReadyAssets.current = null;
    measuredArticle.current = null;
    zipReadyAssets.current = null;
    setWordPairPhase('idle');
    setAutoReturnPaused(false);setShowDownloadScreen(false);setDownloadRequested('');setDownloadConfirmed(false);setConfirmError('');
    if(plan.thesisPdf&&original){thesisPdfJob.current=null;setThesisPdfStatus({status:'idle',message:'PDF skripsi disiapkan setelah penyusunan artikel.'});}
    else {thesisPdfJob.current=null;setThesisPdfStatus({status:'skipped',message:'Mode artikel Word saja — konversi PDF skripsi tidak diperlukan.'});}
    setZipMessage(plan.zip?(libraryPackage?'PDF skripsi dan artikel disiapkan berurutan; folder CD dan PERPUS dikemas setelah siap.':'PDF skripsi dan artikel disiapkan berurutan; ZIP lima file diunduh setelah siap.'):(includeCover?'Artikel Word dan Cover CD disiapkan sebagai dua file DOCX terpisah.':'Hanya artikel Word (.docx) yang akan dibuat dan diunduh.'));
    setIsLoading(true);
    setErrorMsg(null);

    const finishArticle = async (readyArticle: JournalArticle, needsReview: boolean) => {
      await verifyDownloadReservation();
      setArticle(readyArticle);
      setActiveTab('preview');
      setReviewRequired(needsReview);
      setGenerationStatus({ stage: 0, message: '', percent: 100 });
      const thesisWord = original?.name.toLowerCase().endsWith('.docx') ? original : null;
      if(plan.zip)await prepareAndDownloadZip(readyArticle, thesisWord);
      else await prepareWordDownload(readyArticle);
    };
    const generateLocal = async () => {
      setGenerationStatus({ stage: 1, percent: 20, message: 'Memeriksa akses dan membaca struktur skripsi...' });
      await verifyDownloadReservation();
      await safeFetchJson('/api/journal7/authorize-local', { method: 'POST' }, 'Verifikasi akses penyusunan artikel');
      setGenerationStatus({ stage: 2, percent: 50, message: 'Menyusun artikel dan mencocokkan referensi asli...' });
      const rendered = new WeakMap<JournalArticle, { word: Blob; pdf: Blob }>();
      const local = await buildLink7LocalFallback({...input,selectedModel:'local-link7'}, {
        simpleExtractive:true,academicQuality:true,journalId:templateId,abstractWords:findJournalMaster(templateId||'')?.abstractWords,
        geminiPlan: async candidates => safeFetchJson('/api/journal7/gemini-oregon-plan', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({candidates})}, 'Pemeriksaan struktur artikel',1,85000),
        allowMissingEnglish: articleMode === 'template' && findJournalMaster(selectedJournalId)?.abstractLanguage === 'id-only',
        geminiTranslate: async a => safeFetchJson('/api/journal7/translate-abstract-gemini', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({abstractId:a.abstrakIndo,keywordsId:a.keywordsIndo})},'Penerjemahan abstrak',1,40000),
        translate: async a => safeFetchJson('/api/journal7/translate-abstract-local', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ abstractId: a.abstrakIndo, keywordsId: a.keywordsIndo }),
        }, 'Penerjemahan cadangan'),
        status: message => setGenerationStatus({ stage: 3, percent: 85, message }),
        measure: async candidate => {
          const thesisJob = thesisPdfJob.current;
          if (thesisJob && thesisJob.file === input.originalFile) await thesisJob.promise;
          await verifyDownloadReservation();
          const word = await getArticleWord(candidate);
          const pdf = await convertWordToPdf(word, 'Artikel.docx');
          const pageCount = (await PDFDocument.load(await pdf.arrayBuffer())).getPageCount();
          if (pageCount > 0) rendered.set(candidate, { word, pdf });
          return pageCount;
        },
      });
      await verifyDownloadReservation();
      const assets = rendered.get(local.article);
      if (assets) measuredArticle.current = { article: local.article, templateId: templateId || '', ...assets };
      setSourceNoteEvidence(local.sourceFootnotes);
      setReferenceWarnings(local.warnings);
      setActualPages(local.pageCount);
      setErrorMsg(null);
      await finishArticle(local.article, local.requiresSourceReview);
    };
    try {
      await generateLocal();
    } catch (err: any) {
      console.error('[Link7] Local generation error:', err);
      setErrorMsg((err?.message || 'Penyusunan artikel belum berhasil.')+' Jangan membeli ulang; periksa sumber atau coba kembali pada sesi ini.');
    } finally {
      generationBusy.current = false;
      console.info(`[Link7] Durasi total proses yang diamati: ${Math.round((Date.now() - totalStartedAt) / 1000)} detik.`);
      setIsLoading(false);
      setGenerationStatus({ stage: 0, message: '', percent: 0 });
    }
  };

  // Handle Word Export (.docx artikel)
  const prepareWordDownload=async(ready:JournalArticle):Promise<boolean>=>{
    if(outputModeRef.current!=='word'||wordBusy.current||zipBusy.current||confirmBusy.current)return false;
    wordBusy.current=true;
    const revision=articleRevision.current;
    setIsDownloadingDocx(true);setWordPairPhase('preparing');setExportError('');
    setWordPairMessage(articleCoverRef.current?'Menyiapkan artikel dan Cover CD...':'Menyiapkan artikel Word saja...');
    try {
      const cached=measuredArticle.current;
      const formatted=cached?.article===ready&&cached.templateId===(articleMode==='template'?selectedJournalId:'')?cached.word:await getArticleWord(ready);
      if(revision!==articleRevision.current)throw Error('Artikel berubah saat ekspor; unduh ulang.');
      const selected=articleMode==='template'?findJournalMaster(selectedJournalId):null;
      const info=publishWordInfo(formatted);
      const prefix=readiness(ready).draft||info?.draft?'Draf_Artikel_':'Artikel_';
      const filename=prefix+(info?.fallback?'Cadangan_Standar_':selected?selected.name.replace(/[^a-zA-Z0-9_-]+/g,'_')+'_':'')+makeSafeWordFileName(ready.metadata.nama)+'.docx';
      if(articleCoverRef.current){
        const cover=await buildCoverCdDocx(ready);
        const assets=await prepareArticleAndCoverFiles(formatted,cover,filename,ready.metadata.nama);
        if(revision!==articleRevision.current)throw Error('Artikel berubah saat ekspor; unduh ulang.');
        await requestDownloadAssets(assets);
      }else await requestDownload(formatted,filename);
      setWordPairPhase('requested');setWordPairMessage(articleCoverRef.current?'Dua unduhan Word diminta otomatis. Jika salah satu diblokir, gunakan tautan file masing-masing.':'Unduhan artikel Word dimulai otomatis. Periksa folder Download.');return true;
    } catch (err: any) {
      console.error('Docx Export Error:', err);
      const message='Gagal mengunduh artikel Word: '+(err?.message||'Harap coba lagi.');setExportError(message);setWordPairPhase('error');setWordPairMessage(message);return false;
    } finally {
      wordBusy.current=false;setIsDownloadingDocx(false);
    }
  };

  const handleDownloadDocx=async()=>{if(await retryReadyDownload())return;if(article&&!downloadConfirmed)await prepareWordDownload(article);};

  // ZAINNET_LINK7_AUTO_PDF_FROM_WORD_20261111
  const handleThesisWordPick = async (file?: File) => {
    if ((outputModeRef.current!=='zip'&&outputModeRef.current!=='zip-split')||!file || zipBusy.current || confirmBusy.current || downloadConfirmed) return;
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
    thesisPdfJob.current=null;
    setThesisPdfStatus({status:'idle',message:'PDF skripsi akan disiapkan saat membuat paket.'});
    setZipMessage(`${file.name} diterima. Konversi dimulai saat membuat paket.`);
  };

  // Optional fallback when Chrome blocks the automatic ZIP download.
  const handleDownloadZip = async () => {
    await retryZipDownload();
  };

  // Handle Cover CD Export (.docx)
  const handleDownloadCoverCd = async () => {
    if (!article||(outputModeRef.current!=='zip'&&outputModeRef.current!=='zip-split')||(outputModeRef.current==='zip-split'&&!isAdmin)) return;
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

  const refreshFootnoteBibliography=(next:JournalArticle):JournalArticle=>next.bibliographyMode==='footnotes'?{...next,daftarPustaka:syncArticleReferences(next,[]).references}:next;
  // Save edited section
  const invalidateExport=()=>{
    setAutoReturnPaused(false);setShowDownloadScreen(false);setTemplateWarnings([]);articleRevision.current++;requestedRevision.current=-1;setDownloadRequested('');setDownloadConfirmed(false);setConfirmError('');setActualPages(null);clearManualAsset();setExportError('');readyDownload.current=null;zipReadyAssets.current=null;articleReadyAssets.current=null;measuredArticle.current=null;templateCache.current=null;setWordPairPhase('idle');setWordPairMessage('Artikel telah direvisi. Unduh ulang versi terbaru.');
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
      setArticle(refreshFootnoteBibliography({
        ...article,
        [sectionKey]: newContent,
      }));
    }
  };

  // Footnote update
  const handleUpdateFootnotes = (updatedFootnotes: FootnoteItem[]) => {
    if (!article||confirmBusy.current||zipBusy.current||isDownloadingDocx||downloadConfirmed) return;
    invalidateExport();
    setArticle(refreshFootnoteBibliography({
      ...article,
      footnotes: updatedFootnotes,
    }));
  };

  // A browser download request is not proof of OS disk persistence. Auto-return
  // only after settlement and export have finished, with an opt-out for retries.
  const autoReturnReady=showDownloadScreen&&!!downloadRequested&&downloadConfirmed&&!confirmError&&!confirmingDownload&&!isDownloadingZip&&!isDownloadingDocx&&wordPairPhase==='requested'&&!autoReturnPaused;
  useEffect(()=>{
    if(!autoReturnReady||!onDownloadsConfirmed)return;
    const timer=window.setTimeout(()=>{if(mountedRef.current)onDownloadsConfirmed();},10000);
    return()=>window.clearTimeout(timer);
  },[autoReturnReady,onDownloadsConfirmed]);

  const warningSummary=summarizeArticleWarnings([referenceWarnings,templateWarnings,zipLayoutWarnings]);
  // During automatic ZIP preparation, show a dedicated, mobile-friendly workspace.
  // No article editor or individual download controls can interrupt this phase.
  if (isDownloadingZip || wordPairPhase === 'preparing' || isDownloadingDocx || (showDownloadScreen&&!!downloadRequested)) {
    const compression = /^Mengemas ZIP: (\d+)%$/.exec(zipMessage);
    const dispatched=showDownloadScreen&&!!downloadRequested;
    const studentName=lastGenerationInput.current?.metadata.nama?.trim()||article?.metadata.nama?.trim()||'';
    const busy=isDownloadingZip||isDownloadingDocx||confirmingDownload||wordPairPhase==='preparing';
    return (
      <main aria-label="Penyiapan berkas artikel">
        <ArticleProcessingBanner phase="download" studentName={studentName} downloadDispatched={dispatched}
          message={dispatched?(confirmingDownload?'Menyimpan transaksi Anda...':downloadConfirmed?'Berkas siap dan permintaan unduhan telah dikirim. Periksa folder Download.':'Silakan periksa folder Download setelah proses unduhan selesai.'):sanitizePublicServiceText(wordOnly?wordPairMessage:zipMessage||wordPairMessage)}
          percent={dispatched&&downloadConfirmed?100:!dispatched&&!wordOnly&&compression?Number(compression[1]):undefined}
          detail={wordOnly?(wordWithCover?'Artikel Word + Cover CD Word — dua file terpisah':'Artikel Word (.docx)'):(libraryPackage?'Paket CD + PERPUS':'Paket ZIP 5 file')}
          actions={dispatched&&!busy?<div className="zain-download-actions">
            {confirmError&&<p role="alert">{sanitizePublicServiceText(confirmError)}</p>}
            {reviewRequired&&<p>Berkas draf perlu diperiksa kembali sebelum publikasi.</p>}
            <p>Jika berkas belum tersimpan, unduh ulang tanpa membeli lagi.</p>
            <button type="button" onClick={()=>{setAutoReturnPaused(true);void (wordOnly?handleDownloadDocx():retryZipDownload());}}>Unduh Ulang Berkas</button>
            {autoReturnReady&&onDownloadsConfirmed&&<><p role="status">Kembali otomatis ke menu dalam 10 detik.</p><button type="button" className="zain-download-secondary" onClick={()=>setAutoReturnPaused(true)}>Tetap di halaman ini</button></>}
            {downloadConfirmed&&manualAssets.length>1&&manualAssets.map((asset,index)=><a key={asset.filename} href={asset.url} download={asset.filename} onClick={()=>setAutoReturnPaused(true)}>Unduh {index===0?'Artikel Word':'Cover CD'}</a>)}
            <button type="button" className="zain-download-secondary" onClick={()=>setShowDownloadScreen(false)}>{isAdmin?'Lihat pratinjau dan catatan':'Lihat pratinjau artikel'}</button>
          </div>:undefined}/>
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
        libraryPackage={libraryPackage}
        wordWithCover={wordWithCover}
        onDownloadCoverCd={wordOnly?undefined:handleDownloadCoverCd}
        isDownloading={isDownloadingDocx || isDownloadingCoverCd}
      />

      {/* ZAINNET_LINK7_MOBILE_AUTORETURN_V1: compact, mobile-first ZIP status. */}
      {article && (
        <section role="status" aria-live="polite" className="w-full max-w-5xl mx-auto px-3 sm:px-5 pt-3 pb-2">
          <div className="rounded-xl border border-cyan-600/60 bg-slate-900 text-white shadow-md p-3 sm:p-4 min-w-0">
            <div className="flex items-start gap-2 min-w-0">
              <span aria-hidden="true" className="text-emerald-300 text-xl shrink-0">{wordPairPhase === 'requested' ? '✓' : '📦'}</span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm sm:text-base font-bold leading-snug break-words">{wordPairPhase==='requested'?(wordOnly?(wordWithCover?'Artikel + Cover CD Siap':'Artikel Word Siap'):(libraryPackage?'ZIP CD + PERPUS Siap':'ZIP 5 File Siap')):wordPairPhase==='error'?(wordOnly?'Word Belum Berhasil':'ZIP Belum Berhasil'):(wordOnly?(wordWithCover?'Artikel + Cover CD (2 file)':'Artikel Word'):(libraryPackage?'Paket CD + PERPUS':'Paket ZIP 5 File'))}</h2>
                <p className="text-xs sm:text-sm text-slate-200 mt-1 break-words">{wordPairPhase === 'requested' ? 'Unduhan dimulai otomatis. Periksa folder Download. Jika belum ada, tekan Unduh Ulang.' : sanitizePublicServiceText(wordPairMessage)}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={wordOnly?handleDownloadDocx:retryZipDownload} disabled={isDownloadingDocx||confirmingDownload||(!wordOnly&&!sourceThesis.word)}
                className="w-full sm:w-auto min-h-11 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-bold disabled:opacity-50">
                {isDownloadingDocx?'Sedang menyiapkan...':wordOnly?(downloadRequested?'Unduh Ulang Berkas':wordWithCover?'Unduh Artikel + Cover CD':'Unduh Artikel Word'):wordPairPhase==='idle'?'Unduh ZIP':'Unduh Ulang ZIP'}
              </button>
              {confirmingDownload&&<p role="status" className="text-sm text-cyan-200">Menyimpan transaksi otomatis...</p>}
              {downloadConfirmed&&<p role="status" className="text-sm text-emerald-300">Transaksi selesai. Unduh ulang tersedia pada sesi ini.</p>}
            </div>
            {downloadConfirmed&&manualAssets.map(asset=><a key={asset.filename} href={asset.url} download={asset.filename} className="mt-2 block rounded-lg bg-blue-700 text-white px-4 py-3 text-center font-bold text-sm break-all">Simpan {asset.filename}</a>)}
            {wordWithCover&&<p className="mt-2 text-xs text-amber-200">Jika browser meminta izin beberapa unduhan, pilih Izinkan. Bila hanya satu file tersimpan, gunakan tautan masing-masing setelah transaksi tercatat. Browser tidak melaporkan kepastian file tersimpan.</p>}
            {downloadRequested&&<p className="mt-2 text-xs text-cyan-200 break-words">Berkas yang diminta: {downloadRequested}</p>}
            {reviewRequired&&isAdmin&&<div className="mt-3 space-y-2 text-sm"><p>Catatan sumber tersedia. Jika belum lengkap, berkas diberi nama Draf. Catatan kualitas tidak menghentikan unduhan. Berkas yang tidak dapat dibuka tetap tidak dikirim; periksa sebelum publikasi.</p><button type="button" onClick={()=>handleTabChange('footnotes')} className="rounded-lg border border-cyan-400 px-3 py-2 text-cyan-100">Periksa catatan kaki sumber</button></div>}
            {!wordOnly&&!sourceThesis.word&&<label className="block mt-3 text-sm">Unggah Word skripsi asli untuk ZIP lengkap<input type="file" accept=".docx" onChange={e=>void handleThesisWordPick(e.target.files?.[0])} className="block mt-2 w-full text-xs"/></label>}
            {actualPages!==null&&<p className="mt-2 text-sm">Jumlah halaman PDF aktual: {actualPages}. {articleMode==='template'?'Periksa batas jurnal terpilih.':'Target artikel biasa: '+(lastGenerationInput.current?.targetLengthPages||16)+' halaman (tidak dipaksa dengan mengarang data).'}</p>}
            {confirmError&&<p className="mt-2 text-xs text-red-300">{sanitizePublicServiceText(confirmError)}</p>}
            <p className="mt-2 text-[11px] leading-relaxed text-slate-300">Periksa folder Download. Jika browser memblokir unduhan, gunakan Unduh Ulang pada sesi ini tanpa pembelian baru. Transaksi otomatis diproses setelah permintaan unduhan.</p>
            <details className="mt-2 text-xs text-slate-300">
              <summary className="cursor-pointer py-1">Rincian paket dan pemeriksaan</summary>
              <div className="mt-2 space-y-2 break-words">
                <p>{wordOnly?(wordWithCover?'Isi: Artikel Word + Cover CD Word (dua DOCX terpisah).':'Isi: 1 file artikel Word (.docx).'):(libraryPackage?'Isi: folder CD (5 file) + folder PERPUS (PDF per bagian skripsi).':'Isi: Skripsi Word + PDF, Artikel Word + PDF, dan Cover CD Word.')}</p>
                {!wordOnly&&<p>{sourceThesis.word?`Skripsi: ${sourceThesis.word.name}`:'Skripsi Word belum tersedia.'}</p>}
                {!wordOnly&&!sourceThesis.word && <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => handleThesisWordPick(e.target.files?.[0])} className="w-full max-w-full text-xs" />}
                <p>{sanitizePublicServiceText(zipMessage)}</p>
                {isAdmin&&zipAutoFixed > 0 && <p>Perbaikan otomatis PDF: {zipAutoFixed} bagian.</p>}
              </div>
            </details>
          </div>
        </section>
      )}

      {/* Main Workspace Body */}
      <main className="flex-1 pb-16">
        
        {/* Error Notification Bar */}
        {isAdmin&&article&&(warningSummary.publicNotes.length>0||warningSummary.admin.length>0)&&<section className="max-w-5xl mx-auto my-4 px-4"><details className="rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-700"><summary className="cursor-pointer font-medium">Rincian teknis administrator ({warningSummary.admin.length})</summary><p className="mt-2">Catatan pemeriksaan tidak menghambat unduhan berkas yang valid.</p>{warningSummary.publicNotes.length>0&&<ul className="mt-2 list-disc pl-5 space-y-1 break-words">{warningSummary.publicNotes.map(msg=><li key={msg}>{msg}</li>)}</ul>}<details className="mt-3 border-t border-slate-200 pt-2"><summary className="cursor-pointer">Log lengkap</summary><ul className="mt-2 list-disc pl-5 space-y-1 break-words">{warningSummary.admin.map(msg=><li key={msg}>{msg}</li>)}</ul></details></details></section>}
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
                  <span className="leading-relaxed">{sanitizePublicServiceText(errorMsg)}</span>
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
              <button type="button" onClick={() => {setAutoTemplate(true);setArticleMode('template');}}
                className="text-left rounded-xl p-5 border-2 border-emerald-300 hover:bg-emerald-50 focus-visible:outline-4 focus-visible:outline-emerald-400">
                <span className="block text-lg font-bold">2. Buat Artikel dengan Template</span>
                <span className="block text-sm mt-2 text-slate-600">Unggah skripsi; template dipilih otomatis berdasarkan prodi cover.</span>
              </button>
            </div>
          </section>
        )}
        {activeTab === 'upload' && !article && articleMode === 'template' && (
          <section className="max-w-5xl mx-auto mt-6 p-5 bg-white rounded-2xl shadow-sm border border-emerald-200">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-xl font-bold">Template Jurnal ({JOURNAL_MASTER_CATALOG.length} jurnal)</h2>
              <button type="button" onClick={() => { setArticleMode('choose'); setProgramEvidence({prodi:'',coverProdi:'',hasSource:false,confirmed:false,articleCover:false}); setJournalFaculty(''); setSelectedJournalId(''); templateCache.current=null; }}
                className="text-sm text-blue-700 underline">Kembali ke pilihan</button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={isLoading} onClick={()=>setAutoTemplate(true)} className={'rounded-lg border px-3 py-2 text-sm font-bold '+(autoTemplate?'bg-emerald-100 border-emerald-500':'bg-white border-slate-300')}>Otomatis dari cover</button>
              <button type="button" disabled={isLoading} onClick={()=>setAutoTemplate(false)} className={'rounded-lg border px-3 py-2 text-sm font-bold '+(!autoTemplate?'bg-blue-100 border-blue-500':'bg-white border-slate-300')}>Pilih manual</button>
            </div>
            {autoTemplate&&<div role="status" className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
              <p>{programEvidence.hasSource?'Prodi: '+(programEvidence.prodi||'belum terbaca'):'Unggah skripsi untuk membaca prodi dari cover.'}</p>
              {programEvidence.hasSource&&<p>{programEvidence.coverProdi?'Terbaca pada cover: '+programEvidence.coverProdi:'Cover belum terbaca pasti; periksa atau isi prodi pada formulir.'}</p>}
              {detectedProgram&&<p className="font-bold mt-1">Template otomatis: {detectedProgram.name}{!detectedProgram.templateId?' (belum tersedia)':''}</p>}
              {templateBlock&&programEvidence.hasSource&&<p className="mt-1 text-amber-800">{templateBlock}</p>}
            </div>}
            {!autoTemplate&&<JournalFacultyPicker faculty={journalFaculty} journalId={selectedJournalId} disabled={isLoading}
              onFaculty={faculty=>{setJournalTitleEn('');setJournalFaculty(faculty);setSelectedJournalId('');setMubtadiMasterStatus('checking');templateCache.current=null;}}
              onJournal={id=>{if(id===selectedJournalId)return;setJournalTitleEn('');setSelectedJournalId(id);setMubtadiMasterStatus('checking');templateCache.current=null;}}/>}
            {findJournalMaster(selectedJournalId)?.requiresEnglishTitle&&<label className="mt-4 block text-sm font-bold">Judul artikel Bahasa Inggris (opsional — diterjemahkan otomatis)<input value={journalTitleEn} onChange={e=>{setJournalTitleEn(e.target.value);templateCache.current=null;}} disabled={isLoading} className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-normal" placeholder="Kosongkan untuk terjemahan otomatis"/></label>}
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
            {!selectedJournalId && !autoTemplate&&<p className="text-sm mt-2 text-rose-700">Pilih fakultas dan template sebelum membuat artikel.</p>}
          </section>
        )}
        {activeTab === 'upload' && !article && (articleMode === 'normal' || articleMode === 'template') && (
          <div>
            {articleMode === 'normal' && (
              <button type="button" onClick={() => setArticleMode('choose')}
                className="block max-w-5xl mx-auto my-3 text-sm font-medium text-blue-700 underline">
                Ganti mode artikel
              </button>
            )}
          <section className="max-w-5xl mx-auto my-4 px-4">
            <fieldset disabled={isLoading} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <legend className="px-2 font-bold text-slate-900">Pilih hasil unduhan sebelum membuat artikel</legend>
              <div className={'grid '+(isAdmin?'sm:grid-cols-3':'sm:grid-cols-2')+' gap-3'}>
                <label className={'cursor-pointer rounded-xl border-2 p-4 '+(outputMode==='word'?'border-blue-600 bg-blue-50':'border-slate-200')}>
                  <input type="radio" name="article-output" checked={outputMode==='word'} onChange={()=>setOutputMode('word')} className="mr-2 accent-blue-600"/>
                  <strong>{wordWithCover?'Artikel + Cover CD (2 Word)':'Artikel Word (.docx)'}</strong><p className="mt-2 text-xs text-slate-600">Artikel Word tanpa konversi PDF skripsi. Khusus FEBI dan Syariah otomatis disertai Cover CD (2 Word).</p>
                </label>
                <label className={'cursor-pointer rounded-xl border-2 p-4 '+(outputMode==='zip'?'border-emerald-600 bg-emerald-50':'border-slate-200')}>
                  <input type="radio" name="article-output" checked={outputMode==='zip'} onChange={()=>setOutputMode('zip')} className="mr-2 accent-emerald-600"/>
                  <strong>Paket lengkap 5 file (.zip)</strong><p className="mt-2 text-xs text-slate-600">Skripsi Word + PDF, artikel Word + PDF, dan Cover CD Word. Memerlukan skripsi DOCX asli.</p>
                </label>
                {isAdmin&&<label className={'cursor-pointer rounded-xl border-2 p-4 '+(outputMode==='zip-split'?'border-emerald-600 bg-emerald-50':'border-slate-200')}>
                  <input type="radio" name="article-output" checked={outputMode==='zip-split'} onChange={()=>setOutputMode('zip-split')} className="mr-2 accent-emerald-600"/>
                  <strong>Paket Lengkap + Pisah-pisah File (.zip)</strong><p className="mt-2 text-xs text-slate-600">Folder CD (5 file) + PERPUS (PDF per bagian skripsi). Nama file NAMA_NIM_BAGIAN_PRODI.</p>
                </label>}
              </div>
              <p className="text-xs text-slate-500 mt-3">Pilih salah satu. Unduhan otomatis setelah berkas siap; catatan referensi tetap tersedia.</p>
            </fieldset>
          </section>
          {outputMode&&<SkripsiUploader
            outputMode={outputMode}
            onSubmit={handleGenerateJournal}
            onProgramChange={setProgramEvidence}
            templateBlock={templateBlock}
            templateSummary={articleMode==='template'&&selectedMaster&&!templateBlock?'Template '+(autoTemplate?'otomatis':'manual')+': '+selectedMaster.name:undefined}
            isLoading={isLoading}
            generationStatus={{
              ...generationStatus,
              message: sanitizePublicServiceText(isLoading ? `${generationStatus.message} (${elapsedSeconds} detik berjalan)` : generationStatus.message),
            }}
            thesisPdfStatus={wordOnly?undefined:thesisPdfStatus?{...thesisPdfStatus,message:sanitizePublicServiceText(thesisPdfStatus.message)}:undefined}
          />}
          </div>
        )}

        

        {/* Tab 2: Journal Article Preview & Editor */}
        {activeTab === 'preview' && article && (
          <JournalPreview
            article={article}
            onUpdateArticle={updated=>{if(!confirmBusy.current&&!zipBusy.current&&!isDownloadingDocx&&!downloadConfirmed){invalidateExport();setArticle(updated);}}}
            targetPages={lastGenerationInput.current?.targetLengthPages || 16}
            actualPages={actualPages}
            onDownloadDocx={handleDownloadDocx}
            exportError={exportError||confirmError}
            manualAssets={downloadConfirmed?manualAssets:[]}
            showWordDownload={wordOnly}
            libraryPackage={libraryPackage}
            wordWithCover={wordWithCover}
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
          ZAIN.NET • Layanan Penyusunan Artikel Ilmiah • Format mengikuti template jurnal dan ketentuan penulisan yang dipilih.
        </p>
      </footer>
    </div>
  );
}
