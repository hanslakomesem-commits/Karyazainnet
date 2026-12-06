import React from 'react';
export type AiEngine='gemini'|'hybrid'|'local'|'fallback'|'source'|'filename'|'manual'|'unknown';
export const engineLabels:Record<AiEngine,string>={gemini:'Gemini Oregon',hybrid:'Hybrid Gemini + Lokal',local:'Mesin lokal',fallback:'Mesin lokal (fallback)',source:'Ekstraksi sumber asli (tanpa AI)',filename:'Deteksi nama file (tanpa OCR)',manual:'Manual / teks asli',unknown:'Mesin belum terverifikasi'};
export function engineFromModel(model?:string):AiEngine{
 if(model==='local-hybrid-gemini-oregon')return 'hybrid';
 if(model==='local-link6-fallback'||model==='local_engine'||model==='local-id-en'||model==='local_fallback'||model?.startsWith('heuristic_fallback')||model==='heuristic_safe_recovery')return 'fallback';
 if(model?.startsWith('gemini-'))return 'gemini';
 if(model==='source-docx')return 'source';
 if(model==='heuristic'||model==='client_heuristic')return 'local';
 if(model==='manual_review')return 'manual';
 return 'unknown';
}
export function AiEngineIndicator({engine,scope}:{engine:AiEngine;scope?:string}){
 const color=engine==='gemini'?'bg-emerald-50 text-emerald-800 border-emerald-200':engine==='hybrid'?'bg-sky-50 text-sky-800 border-sky-200':engine==='fallback'?'bg-amber-50 text-amber-900 border-amber-200':'bg-slate-100 text-slate-700 border-slate-300';
 return <span className={'inline-flex max-w-full whitespace-normal rounded-md border px-2.5 py-1 text-xs font-semibold '+color} role="status">{scope?scope+': ':''}{engineLabels[engine]}</span>;
}
