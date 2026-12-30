const {contextBridge,ipcRenderer}=require('electron');
const invoke=(name,...args)=>ipcRenderer.invoke('studio:'+name,...args);
contextBridge.exposeInMainWorld('studioDesktop',{
 docs:name=>invoke('docs',name),releases:()=>invoke('releases'),terminalStart:(p,k)=>invoke('term-start',p,k),
 terminalInput:x=>invoke('term-input',x).catch(()=>{}),terminalStop:()=>invoke('term-stop'),
 onTerminalExit:fn=>ipcRenderer.on('studio:term-exit',(_event,data)=>fn(data)),
 onTerminal:fn=>ipcRenderer.on('studio:term-data',(_event,data)=>fn(data)),importData:()=>invoke('import')
});
