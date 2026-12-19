export type OperationOutcome = 'success' | 'error' | 'partial';
export type OperationRun = { id:number; label:string; startedAt:number };
export type OperationTiming = OperationRun & { endedAt?:number; outcome?:OperationOutcome; count?:number; unit?:string };

export function elapsedMs(timing:OperationTiming, now:number):number {
  return Math.max(0,(timing.endedAt ?? now)-timing.startedAt);
}
export function formatDuration(ms:number):string {
  if(ms<1000)return Math.floor(Math.max(0,ms))+" ms";
  const tenths=Math.floor(Math.max(0,ms)/100);
  const hours=Math.floor(tenths/36000);
  const minutes=Math.floor(tenths/600)%60;
  const seconds=(tenths%600)/10;
  const secondLabel=seconds.toFixed(1).replace('.',',')+' detik';
  return [hours?hours+' jam':'',minutes||hours?minutes+' menit':'',secondLabel].filter(Boolean).join(' ');
}
export function finishTiming(current:OperationTiming|null, run:OperationRun, now:number, outcome:OperationOutcome, count?:number, unit?:string):OperationTiming|null {
  if(!current||current.id!==run.id||current.endedAt!==undefined)return current;
  return {...current,endedAt:Math.max(current.startedAt,now),outcome,count,unit};
}
