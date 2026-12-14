import {readCoverProgram,resolveAutoProgram} from '../journalConverter/utils/autoJournal';
import {findJournalMaster} from '../journalConverter/data/journalTemplatesCatalog';
export type Mode='auto'|'manual'|'normal';
export type Evidence={prodi:string;coverProdi:string;hasSource:boolean;confirmed:boolean;articleCover:boolean};
export function selectRecoveryJournal(mode:Mode,evidence:Evidence,manualId:string){
 if(mode==='normal')return null;
 const matched=mode==='auto'?resolveAutoProgram(evidence):null;
 const id=mode==='auto'?matched?.templateId:manualId;
 const journal=findJournalMaster(id);
 if(!journal?.hasMaster)throw Error(mode==='auto'?'Prodi cover belum cocok dengan master jurnal. Periksa prodi, konfirmasi koreksi, atau pilih template manual.':'Pilih master jurnal yang tersedia.');
 return journal;
}
export function validateRecoveryJournal(mode:Mode,evidence:Evidence,manualId:string,rawText:string,prodi:string){
 return selectRecoveryJournal(mode,{...evidence,prodi,coverProdi:readCoverProgram(rawText),hasSource:!!rawText.trim(),confirmed:evidence.confirmed&&evidence.prodi===prodi},manualId);
}
