// Copy actual bytes now. A File object returned by an input may retain a
// filesystem-backed reference that becomes unreadable during a long job.
export async function snapshotUpload(file:File):Promise<File>{
 let bytes:ArrayBuffer;
 try{bytes=await file.arrayBuffer();}
 catch{throw Error('Berkas '+file.name+' tidak dapat dibaca. Salin ke folder lokal dan pilih ulang sebelum membuat artikel.');}
 if(!bytes.byteLength||bytes.byteLength!==file.size)throw Error('Berkas '+file.name+' kosong atau berubah saat dibaca. Pilih ulang file asli.');
 return new File([bytes],file.name,{type:file.type,lastModified:file.lastModified});
}
