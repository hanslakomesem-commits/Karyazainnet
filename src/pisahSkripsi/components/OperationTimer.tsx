import React,{useEffect,useRef,useState} from 'react';
import {elapsedMs,formatDuration,finishTiming,type OperationTiming,type OperationRun,type OperationOutcome} from '../lib/operationTimer';

// Only the small timer display ticks. The PDF analysis and thumbnail parents do not.
export function useOperationTimer(){
  const [timing,setTiming]=useState<OperationTiming|null>(null);
  const serial=useRef(0);
  const current=useRef<OperationTiming|null>(null);
  const start=(label:string):OperationRun=>{
    const run={id:++serial.current,label,startedAt:performance.now()};
    current.current=run;setTiming(run);return run;
  };
  const finish=(run:OperationRun,outcome:OperationOutcome,count?:number,unit?:string)=>{
    const next=finishTiming(current.current,run,performance.now(),outcome,count,unit);
    if(next!==current.current){current.current=next;setTiming(next);}
  };
  const reset=()=>{current.current=null;setTiming(null);};
  const isCurrent=(run:OperationRun)=>current.current?.id===run.id;
  return {timing,start,finish,reset,isCurrent};
}

export function OperationTimer({timing}:{timing:OperationTiming|null}){
  const [now,setNow]=useState(()=>performance.now());
  useEffect(()=>{
    if(!timing||timing.endedAt!==undefined)return;
    setNow(performance.now());
    const interval=window.setInterval(()=>setNow(performance.now()),200);
    return ()=>window.clearInterval(interval);
  },[timing?.id,timing?.endedAt]);
  if(!timing)return null;
  const ms=elapsedMs(timing,now);
  const running=timing.endedAt===undefined;
  const status=running?'Waktu berjalan':timing.outcome==='error'?'Gagal setelah':timing.outcome==='partial'?'Selesai sebagian':'Selesai dalam';
  const rate=!running&&timing.outcome==='success'&&timing.count&&timing.unit&&ms>0
    ?(timing.count*1000/ms).toLocaleString('id-ID',{maximumFractionDigits:2})+' '+timing.unit+'/detik':null;
  return <div className="mt-2 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1">
    <span>{timing.label} — {status}:</span>
    <strong className="tabular-nums font-mono text-blue-700 dark:text-blue-300" data-testid="operation-duration">{formatDuration(ms)}</strong>
    {rate&&<span className="text-slate-600 dark:text-slate-300">Rata-rata {rate}</span>}
  </div>;
}
