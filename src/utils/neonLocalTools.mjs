// Recovery document routes and isolated service navigation. No academic wallet writes.
// Keep the dashboard, the menu label and the pre-open verification on the same list.
const recoveryIframeIds = Object.freeze(['art-8', 'split-1', 'split-2']);
export const isRecoveryIframe = id => recoveryIframeIds.includes(id);
export const localRecoveryTools=Object.freeze(['art-6','art-7','label-103',...recoveryIframeIds,'split-3','num-2','num-3','foto-1','gabung-1','cover-3','nota-1','toga-1']);
export function canOpenLocalRecovery(account,toolId){
 return account?.account_role==='admin'&&account.transactions_enabled===false&&localRecoveryTools.includes(toolId);
}
export async function assertRecoveryAdmin(api,expectedEmail){
 const current=await api.account(expectedEmail);
 if(!canOpenLocalRecovery(current,'art-6')||current.email!==expectedEmail)throw Error('Akses admin cadangan tidak dapat diverifikasi.');
 return current;
}
