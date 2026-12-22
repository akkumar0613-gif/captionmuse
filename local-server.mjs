import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const port=Number(process.env.PORT||8000), max=Number(process.env.MAX_UPLOAD_MB||500)*1024*1024;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
function run(command,args,env={}){return new Promise((resolve,reject)=>{const p=spawn(command,args,{env:{...process.env,...env},stdio:['ignore','pipe','pipe']});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>code?reject(Error(err||`${command} exited ${code}`)):resolve(out))})}
function multipart(req,buf){const m=/boundary=(?:"([^"]+)"|([^;]+))/i.exec(req.headers['content-type']||'');if(!m)throw Error('Expected multipart form data');const boundary=Buffer.from('--'+(m[1]||m[2]).trim());const out={};let p=0;while((p=buf.indexOf(boundary,p))>=0){p+=boundary.length;if(buf.subarray(p,p+2).toString()==='--')break;if(buf.subarray(p,p+2).toString()==='\r\n')p+=2;const hEnd=buf.indexOf('\r\n\r\n',p);if(hEnd<0)break;const head=buf.subarray(p,hEnd).toString();const next=buf.indexOf(boundary,hEnd+4);if(next<0)break;const data=buf.subarray(hEnd+4,next-2);const nm=/name="([^"]+)"/.exec(head),fm=/filename="([^"]*)"/.exec(head);if(nm)out[nm[1]]=fm?{filename:path.basename(fm[1]),data}:data.toString();p=next}return out}
function body(req){return new Promise((resolve,reject)=>{const chunks=[];let size=0;req.on('data',c=>{size+=c.length;if(size>max+1024*1024){reject(Error('Upload too large'));req.destroy()}else chunks.push(c)});req.on('end',()=>resolve(Buffer.concat(chunks)));req.on('error',reject)})}
function json(res,status,obj){res.writeHead(status,{'content-type':'application/json; charset=utf-8','access-control-allow-origin':'*'});res.end(JSON.stringify(obj))}
function saveVideo(form,dir){if(!form.video?.data?.length)throw Error('Select a video file');const f=path.join(dir,'upload'+(path.extname(form.video.filename)||'.mp4'));fs.writeFileSync(f,form.video.data);return f}
function filterPath(p){return p.replaceAll('\\','\\\\').replaceAll(':','\\:').replaceAll("'","\\'")}
const ASS_NAMED={white:'FFFFFF',black:'000000'};
function assColor(value,fallback='FFFFFF'){
  const str=String(value??'').trim();
  if(str==='transparent')return '&HFF000000';
  let hex=fallback,alpha=0;
  const m=/^0x([0-9a-f]{6})(?:@([\d.]+))?$/i.exec(str);
  if(m){hex=m[1];if(m[2]!==undefined)alpha=Math.round((1-Math.min(1,Math.max(0,parseFloat(m[2]))))*255)}
  else if(ASS_NAMED[str.toLowerCase()])hex=ASS_NAMED[str.toLowerCase()];
  else if(/^#[0-9a-f]{6}$/i.test(str))hex=str.slice(1);
  const rr=hex.slice(0,2),gg=hex.slice(2,4),bb=hex.slice(4,6);
  return `&H${alpha.toString(16).padStart(2,'0')}${bb}${gg}${rr}`.toUpperCase();
}
function assTime(sec){const cs=Math.max(0,Math.round((Number(sec)||0)*100));const h=Math.floor(cs/360000),m=Math.floor(cs%360000/6000),s=Math.floor(cs%6000/100),c=cs%100;return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(c).padStart(2,'0')}`}
function assText(text){return String(text??'').replace(/\r\n?/g,'\n').replace(/\n/g,'\\N').replaceAll('{','｛').replaceAll('}','｝')}
function assTags(name,start,end,W,H){
  const dur=Math.max(.3,end-start),ms=n=>Math.round(n*1000),cx=Math.round(W/2),y=Math.round(H-90);
  const fade=ms(Math.min(.35,dur*.4)),tags=[];
  switch(name){
    case 'none':break;
    case 'slide':case 'rise':case 'lift':tags.push(`\\fad(${fade},${fade})`,`\\move(${cx},${y+150},${cx},${y},0,${ms(Math.min(.38,dur))})`);break;
    case 'drop':tags.push(`\\fad(${fade},${fade})`,`\\move(${cx},${y-150},${cx},${y},0,${ms(Math.min(.38,dur))})`);break;
    case 'side-glide':case 'drift':tags.push(`\\fad(${fade},${fade})`,`\\move(${cx-180},${y},${cx},${y},0,${ms(Math.min(.4,dur))})`);break;
    case 'bounce':case 'spring':case 'pop':tags.push(`\\fad(${fade},${fade})`,`\\fscx70\\fscy70`,`\\t(0,${ms(Math.min(.5,dur))},\\fscx108\\fscy108)`,`\\t(${ms(Math.min(.5,dur))},${ms(Math.min(.8,dur))},\\fscx100\\fscy100)`);break;
    case 'shake':case 'wobble':case 'swing':{const a=name==='swing'?2:4;tags.push(`\\fad(${fade},${fade})`,`\\t(0,${ms(.15)},\\frz${-a})`,`\\t(${ms(.15)},${ms(.3)},\\frz${a})`,`\\t(${ms(.3)},${ms(.45)},\\frz0)`);break}
    case 'flash':case 'snap':case 'glow-in':case 'soft-zoom':tags.push(`\\fad(${ms(Math.min(.18,dur*.3))},0)`,`\\t(0,${ms(Math.min(.18,dur))},\\fscx112\\fscy112)`,`\\t(${ms(Math.min(.18,dur))},${ms(Math.min(.5,dur))},\\fscx100\\fscy100)`);break;
    case 'float':tags.push(`\\fad(${fade},${fade})`,`\\move(${cx},${y},${cx},${y-12},0,${ms(dur)})`);break;
    case 'pulse':tags.push(`\\fad(${fade},${fade})`,`\\t(0,${ms(Math.min(.6,dur))},\\fscx104\\fscy104)`,`\\t(${ms(Math.min(.6,dur))},${ms(Math.min(1.2,dur))},\\fscx100\\fscy100)`);break;
    case 'zoom-punch':tags.push(`\\fad(${fade},${fade})`,'\\fscx130\\fscy130',`\\t(0,${ms(Math.min(.25,dur))},\\fscx100\\fscy100)`);break;
    case 'glow-pulse':tags.push(`\\fad(${fade},${fade})`,'\\blur2',`\\t(0,${ms(Math.min(.6,dur))},\\blur9)`,`\\t(${ms(Math.min(.6,dur))},${ms(Math.min(1.2,dur))},\\blur2)`);break;
    case 'swing-in':tags.push(`\\fad(${fade},${fade})`,'\\frz-10',`\\t(0,${ms(Math.min(.35,dur))},\\frz0)`);break;
    case 'flicker':tags.push('\\alpha&H00&',`\\t(0,${ms(.08)},\\alpha&HFF&)`,`\\t(${ms(.08)},${ms(.16)},\\alpha&H00&)`,`\\t(${ms(.16)},${ms(.24)},\\alpha&HFF&)`,`\\t(${ms(.24)},${ms(.32)},\\alpha&H00&)`);break;
    default:tags.push(`\\fad(${fade},${fade})`)
  }
  return tags.join('')
}
async function probeMedia(file){
  try{const out=await run('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height','-of','json',file]);const data=JSON.parse(out),v=(data.streams||[]).find(s=>s.codec_type==='video'),a=(data.streams||[]).some(s=>s.codec_type==='audio');if(v?.width&&v?.height)return {W:v.width,H:v.height,hasAudio:a}}catch{}
  return {W:1080,H:1920,hasAudio:true}
}
const server=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://localhost');
  if(req.method==='OPTIONS'){res.writeHead(204,{'access-control-allow-origin':'*','access-control-allow-methods':'POST,GET,OPTIONS','access-control-allow-headers':'content-type'});return res.end()}
  if(u.pathname==='/robots.txt'){res.writeHead(200,{'content-type':'text/plain; charset=utf-8'});return res.end('User-agent: *\nAllow: /\nSitemap: '+(process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL||`${req.headers['x-forwarded-proto']||'https'}://${req.headers.host}`)+'/sitemap.xml\n')}
  if(u.pathname==='/sitemap.xml'){const base=(process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL||`${req.headers['x-forwarded-proto']||'https'}://${req.headers.host}`).replace(/\/$/,'');res.writeHead(200,{'content-type':'application/xml; charset=utf-8'});return res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url></urlset>`)}
  if(u.pathname==='/api/health')return json(res,200,{ok:true,maxUploadMb:Number(process.env.MAX_UPLOAD_MB||500),transcription:fs.existsSync(path.join(root,`sherpa-onnx-whisper-${process.env.ASR_MODEL||'base'}`,`${process.env.ASR_MODEL||'base'}-encoder.int8.onnx`))?'ready':'model missing',video_export:true,maxUploadMb:Number(process.env.MAX_UPLOAD_MB||500)});
  if(req.method==='POST'&&['/api/transcribe','/api/export'].includes(u.pathname)){
    const form=multipart(req,await body(req)),dir=fs.mkdtempSync(path.join(os.tmpdir(),'captionmuse-'));
    try{
      const input=saveVideo(form,dir);
      if(u.pathname==='/api/transcribe'){
        const wav=path.join(dir,'audio.wav');
        await run('ffmpeg',['-v','error','-y','-i',input,'-vn','-ac','1','-ar','16000','-f','wav',wav]);
        const py=process.env.PYTHON_BIN||'python',purelib=(await run(py,['-c','import sysconfig; print(sysconfig.get_paths()["purelib"])'])).trim();
        const prefix=process.env.PREFIX||'',lib=path.join(purelib,'sherpa_onnx','lib'),env={LD_LIBRARY_PATH:[prefix?path.join(prefix,'lib'):'',lib,process.env.LD_LIBRARY_PATH||''].filter(Boolean).join(':')};
        const preload=path.join(lib,'libonnxruntime.so');if(fs.existsSync(preload))env.LD_PRELOAD=preload;
        const result=await run(py,[path.join(root,'transcribe_local.py'),wav,form.language||'auto',form.caption_language||'same'],env);
        return json(res,200,JSON.parse(result));
      }
      let rows;try{rows=JSON.parse(form.captions||'[]')}catch{throw Error('Invalid captions')}
      if(!Array.isArray(rows)||!rows.length)throw Error('Add captions first');
      const animationNames=['fade','slide','bounce','none','rise','drop','side-glide','shake','pop','flash','float','swing','snap','drift','pulse','wobble','lift','soft-zoom','spring','glow-in','zoom-punch','glow-pulse','swing-in','flicker'];
      const themeSpecs=[['white','0x160D1B@0.9','1','0x120C18@0.78',1],['0xFFE46B','0x17111B@0.95','0','black@0',1.08],['0xFFE2F7','0xF448CD@0.95','0','black@0',1.02],['0xD5FFFF','0x20D9EF@0.95','0','black@0',1.02],['white','0x302047@0.9','1','0x8962D2@0.92',1],['0xCAFFDF','0x123B32@0.9','1','0x07231F@0.8',1.05],['0xFFF0E8','0x8F2C32@0.9','1','0xDC4D5C@0.88',1.04],['0xFFF2D9','0x5B2816@0.9','1','0xD66930@0.9',1],['0xFFF5DF','0x3A251B@0.9','1','0x1B120F@0.78',0.98],['0xE1F7FF','0x183149@0.9','1','0x0D2032@0.83',1],['0xE6FF6B','0x253500@0.9','1','0x192200@0.82',1.06],['0xF3E4FF','0x9654FF@0.95','0','black@0',1.04],['0xFFE9DD','0x5C243B@0.9','1','0x3D172B@0.85',1],['white','0x171717@0.9','1','black@0.72',0.98],['white','0x27202E@0.9','1','0x141018@0.8',1],['white','0x193C72@0.9','1','0x143A75@0.9',1.02],['0xFFF3E4','0x6B150E@0.9','1','0x771F16@0.9',1.06],['0xB5FFAC','0x174A20@0.9','1','0x051409@0.82',0.98],['0xFFF0FB','0xFF56B7@0.95','1','0x4B1639@0.7',1.1],['0xE9F7FF','0x214F7D@0.9','1','0x143049@0.82',1],['0xFFF0DF','0x9A3C27@0.9','1','0x3A1714@0.8',1.05],['0xE0FFFF','0x16565C@0.9','1','0x0D292E@0.83',1],['0xF7EDFF','0x694399@0.9','1','0x2A1945@0.83',1],['white','0x15101A@0.95','1','0x08070A@0.88',1.07],['0xFFE8F4','0xFF6FAE@0.9','1','0x541434@0.82',1.04],['0xEAFF7A','0x1D2B00@0.95','0','black@0',1.06],['0xEAFFFF','0x1B4B57@0.9','1','0x091F26@0.72',1],['0xFFF4EC','0x7A2F1D@0.9','1','0x5A1E12@0.9',1.03],['0xF5F0E6','0x141414@0.9','1','0x080808@0.8',1],['0xFFF3FB','0xFF5CD0@0.95','1','0x460C3A@0.78',1.08],['0xFFF3D6','0x6D3A12@0.9','1','0x783C14@0.88',1.02],['0xE8F0FF','0x101C3A@0.9','1','0x080F22@0.85',1],['0xFFE9E9','0x5A0D0D@0.95','1','0x781014@0.9',1.05],['0xEAFFF2','0x0E3A2B@0.9','1','0x0A281E@0.85',1],['0xF6EAFF','0x8A4FFF@0.95','1','0x2E1254@0.8',1.02],['0xFFF6DF','0x7A4B00@0.9','1','0x3C2400@0.85',1.05]];
      const index=Math.max(0,Math.min(themeSpecs.length-1,Number(form.style)||0)),spec=themeSpecs[index];
      const animation=animationNames[Number(form.animation)]||'fade';
      const {W,H,hasAudio}=await probeMedia(input);
      const fontsize=Math.max(12,H*0.045*Number(spec[4]||1));
      const boxed=String(spec[2])==='1';
      const primary=assColor(spec[0],'FFFFFF'),border=assColor(spec[1],'000000'),boxColor=assColor(spec[3],'000000');
      const marginX=Math.round(W*0.07),marginV=Math.round(H*0.083);
      const outlineW=boxed?Math.max(10,Math.round(H*0.012)):Math.max(1.5,H*0.0025);
      const shadow=boxed?0:Math.max(1,H*0.0015);
      const styleLine=`Style: Default,Noto Sans Devanagari,${fontsize.toFixed(1)},${primary},${primary},${boxed?boxColor:border},${boxed?boxColor:'&H80000000'},-1,0,0,0,100,100,0,0,${boxed?3:1},${outlineW.toFixed(1)},${shadow.toFixed(1)},2,${marginX},${marginX},${marginV},1`;
      const events=rows.map(r=>{
        const start=Math.max(0,Number(r.start)||0),end=Math.max(start+.25,Number(r.end)||start+3);
        const tagBlock=assTags(animation,start,end,W,H);
        return `Dialogue: 0,${assTime(start)},${assTime(end)},Default,,0,0,0,,${tagBlock?`{${tagBlock}}`:''}${assText(r.text)}`;
      });
      const assFile=path.join(dir,'captions.ass');
      fs.writeFileSync(assFile,['[Script Info]','Title: CaptionMuse','ScriptType: v4.00+','WrapStyle: 0','ScaledBorderAndShadow: yes',`PlayResX: ${W}`,`PlayResY: ${H}`,'','[V4+ Styles]','Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',styleLine,'','[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',...events].join('\n'),'utf8');
      const output=path.join(dir,'captionmuse-captioned.mp4');
      const fontsDir=fs.existsSync('/system/fonts')?'/system/fonts':null;
      const assFilter=`ass=filename='${filterPath(assFile)}'${fontsDir?`:fontsdir='${filterPath(fontsDir)}'`:''}:shaping=complex`;
      const lookFilters={vivid:'eq=contrast=1.06:saturation=1.25',warm:'colorbalance=rs=.08:gs=.02:bs=-.06',cool:'colorbalance=rs=-.05:bs=.08',cinematic:'eq=contrast=1.08:saturation=.92,vignette',mono:'hue=s=0,eq=contrast=1.05',sepia:'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131'};
      const target={1080:1080,'4k':2160}[form.resolution],vf=[];
      if(target)vf.push(`scale='if(gte(iw,ih),-2,${target})':'if(gte(iw,ih),${target},-2)':flags=lanczos`);
      if(lookFilters[form.look])vf.push(lookFilters[form.look]);
      const enhance=form.enhance||'none';
      if(enhance==='video'||enhance==='both')vf.push('hqdn3d=1.5:1.5:3:3,unsharp=5:5:0.8:3:3:0.4');
      vf.push(assFilter);
      const audioFilter=(enhance==='audio'||enhance==='both')?'highpass=f=80,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11':null;
      const args=['-hide_banner','-loglevel','error','-y','-i',input,'-vf',vf.join(',')];
      if(audioFilter&&hasAudio)args.push('-af',audioFilter);
      args.push('-c:v','libx264','-preset','veryfast','-crf','21');
      if(hasAudio)args.push('-c:a','aac','-b:a','192k');else args.push('-an');
      args.push('-movflags','+faststart',output);
      await run('ffmpeg',args);
      res.writeHead(200,{'content-type':'video/mp4','content-disposition':'attachment; filename="captionmuse-captioned.mp4"','access-control-allow-origin':'*'});
      fs.createReadStream(output).pipe(res);res.on('close',()=>fs.rmSync(dir,{recursive:true,force:true}));return;
    }catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e}
  }
  let reqPath=decodeURIComponent(u.pathname);if(reqPath==='/')reqPath='/index.html';const f=path.resolve(root,'.'+reqPath);
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory())return json(res,404,{detail:'Not found'});
  res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
}catch(e){json(res,500,{detail:e.message||'Server error'})}});
server.listen(port,'0.0.0.0',()=>console.log(`CaptionMuse running at http://127.0.0.1:${port}`));
