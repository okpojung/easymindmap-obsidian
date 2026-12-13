import {buildModel,signature,notesBag} from '../src/model';
import {layoutModel} from '../src/render';
import {readPreferences,planPreferences} from '../src/preferences';
import {verifyPlan} from '../src/edits';
let checks=0;function ok(v:unknown,msg:string){checks++;if(!v)throw Error(msg);}
const text='# Root\n\nKeep paragraph.\n\n## A\n- leaf\n\n# Other\n- second leaf\n';
const legacy={canvasMode:'freeform',freePos:[{dx:123,dy:-45},{dx:-500,dy:300}]};
const withLegacy=text.replace('# Root\n','# Root\n\n```emm\nobsidian:\n  settings: '+JSON.stringify(JSON.stringify(legacy))+'\n```\n');
for(const crlf of [false,true]){
 const source=crlf?withLegacy.replace(/\n/g,'\r\n'):withLegacy,m=buildModel(source,'qa')!,plain=buildModel(crlf?text.replace(/\n/g,'\r\n'):text,'qa')!;
 const coords=(nodes:ReturnType<typeof layoutModel>)=>nodes.map(n=>[n.text,n.x,n.y,n.w,n.h]);
 ok(JSON.stringify(coords(layoutModel(m,'radial-bidirectional')))===JSON.stringify(coords(layoutModel(plain,'radial-bidirectional'))),'legacy positions ignored');
 ok((m.map as any).canvasMode==='mindmap'&&(m.map as any).rootPos===undefined&&m.map.centers?.every(c=>c.pos===undefined),'render model is automatic');
 ok(m.text===source,'render never rewrites markdown');
 const p=planPreferences(m,{spacingX:1.3});if('refuse'in p)throw Error(p.refuse);const v=verifyPlan(m,p);if(!v.ok)throw Error('verification');
 ok(JSON.stringify((readPreferences(v.model).settings as any).freePos)===JSON.stringify(legacy.freePos),'legacy coordinates survive unrelated edit');
 ok((readPreferences(v.model).settings as any).canvasMode==='freeform','legacy mode preserved in file');
 ok(JSON.stringify(signature(m))===JSON.stringify(signature(v.model)),'structure preserved');
 ok(JSON.stringify(notesBag(m))===JSON.stringify(notesBag(v.model)),'notes preserved');
 const reopened=buildModel(v.text,'qa')!;ok((readPreferences(reopened).settings as any).canvasMode==='freeform','legacy survives reopen');layoutModel(reopened,'tree-right');ok((reopened.map as any).canvasMode==='mindmap','reopen remains automatic');
 if(crlf)ok(!/(?<!\r)\n/.test(v.text),'CRLF preserved');
}
console.log('legacyPlacementV03: '+checks+' checks passed');
