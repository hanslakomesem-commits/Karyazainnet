export type ArticleOutputMode='word'|'zip';
export function articleOutputPlan(mode:ArticleOutputMode,articleCover=false){
 return mode==='word'?{thesisPdf:false,articlePdf:false,coverCd:articleCover,zip:false}:{thesisPdf:true,articlePdf:true,coverCd:true,zip:true};
}
export function matchesArticleOutput(mode:ArticleOutputMode,filename:string,articleCover=false):boolean{
 return mode==='word'?(articleCover?/^ZAINNET_Artikel_dan_Cover_CD_.*\.zip$/i.test(filename):/\.docx$/i.test(filename)):/\.zip$/i.test(filename);
}
