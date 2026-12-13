import {Plugin,sanitizeHTMLToDom} from 'obsidian';
import {configureHtmlSanitizer,sanitizedHtml,safeHtmlDocument,measureSafeHtml,HTML_PREVIEW_CSP,pendingHtmlMeasurements} from '../src/emm-ui/safe-html';
import {ensureCodeRender,codeRenderOf,codeRenderError,disposeCodeRenders,resetCodeRenderCache} from '../src/emm-ui/code-render';
import {mermaidSandboxStatus} from '../src/emm-ui/mermaid-sandbox';
export default class PreviewQA extends Plugin {
 onload(){
const stats={calls:0,imageSrc:false};configureHtmlSanitizer(html=>{stats.calls++;if(/<img\b[^>]*\ssrc\s*=/i.test(html))stats.imageSrc=true;return sanitizeHTMLToDom(html);});
Object.defineProperty(window,'__emmCodeSecurity',{configurable:true,value:{mermaidSandboxStatus,getStats:()=>({...stats}),resetStats:()=>{stats.calls=0;stats.imageSrc=false;},pendingHtmlMeasurements,resetCodeRenderCache,sanitizedHtml,safeHtmlDocument,measureSafeHtml,HTML_PREVIEW_CSP,ensureCodeRender,codeRenderOf,codeRenderError,disposeCodeRenders}});

 }
 onunload(){disposeCodeRenders();delete (window as unknown as {__emmCodeSecurity?:unknown}).__emmCodeSecurity;}
}
