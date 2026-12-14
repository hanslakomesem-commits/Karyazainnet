import React from 'react';
import {AdminPinModal} from './AdminPinModal';
interface IframeLockedPageViewProps {title:string;notaRecovery?:boolean;onBackToHome:()=>void;onUnlockSuccess?:()=>void}
export const IframeLockedPageView:React.FC<IframeLockedPageViewProps>=({onBackToHome,onUnlockSuccess,notaRecovery=false})=><AdminPinModal notaRecovery={notaRecovery} onClose={onBackToHome} onSuccess={onUnlockSuccess}/>;
