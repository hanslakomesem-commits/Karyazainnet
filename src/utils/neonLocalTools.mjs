// These routes only process local files; no paid API, wallet or production admin session.
export const localRecoveryTools=Object.freeze(['art-6','art-7','label-103','split-1','split-2','split-3']);
export function canOpenLocalRecovery(account,toolId){
 return account?.account_role==='admin'&&account.transactions_enabled===false&&localRecoveryTools.includes(toolId);
}
export async function assertRecoveryAdmin(api,expectedEmail){
 const current=await api.account(expectedEmail);
 if(!canOpenLocalRecovery(current,'art-6')||current.email!==expectedEmail)throw Error('Akses admin cadangan tidak dapat diverifikasi.');
 return current;
}
