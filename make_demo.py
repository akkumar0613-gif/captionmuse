from pathlib import Path
import subprocess

src=Path('/data/user/0/ai.antigem/files/home/.antigem/uploads/9cffb218ecfc4365/VID-20261219-WA0000.mp4')
out=Path(__file__).resolve().parent/'captionmuse-demo-captioned.mp4'
txt=out.with_suffix('.txt')
txt.write_text('बाप से बढ़कर सलाह,\nऔर भाई से बढ़कर साथ\nकोई नहीं देता।',encoding='utf-8')
font='/system/fonts/NotoSansDevanagari-VF.ttf'
draw=(f"drawtext=fontfile='{font}':textfile='{txt}':fontsize=38:fontcolor=white:line_spacing=13:"
      "borderw=2:bordercolor=0x160D1B@0.9:box=1:boxcolor=0x120C18@0.76:boxborderw=18:"
      "x=(w-text_w)/2:y=h-text_h-105:alpha='if(lt(t,0.5),(t-0.15)/0.35,if(gt(t,8.6),(9.1-t)/0.5,1))'")
cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(src),'-vf',draw,'-c:v','libx264','-preset','veryfast','-crf','20','-c:a','aac','-b:a','192k','-movflags','+faststart',str(out)]
subprocess.run(cmd,check=True)
txt.unlink(missing_ok=True)
print(out)
