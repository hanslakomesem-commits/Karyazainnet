// One shared lock for expensive document jobs on the 512 MiB instance.
let active=false;
export function resourceBusy(){return active;}
export function tryAcquire():null|(()=>void){if(active)return null;active=true;let released=false;return ()=>{if(!released){released=true;active=false;}};}
