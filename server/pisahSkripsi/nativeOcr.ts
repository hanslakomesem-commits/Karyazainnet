import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
const run=promisify(execFile);
export const NATIVE_OCR_MAX_BYTES=8*1024*1024;
export const NATIVE_OCR_MAX_PAGES=3;
type NativePage={pageNumber:number;text:string;error?:string};

/** OCR only the submitted small PDF subset. No database, external AI or persistence. */
export async function nativeOcrPdf(buffer:Buffer,signal?:AbortSignal):Promise<{success:true;totalPages:number;pages:NativePage[];engine:'native-ocr'}>{
  if(!buffer.length||buffer.length>NATIVE_OCR_MAX_BYTES||!buffer.subarray(0,1024).includes(Buffer.from('%PDF-')))throw Error('Subset PDF tidak valid atau terlalu besar.');
  const dir=await mkdtemp(join(tmpdir(),'zain-link3-ocr-'));
  try{
    const input=join(dir,'input.pdf');
    await writeFile(input,buffer);
    const info=await run('pdfinfo',[input],{timeout:10000,maxBuffer:128*1024,signal});
    const totalPages=Number(info.stdout.match(/^Pages:\s+(\d+)/m)?.[1]);
    if(!Number.isInteger(totalPages)||totalPages<1||totalPages>NATIVE_OCR_MAX_PAGES)throw Error('Maksimal tiga halaman per permintaan OCR.');
    // Same Indonesian model as the browser, shipped with an existing npm dependency.
    const model=await readFile(resolve('node_modules/@tesseract.js-data/ind/4.0.0_best_int/ind.traineddata.gz'));
    await writeFile(join(dir,'ind.traineddata'),gunzipSync(model));
    const pages:NativePage[]=[];
    for(let pageNumber=1;pageNumber<=totalPages;pageNumber++){
      if(signal?.aborted)throw Error('Permintaan dibatalkan.');
      const prefix=join(dir,'page-'+pageNumber);
      try{
        await run('pdftoppm',['-f',String(pageNumber),'-l',String(pageNumber),'-singlefile','-scale-to','1800','-gray','-png',input,prefix],{timeout:15000,maxBuffer:128*1024,signal});
        const ocr=await run('tesseract',[prefix+'.png','stdout','--tessdata-dir',dir,'-l','ind','--oem','1','--psm','3'],{timeout:22000,maxBuffer:512*1024,signal,env:{...process.env,OMP_THREAD_LIMIT:'1'}});
        pages.push({pageNumber,text:ocr.stdout.trim()});
      }catch(error){
        if(signal?.aborted)throw error;
        pages.push({pageNumber,text:'',error:'OCR halaman gagal.'});
      }
      await rm(prefix+'.png',{force:true}).catch(()=>{});
    }
    return {success:true,totalPages,pages,engine:'native-ocr'};
  }finally{await rm(dir,{recursive:true,force:true}).catch(()=>{});}
}
