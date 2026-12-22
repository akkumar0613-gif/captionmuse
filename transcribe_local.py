import json, os, re, sys, wave
from array import array
import sherpa_onnx

DEV_VOWELS = {'अ':'a','आ':'aa','इ':'i','ई':'i','उ':'u','ऊ':'u','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au','ऍ':'e','ऑ':'o'}
DEV_MATRAS = {'ा':'a','ि':'i','ी':'i','ु':'u','ू':'u','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ॉ':'o','ॅ':'e'}
DEV_CONSONANTS = {'क':'k','ख':'kh','ग':'g','घ':'gh','ङ':'ng','च':'ch','छ':'chh','ज':'j','झ':'jh','ञ':'ny','ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n','त':'t','थ':'th','द':'d','ध':'dh','न':'n','प':'p','फ':'ph','ब':'b','भ':'bh','म':'m','य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h','ळ':'l'}
DEV_NUKTA = {'क':'q','ख':'kh','ग':'g','ज':'z','ड':'r','ढ':'rh','फ':'f','य':'y'}
DEV_DIGITS = {chr(0x966+i): str(i) for i in range(10)}

def split_text(text, duration, max_words=7):
    """Ek lambe transcript ko punctuation/word count par chhoti caption lines me todta hai."""
    parts = re.split(r'(?<=[,.?!।;:])\s+', ' '.join(str(text).split()))
    chunks = []
    for part in parts:
        words = part.split()
        while len(words) > max_words:
            chunks.append(' '.join(words[:max_words])); words = words[max_words:]
        if words:
            chunks.append(' '.join(words))
    total = sum(len(c) for c in chunks) or 1
    out, t = [], 0.0
    for i, chunk in enumerate(chunks):
        span = duration * len(chunk) / total
        end = duration if i == len(chunks) - 1 else min(duration, t + span)
        out.append({'start': round(t, 2), 'end': round(max(t + .4, end), 2), 'text': chunk})
        t = end
    return out

def to_hinglish(text):
    """Devanagari ko colloquial Roman (Hinglish) me likhta hai; Latin text waise hi rehta hai."""
    chars = list(str(text))
    out, i = [], 0
    while i < len(chars):
        ch = chars[i]
        if ch in DEV_CONSONANTS:
            base, j = DEV_CONSONANTS[ch], i + 1
            if j < len(chars) and chars[j] == '\u093c':
                base, j = DEV_NUKTA.get(ch, base), j + 1
            nxt = chars[j] if j < len(chars) else ''
            out.append(base)
            if nxt in DEV_MATRAS or nxt == '\u094d':
                pass
            elif nxt in ('\u0902', '\u0901', '\u0903'):
                out.append('a')
            elif nxt in DEV_CONSONANTS or nxt in DEV_VOWELS:
                out.append('a')
            i = j
            continue
        if ch == '\u094d':
            i += 1
        elif ch in DEV_MATRAS:
            out.append(DEV_MATRAS[ch]); i += 1
        elif ch in DEV_VOWELS:
            out.append(DEV_VOWELS[ch]); i += 1
        elif ch in ('\u0902', '\u0901'):
            out.append('n'); i += 1
        elif ch == '\u0903':
            out.append('h'); i += 1
        elif ch in DEV_DIGITS:
            out.append(DEV_DIGITS[ch]); i += 1
        elif ch in ('\u200c', '\u200d'):
            i += 1
        elif ch == '।':
            out.append('.'); i += 1
        else:
            out.append(ch); i += 1
    return ''.join(out)

wav_path, language = sys.argv[1], sys.argv[2]
caption_language = sys.argv[3] if len(sys.argv) > 3 else 'same'
whisper_language = '' if language in ('auto', 'und') else language
root=os.path.dirname(os.path.abspath(__file__))
requested=os.getenv('ASR_MODEL','auto').lower()
small=os.path.join(os.environ.get('TMPDIR','/nonexistent'),'sherpa-onnx-whisper-small')
def packaged(name): return os.path.join(root,f'sherpa-onnx-whisper-{name}')
def has_model(folder,name): return all(os.path.isfile(os.path.join(folder,f'{name}-{part}')) for part in ('encoder.int8.onnx','decoder.int8.onnx','tokens.txt'))
if requested in ('tiny','base','small') and has_model(packaged(requested),requested):
    model=packaged(requested);stem=requested
elif has_model(small,'small'):
    model=small;stem='small'
else:
    for name in ('base','small','tiny'):
        if has_model(packaged(name),name): model=packaged(name);stem=name;break
    else: raise RuntimeError('No ASR model files found')
cpus=max(1,min(4,os.cpu_count() or 2))
try:
    quota=open('/sys/fs/cgroup/cpu.max').read().split()
    if quota[0]!='max': cpus=max(1,min(cpus,int(float(quota[0])/float(quota[1]))))
except Exception: pass
num_threads=max(1,int(os.getenv('ASR_THREADS') or cpus))
recognizer=sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=os.path.join(model,f'{stem}-encoder.int8.onnx'),
    decoder=os.path.join(model,f'{stem}-decoder.int8.onnx'),
    tokens=os.path.join(model,f'{stem}-tokens.txt'),
    language=whisper_language, task='translate' if caption_language == 'en' else 'transcribe', num_threads=num_threads,
    enable_segment_timestamps=os.getenv('ASR_SEGMENT_TIMESTAMPS','1')!='0',
)

with wave.open(wav_path,'rb') as f:
    if f.getnchannels()!=1 or f.getframerate()!=16000 or f.getsampwidth()!=2:
        raise RuntimeError('Audio conversion did not produce 16 kHz mono PCM')
    raw=f.readframes(f.getnframes()); pcm=array('h'); pcm.frombytes(raw)
    if sys.byteorder!='little': pcm.byteswap()
    samples=[v/32768.0 for v in pcm]
stream=recognizer.create_stream()
stream.set_option('max_tokens_per_second','20')
stream.set_option('max_context_tokens','-1')
stream.accept_waveform(16000,samples);recognizer.decode_stream(stream)
result=stream.result
segments=[]
try: texts=getattr(result,'tokens',[]) or []
except (UnicodeDecodeError, RuntimeError): texts=[]
try: times=getattr(result,'timestamps',[]) or []
except (UnicodeDecodeError, RuntimeError): times=[]
# Whisper segment timestamps are not exposed consistently by sherpa versions;
# rebuild words from sentencepiece tokens, then group them into short caption lines.
if texts and times and len(texts)==len(times):
    words=[]
    for token,t in zip(texts,times):
        token=str(token);t=float(t)
        if token.startswith('<|'):
            continue
        piece=token.replace('▁',' ').strip()
        if not piece:
            continue
        if token.startswith('▁') or not words:
            words.append({'start':t,'end':t,'text':piece})
        else:
            words[-1]['text']+=piece
            words[-1]['end']=t
    line=[]
    def flush():
        if line:
            segments.append({'start':line[0]['start'],'end':max(line[0]['start']+.5,line[-1]['end']+.3),'text':' '.join(w['text'] for w in line)})
            line.clear()
    for w in words:
        if line:
            gap=w['start']-line[-1]['end']
            if gap>=0.55 or (w['end']-line[0]['start'])>3.6 or len(line)>=7:
                flush()
        line.append(w)
        if w['text'][-1:] in '.?!।' and len(line)>=2:
            flush()
    flush()
if not segments:
    text=str(getattr(result,'text','')).strip()
    if text:segments=split_text(text,len(samples)/16000)
if caption_language == 'hinglish':
    for segment in segments:
        segment['text'] = to_hinglish(segment['text'])
print(json.dumps({'language':language,'segments':segments},ensure_ascii=False))
