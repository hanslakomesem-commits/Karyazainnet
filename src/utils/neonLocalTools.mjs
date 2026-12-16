// Recovery document allowlist. No wallet or production admin session. Unified modules may use shared conversion/OCR APIs.
export const localRecoveryTools=Object.freeze(['art-6','art-7','label-103']);
export const unifiedLocalTools=Object.freeze(['num-2','num-3','foto-1','gabung-1','split-3','cover-3','cover-2','plag-2']);
export function canOpenLocalRecovery(account,toolId,unified=false){
 return account?.account_role==='admin'&&account.transactions_enabled===false&&(localRecoveryTools.includes(toolId)||(unified===true&&unifiedLocalTools.includes(toolId)));
}
export async function assertRecoveryAdmin(api,expectedEmail){
 const current=await api.account(expectedEmail);
 if(!canOpenLocalRecovery(current,'art-6')||current.email!==expectedEmail)throw Error('Akses admin cadangan tidak dapat diverifikasi.');
 return current;
}
