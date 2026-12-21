"""CaptionMuse local API. Install requirements and run: python server.py"""
import json, os, shutil, subprocess, tempfile
from pathlib import Path
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from fastapi.staticfiles import StaticFiles
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent
MAX_BYTES = 500 * 1024 * 1024
app = FastAPI(title="CaptionMuse API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
model = None

def whisper():
    global model
    if model is None:
        model = WhisperModel(os.getenv("WHISPER_MODEL", "small"), device=os.getenv("WHISPER_DEVICE", "cpu"), compute_type=os.getenv("WHISPER_COMPUTE", "int8"))
    return model

async def save_upload(upload: UploadFile, folder: str) -> Path:
    suffix = Path(upload.filename or "video.mp4").suffix[:12] or ".mp4"
    path = Path(folder) / ("input" + suffix)
    size = 0
    with path.open("wb") as out:
        while chunk := await upload.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_BYTES:
                raise HTTPException(413, "Video is larger than 500 MB")
            out.write(chunk)
    if not size:
        raise HTTPException(400, "The uploaded video is empty")
    return path

@app.get("/api/health")
def health():
    return {"ok": True, "transcription": "ready", "video_export": shutil.which("ffmpeg") is not None}

@app.post("/api/transcribe")
async def transcribe(video: UploadFile = File(...), language: str = Form("en")):
    with tempfile.TemporaryDirectory(prefix="cm-transcribe-") as tmp:
        path = await save_upload(video, tmp)
        try:
            segments, info = whisper().transcribe(str(path), language=language, vad_filter=True, beam_size=5, word_timestamps=False)
            data = [{"start": round(x.start, 2), "end": round(x.end, 2), "text": x.text.strip()} for x in segments if x.text.strip()]
        except Exception as exc:
            raise HTTPException(500, f"Transcription failed: {exc}")
        return {"language": info.language, "segments": data}

@app.post("/api/export")
async def export(video: UploadFile = File(...), captions: str = Form(...)):
    if not shutil.which("ffmpeg"):
        raise HTTPException(503, "FFmpeg is not installed on the server")
    try:
        rows = json.loads(captions)
        if not isinstance(rows, list) or not rows:
            raise ValueError()
        for row in rows:
            if not isinstance(row.get("text"), str) or len(row["text"]) > 1000:
                raise ValueError()
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(400, "Invalid caption data")
    tmp = tempfile.TemporaryDirectory(prefix="cm-export-")
    path = await save_upload(video, tmp.name)
    srt = Path(tmp.name) / "captions.srt"
    def ts(sec):
        ms = max(0, round(float(sec) * 1000)); h, rem = divmod(ms, 3600000); m, rem = divmod(rem, 60000); s, ms = divmod(rem, 1000)
        return f"{h:02}:{m:02}:{s:02},{ms:03}"
    with srt.open("w", encoding="utf-8") as f:
        for i, row in enumerate(rows):
            start = max(0, float(row.get("start", 0))); end = max(start + .2, float(row.get("end", start + 3)))
            f.write(f"{i+1}\n{ts(start)} --> {ts(end)}\n{row['text'].replace(chr(13),' ').replace(chr(10),' ')}\n\n")
    out = Path(tmp.name) / "captionmuse-captioned.mp4"
    # Use FFmpeg's subtitles filter; output keeps the input audio track.
    safe_srt = str(srt).replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(path), "-vf", f"subtitles='{safe_srt}'", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out)]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=3600)
    if proc.returncode:
        tmp.cleanup()
        raise HTTPException(500, "Video rendering failed. Check that FFmpeg has libass support.")
    return FileResponse(out, media_type="video/mp4", filename="captionmuse-captioned.mp4", background=BackgroundTask(tmp.cleanup))

app.mount("/", StaticFiles(directory=ROOT, html=True), name="site")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")), reload=False)
