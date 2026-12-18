// The authenticated download already delivered protected artwork. Local PDF
// composition performs no database operation or transaction. Imported, cached,
// legacy-render or normal Supabase paths retain fresh authorization.
type AccessOptions={
 recoveryDocumentOnly:boolean;
 serverAuthorized:boolean;
 preRendered:boolean;
 assertLocalSession?:()=>void;
 getToken:()=>Promise<string|undefined>;
 verifyExport:(name:string)=>Promise<void>;
};
export async function prepareYasinExport(options:AccessOptions){
 const {recoveryDocumentOnly,serverAuthorized,preRendered,assertLocalSession,getToken,verifyExport}=options;
 if(recoveryDocumentOnly&&serverAuthorized&&preRendered&&assertLocalSession){
  assertLocalSession();
  return {token:undefined,complete:async(_name:string)=>{assertLocalSession();}};
 }
 const token=await getToken();
 if(!token)throw Error('Sesi admin belum tersedia.');
 return {token,complete:verifyExport};
}
