export const SHARED_WALLET_TOOLS = ['num-2','num-3','foto-1','label-103','gabung-1','split-3','plag-2'] as const;
export const usesSharedWalletHold=(id:string)=> (SHARED_WALLET_TOOLS as readonly string[]).includes(id);
