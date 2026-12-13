import {htmlSourceForPreview} from '../src/emm-ui/html-source';
let count=0;const ok=(v:unknown,label:string)=>{count++;if(!v)throw Error(label);};
const inputs=[
 '<script>alert(1)</script><p>safe</p>',
 '<svg><image href="http://127.0.0.1/probe"/></svg><p>safe</p>',
 '<math><mtext><img src="http://127.0.0.1/probe"></mtext></math>',
 '<img src="https://example.invalid/a.png" onerror="x()">',
 '<img src="&#104;ttps://example.invalid/a.png">',
 '<iframe src="https://example.invalid"></iframe><object data="x"></object>',
 '<meta http-equiv="refresh" content="0;url=https://example.invalid"><base href="https://example.invalid">',
 '<style>@import "https://example.invalid";</style><link rel="stylesheet" href="x">',
 '<div style="background-image:url(https://example.invalid);color:red">safe</div>',
 '<div style="font-family:RemoteProbe;position:fixed;color:#123456">safe</div>',
 '<form action="https://example.invalid"><input autofocus><button>go</button></form>',
 '<template><img src="https://example.invalid"></template>',
 '<a href="javascript:alert(1)" target="_top" ping="https://example.invalid">safe</a>',
 '<img srcset="https://example.invalid 2x" data-emm-raster="0">',
 '<div style="background-color:u\\72l(https://example.invalid)">safe</div>',
];
for(const input of inputs){const output=htmlSourceForPreview(input);ok(!/<(?:script|svg|math|iframe|object|meta|base|style|link|form|input|button|template)\b/i.test(output),'active elements excluded');ok(!/\s(?:href|src|srcset|onerror|onclick|ping|action|data-emm-raster)=/i.test(output),'resource/event attributes excluded');ok(!/url\s*\(|font-family|position:|@import|example\.invalid|127\.0\.0\.1/i.test(output),'resource CSS and URLs excluded');}
const safe=htmlSourceForPreview('<section style="padding:12px;color:#123456;background-color:#eff6ff"><h3>한글</h3><p title="&lt;/body&gt;">문단</p><table><tr><th>A</th></tr><tr><td>B</td></tr></table></section>');ok(safe.includes('color:#123456'),'numeric hex color retained');ok(safe.includes('<h3>한글</h3>')&&safe.includes('<td>B</td>'),'content and structure preserved');ok(safe.includes('title="&lt;/body&gt;"'),'attribute delimiter escaped');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQJkAAAAASUVORK5CYII=';ok(htmlSourceForPreview('<img src="data:image/png;base64,'+png+'">').includes('src="data:image/png'),'bounded PNG data supported');ok(!htmlSourceForPreview('<img src="data:image/png;base64,'+btoa('<svg/>')+'">').includes('src='),'MIME spoofing rejected');
for(const text of ['x'.repeat(50001),'<div>'.repeat(70)+'x'+'</div>'.repeat(70),'<br>'.repeat(1501)]){let refused=false;try{htmlSourceForPreview(text);}catch{refused=true;}ok(refused,'size or depth cap');}
console.log('htmlPreviewV03: '+count+' checks passed');
