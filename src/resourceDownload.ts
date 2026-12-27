import type {TFile,Vault} from 'obsidian';
import type {ResourceIOContext} from './resourceConnection';
import {isDownloadableResourcePath,RESOURCE_HOST_LIMITS} from './resourceHost';

type DownloadVault=Pick<Vault,'configDir'|'getFileByPath'|'readBinary'>;
export type ResourceDownload=(ctx:ResourceIOContext,vault:DownloadVault,file:TFile,notice:(s:string)=>void)=>Promise<boolean>;
interface NewFile {
 write(data:Uint8Array,offset:number,length:number,position:number):Promise<{bytesWritten:number}>;
 sync():Promise<void>;stat():Promise<{size:number;isFile():boolean}>;close():Promise<void>;
}
export interface ResourceDownloadNative {
 platform:'win32'|'darwin'|'linux';
 choose(name:string):Promise<{canceled:boolean;filePath?:string}>;
 open(path:string,flags:'wx',mode:number):Promise<NewFile>;
}
/** This is the only native loader. No module acquisition during import or on mobile. */
function nativeFor(doc:Document):ResourceDownloadNative|undefined {
 const w=doc.defaultView as (Window&{process?:{versions?:{electron?:string};platform?:string};require?:(name:string)=>unknown})|null;
 try{const platform=w?.process?.platform;
  if(!w?.process?.versions?.electron||typeof w.require!=='function'||!(platform==='win32'||platform==='darwin'||platform==='linux'))return;
  interface RemoteLike {dialog?:{showSaveDialog?:(parent:unknown,options:{title:string;buttonLabel:string;defaultPath:string})=>ReturnType<ResourceDownloadNative['choose']>};getCurrentWindow?:()=>unknown}
  interface FsLike {open?:ResourceDownloadNative['open']}
  const remote=w.require('@electron/remote') as RemoteLike|null|undefined,fsp=w.require('node:fs/promises') as FsLike|null|undefined;
  const showSaveDialog=remote?.dialog?.showSaveDialog,getCurrentWindow=remote?.getCurrentWindow,openFile=fsp?.open;
  if(typeof showSaveDialog!=='function'||typeof openFile!=='function'||typeof getCurrentWindow!=='function')return;
  return {platform,choose(name){const parent=getCurrentWindow();if(!parent)throw Error('no owner window');return showSaveDialog(parent,{title:'새 파일로 다운로드',buttonLabel:'새 파일로 저장',defaultPath:name});},open:(p,flags,mode)=>openFile(p,flags,mode)};
 }catch{return;}
}
function destination(path:string,platform:ResourceDownloadNative['platform'],name:string){
// eslint-disable-next-line no-control-regex -- rejects control and bidi-override characters in download paths
 if(typeof path!=='string'||path.length>4096||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(path))return false;
 const windows=platform==='win32';
 if(windows?!/^[a-z]:[\\/]/i.test(path):(!path.startsWith('/')||path.startsWith('//')||/^\/(dev|proc|sys)(\/|$)/.test(path)))return false;
 const bits=(windows?path.slice(3):path.slice(1)).split(windows?/[\\/]/:/\//);
 if(bits.some(s=>!s||s==='.'||s==='..'||(windows&&(/[. ]$|[:<>"|?*]/.test(s)||/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(s)))))return false;
 // Do not turn a safe resource into a runnable file by changing its suffix.
 const suffix=(v:string)=>/\.[A-Za-z0-9]+$/.exec(v)?.[0].toLowerCase();return !!suffix(name)&&suffix(bits[bits.length-1])===suffix(name);
}
class DownloadRefusal extends Error{}
function check(ok:unknown,why:string):asserts ok {if(!ok)throw new DownloadRefusal(why);}
/** Call once per owner document when wiring the desktop host. Pass native mocks only
 * in synthetic tests. Attachment open, reference CAS and download are independent. */
export function createDesktopResourceDownload(doc:Document,native:ResourceDownloadNative|undefined=nativeFor(doc)):ResourceDownload|undefined {
 if(!native)return;
 return async(ctx,vault,file,notice)=>{
  let handle:NewFile|undefined,path='',created=false,closeAttempted=false,confirmed=false;
  const live=()=>check(ctx.ownerDocument===doc&&ctx.isCurrent(),'문서 또는 다운로드 권한이 바뀌었습니다.');
  try{
   live();check(doc.defaultView?.navigator.userActivation?.isActive===true,'다운로드 버튼을 직접 눌러 저장 위치를 선택하세요.');
   const source=file.path,name=file.name,size=file.stat.size,mtime=file.stat.mtime,ctime=file.stat.ctime;
   const exact=()=>{live();check(isDownloadableResourcePath(source,vault.configDir)&&name===source.split('/').pop()&&file.path===source&&vault.getFileByPath(source)===file&&file.stat.mtime===mtime&&file.stat.ctime===ctime&&file.stat.size===size,'보관함 원본 파일의 경로 또는 상태가 바뀌었습니다.');};
   exact();check(Number.isSafeInteger(size)&&size>=0&&size<=RESOURCE_HOST_LIMITS.perFile,'다운로드는 파일당 16 MiB까지 지원합니다.');
   const choice=await native.choose(name);live();if(choice?.canceled===true)return false;
   check(choice?.canceled===false&&choice.filePath&&destination(choice.filePath,native.platform,name),'같은 확장자의 로컬 새 파일 경로를 선택하세요.');path=choice.filePath;
   exact();const data=await vault.readBinary(file);exact();check(data.byteLength===size,'읽은 파일의 크기가 원본과 다릅니다.');
   const bytes=new Uint8Array(data);handle=await native.open(path,'wx',0o600);created=true;exact();
   if(size){const written=await handle.write(bytes,0,size,0);check(written.bytesWritten===size,'모든 바이트를 기록하지 못했습니다.');}
   exact();await handle.sync();exact();const stat=await handle.stat();exact();check(stat.isFile()&&stat.size===size,'목적지 파일의 크기를 확인하지 못했습니다.');
   closeAttempted=true;await handle.close();confirmed=true;live();return true;
  }catch(e){
   // Closing an acquired handle is mandatory cleanup even when authority expired.
   let closeFailed=false;if(handle&&!closeAttempted){try{await handle.close();}catch{closeFailed=true;}}
   const why=e instanceof DownloadRefusal?e.message:(e as {code?:string}|null)?.code==='EEXIST'&&!created?'같은 경로의 파일이 이미 있어 덮어쓰지 않았습니다.':'다운로드를 완료하지 못했습니다.';
   notice(confirmed?`${why} 새 파일의 기록·동기화·닫기는 완료했습니다: ${path}`:created?`${why} ${closeFailed?'파일 닫기도 확인되지 않았습니다. ':''}비어 있거나 일부만 기록된 파일이 남을 수 있습니다. 삭제하지 않은 위치: ${path}`:why);return false;
  }
 };
}
