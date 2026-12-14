import React, {useState} from 'react';
import {verifyAdditionalJournalsReady,loadAdditionalJournalMasters} from './utils/journalTemplateService';
import { JOURNAL_FACULTY_GROUPS, findJournalMaster } from './data/journalTemplatesCatalog';

interface Props {
  faculty: string;
  journalId: string;
  onFaculty: (faculty:string)=>void;
  onJournal: (id:string)=>void;
  disabled?: boolean;
  dark?: boolean;
  allowNormal?: boolean;
  localOnly?: boolean;
}

/** Two-stage selection: no program or journal is displayed before a faculty is chosen. */
export function JournalFacultyPicker({faculty,journalId,onFaculty,onJournal,disabled=false,dark=false,allowNormal=false,localOnly=false}:Props) {
  const [checking,setChecking]=useState(false);
  const [readyError,setReadyError]=useState('');
  const chooseJournal=async(id:string)=>{
    const master=findJournalMaster(id);
    if(!master?.hasMaster||checking||disabled)return;
    setReadyError('');
    if(!master.bundleEntry){onJournal(id);return;}
    setChecking(true);
    try{if(localOnly)await loadAdditionalJournalMasters();else await verifyAdditionalJournalsReady();onJournal(id);}
    catch(e:any){setReadyError(e?.message||'Master belum siap. Silakan coba lagi.');}
    finally{setChecking(false);}
  };
  const group=JOURNAL_FACULTY_GROUPS.find(g=>g.label===faculty);
  const base='w-full text-left rounded-xl border p-3 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60';
  const normal=dark?'border-slate-600 bg-[#081526] text-slate-100 hover:border-sky-400':'border-slate-200 bg-white text-slate-900 hover:border-emerald-500 hover:bg-emerald-50';
  const active=dark?'border-sky-400 bg-sky-900/40 text-white':'border-emerald-600 bg-emerald-50 text-emerald-900';
  const muted=dark?'text-slate-400':'text-slate-600';
  return (
    <div className="mt-3 space-y-3">
      {!group ? <>
        <p className={'text-sm font-semibold '+muted}>Pilih fakultas</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {JOURNAL_FACULTY_GROUPS.map(g=><button key={g.label} type="button" disabled={disabled||checking} onClick={()=>onFaculty(g.label)} className={base+' '+normal}><span className="font-bold text-sm">{g.label}</span><span aria-hidden="true" className="float-right ml-2">›</span></button>)}
        </div>
        {allowNormal&&<button type="button" disabled={disabled||checking} onClick={()=>onFaculty('')} className={base+' '+active} aria-pressed={!journalId}>Artikel biasa — tanpa template jurnal</button>}
      </> : <>
        <button type="button" disabled={disabled||checking} onClick={()=>onFaculty('')} className={'text-sm font-semibold underline '+(dark?'text-sky-300':'text-blue-700')}>← Kembali ke pilihan fakultas</button>
        <h3 className={'font-bold text-base '+(dark?'text-white':'text-slate-900')}>{group.label}</h3>
        <p className={'text-xs '+muted}>Pilih template sesuai program studi Anda.</p>
        {checking&&<p role="status" className={'text-sm '+muted}>{localOnly?'Memeriksa paket master lokal...':'Memeriksa paket master dan server...'}</p>}
        {readyError&&<p role="alert" className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">{readyError} Pembuatan artikel belum dimulai.</p>}
        <div className="space-y-2">
          {group.entries.map(entry=>{
            const master=findJournalMaster(entry.templateId);
            return <button key={entry.prodi} type="button" disabled={disabled||checking||!master||!master.hasMaster} aria-pressed={!!master&&journalId===master.id} onClick={()=>{if(master?.hasMaster)void chooseJournal(master.id);}} className={base+' '+(master&&journalId===master.id?active:normal)}>
              <span className="block text-xs font-semibold break-words">{entry.prodi}</span>
              <span className="block mt-1 text-sm font-bold break-words">{master?.name||'Template belum tersedia'}</span>
              {!master&&entry.candidate&&<span className={'block mt-1 text-xs '+muted}>{entry.candidate}</span>}
              {master?.bundleEntry&&<span className={'block text-xs mt-1 '+muted}>Template baru — verifikasi ketersediaan saat dipilih{master.id==='almanhaj'?' · master rekonstruksi':''}</span>}
              {master&&journalId===master.id&&<span className="block mt-1 text-xs font-semibold">✓ Template dipilih</span>}
            </button>;
          })}
        </div>
        {allowNormal&&<button type="button" disabled={disabled||checking} onClick={()=>onFaculty('')} className={'text-xs underline '+muted}>Gunakan artikel biasa tanpa template</button>}
      </>}
    </div>
  );
}
