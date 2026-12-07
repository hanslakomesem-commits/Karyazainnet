import {tryAcquire} from './resourceGate';
import express from 'express';
import multer from 'multer';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/**
 * Measures a real rendered DOCX with LibreOffice. No character/word-count guess.
 * LibreOffice must be installed in the Node hosting environment.
 * Limits prevent unlimited public conversion concurrency and large uploads.
 */
export const journalPageCountRouter = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });
const execFileAsync = promisify(execFile);

journalPageCountRouter.post('/', async (req: any, res: any) => {
  const release=tryAcquire();if(!release){res.set('Retry-After','5');return res.status(429).json({error:'Pengukuran halaman sedang sibuk.'});}
  let temp:string|undefined;
  try {
  await new Promise<void>((resolve,reject)=>upload.single('article')(req,res,(err:any)=>err?reject(err):resolve()));
  if (!req.file || !/\.docx$/i.test(req.file.originalname) ||
      req.file.buffer.length < 200 || req.file.buffer.toString('latin1', 0, 2) !== 'PK') {
    return res.status(400).json({ error: 'Unggah berkas Word .docx yang valid.' });
  }
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'zain-journal-pages-'));
    const docxPath = path.join(temp, 'artikel.docx');
    const pdfPath = path.join(temp, 'artikel.pdf');
    const profile = path.join(temp, 'lo-profile');
    await fs.writeFile(docxPath, req.file.buffer, { flag: 'wx' });
    await execFileAsync(process.env.LIBREOFFICE_BIN || 'libreoffice', [
      '-env:UserInstallation=' + `file://${profile}`,
      '--headless', '--convert-to', 'pdf:writer_pdf_Export', '--outdir', temp, docxPath,
    ], { timeout: 45000, maxBuffer: 512 * 1024 });
    const {stdout}=await execFileAsync('pdfinfo',[pdfPath],{timeout:15000,maxBuffer:256*1024});
    const pageCount=Number(stdout.match(/^Pages:\s+(\d+)/m)?.[1]);
    if (!pageCount || pageCount > 300) throw new Error('Jumlah halaman di luar batas pengukuran.');
    return res.json({ pageCount, measured: true, engine: 'LibreOffice' });
  } catch (err: any) {
    console.error('Link7 page measure:', err?.message);
    // Failure is explicit: client must NOT pretend this is a measured page count.
    return res.status(503).json({ measured: false, error: 'Pengukuran halaman Word tidak tersedia pada server. Instal LibreOffice atau periksa layanan konversi.' });
  } finally {
    if(temp)await fs.rm(temp, { recursive: true, force: true }).catch(() => {});
    release();
  }
});
