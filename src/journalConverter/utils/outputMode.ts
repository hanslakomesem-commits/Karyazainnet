export type ArticleOutputMode='word'|'zip';
export function articleOutputPlan(mode:ArticleOutputMode){
 return mode==='word'?{thesisPdf:false,articlePdf:false,coverCd:false,zip:false}:{thesisPdf:true,articlePdf:true,coverCd:true,zip:true};
}
export function matchesArticleOutput(mode:ArticleOutputMode,filename:string):boolean{
 return mode==='word'?/\.docx$/i.test(filename):/\.zip$/i.test(filename);
}
