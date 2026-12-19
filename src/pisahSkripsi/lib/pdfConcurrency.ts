/** Bounded concurrency for old PCs: preserve input order and wait for active
 * lanes to settle on error before callers close workers/documents. */
export async function mapPdfOrdered<T,R>(items:T[], lanes:number, work:(item:T,index:number,lane:number)=>Promise<R>):Promise<R[]> {
  const out=new Array<R>(items.length);
  let next=0,failed=false,firstError:unknown;
  const count=Math.min(items.length,Math.max(1,Math.floor(lanes)||1));
  await Promise.all(Array.from({length:count},async(_,lane)=>{
    while(!failed){
      const index=next++;
      if(index>=items.length)return;
      try{out[index]=await work(items[index],index,lane);}
      catch(error){if(!failed){failed=true;firstError=error;}return;}
    }
  }));
  if(failed)throw firstError;
  return out;
}
export function pdfLaneCounts(cores:number,memory?:number):{text:number;ocr:number}{
  const lowMemory=typeof memory==='number'&&memory<4;
  return {text:cores>=4&&!lowMemory?4:2,ocr:cores>=8&&typeof memory==='number'&&memory>=8?3:cores>=4&&!lowMemory?2:1};
}
