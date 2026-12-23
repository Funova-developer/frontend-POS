import { contextBridge, ipcRenderer } from 'electron';
import { CHANNELS, type AppState, type FunovaBridge } from '../core/shared.ts';

/** The window gets exactly this and nothing else: no `ipcRenderer`, no `require`, no Node. */
const bridge: FunovaBridge = {
  getState: () => ipcRenderer.invoke(CHANNELS.getState),
  onState(listener) {
    const wrapped = (_e: unknown, s: AppState) => listener(s);
    ipcRenderer.on(CHANNELS.state, wrapped);
    return () => { ipcRenderer.removeListener(CHANNELS.state, wrapped); };
  },
  startPairing: () => ipcRenderer.invoke(CHANNELS.startPairing),
  showEnterCode: () => ipcRenderer.invoke(CHANNELS.showEnterCode),
  enterCode: (code) => ipcRenderer.invoke(CHANNELS.enterCode, String(code)),
  backToStart: () => ipcRenderer.invoke(CHANNELS.backToStart),
  newPairingCode: () => ipcRenderer.invoke(CHANNELS.newPairingCode),
  signIn: (input) => ipcRenderer.invoke(CHANNELS.signIn, input),
  signInWithPassword: (input) => ipcRenderer.invoke(CHANNELS.signInWithPassword, input),
  continueFromWelcome: () => ipcRenderer.invoke(CHANNELS.continueFromWelcome),
  changeOwnPin: (input) => ipcRenderer.invoke(CHANNELS.changeOwnPin, input),
  activity: () => ipcRenderer.send(CHANNELS.activity),
  lock: () => ipcRenderer.invoke(CHANNELS.lock),
  signOut: () => ipcRenderer.invoke(CHANNELS.signOut),
  retry: () => ipcRenderer.invoke(CHANNELS.retry),
  printTest: (input) => ipcRenderer.invoke(CHANNELS.printTest, input),
  printRescan: () => ipcRenderer.invoke(CHANNELS.printRescan),
  syncNow: () => ipcRenderer.invoke(CHANNELS.syncNow),
  upgradeSession: (input) => ipcRenderer.invoke(CHANNELS.upgradeSession, input),
  syncRecord: (input) => ipcRenderer.invoke(CHANNELS.syncRecord, input),
  syncBillNumber: () => ipcRenderer.invoke(CHANNELS.syncBillNumber),
};
contextBridge.exposeInMainWorld('funova', Object.freeze(bridge));
