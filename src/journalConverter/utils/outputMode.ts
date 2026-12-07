export type ArticleOutputMode='word'|'zip'|'zip-split';
export function articleOutputPlan(mode:ArticleOutputMode,articleCover=false){
 return mode==='word'?{thesisPdf:false,articlePdf:false,coverCd:articleCover,zip:false}:{thesisPdf:true,articlePdf:true,coverCd:true,zip:true};
}
export function matchesArticleOutput(mode:ArticleOutputMode,filename:string,articleCover=false):boolean{
 return mode==='word'?!articleCover&&/\.docx$/i.test(filename):mode==='zip-split'?/^ZAINNET_Paket_Lengkap_Pisah_File_[^/\\]+\.zip$/i.test(filename):/\.zip$/i.test(filename);
}

export function matchesArticleOutputs(mode:ArticleOutputMode,filenames:string[],articleCover=false):boolean{
 if(mode==='word'&&articleCover)return filenames.length===2&&/^(?:Draf_)?Artikel_[^/\\]+\.docx$/i.test(filenames[0])&&/^Cover_CD_[^/\\]+\.docx$/i.test(filenames[1]);
 return filenames.length===1&&matchesArticleOutput(mode,filenames[0]);
}
export type DownloadAsset={blob:Blob;filename:string};
// Dispatch both in the same task. This cannot observe browser disk writes.
export function dispatchArticleOutputs(assets:DownloadAsset[],dispatch:(blob:Blob,filename:string)=>void){
 for(const asset of assets)dispatch(asset.blob,asset.filename);
}
