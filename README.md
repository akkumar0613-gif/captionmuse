# CaptionMuse

Local caption studio with multilingual Whisper transcription and burned-in MP4 export. Language defaults to Auto detect, so users do not need to identify the speech language first. Captions use the detected language's script; Hindi speech is written in Devanagari. The Whisper base int8 model is included in `sherpa-onnx-whisper-base/` for better recognition than the previous tiny model.

## Start in AntiGem / Termux

From this folder run:

```sh
sh start.sh
```

Then open `http://127.0.0.1:8000`. The backend uses the installed `sherpa-onnx` Python package, Node, and FFmpeg. No API key is needed. Captions are generated on device. Whisper base is multilingual and supports the selected language codes; accuracy is improved but remains best effort, especially with noisy or mixed-language audio. The template library has nine category rails plus a searchable 480-combination browser. Video export renders captions as ASS subtitles through libass with system font fallback, so Devanagari and the other supported scripts render correctly.

The app accepts videos up to 500 MB. Keep the local server running while using the page. This development server is intended for local use, not public internet exposure.

## Caption language and export options

The sidebar has a Caption language setting: Same as spoken (default), English (Whisper translate), or Hinglish (Roman, a Devanagari-to-Latin transliteration of the transcript). Export settings offer Original/1080p/4K resolution, a look filter (Vivid, Warm, Cool, Cinematic, Black & White, Sepia) and optional video sharpening or audio cleanup (denoise plus loudness normalization). 4K is an upscale when the source is smaller, and it takes noticeably longer to render on a phone.

## Free public hosting

`render.yaml` configures the free Render web service. Render's free service has limited memory and CPU and may sleep when idle, so the deployment uses Whisper tiny and a 25 MB upload cap. It may take longer to transcribe than the local app. To deploy, connect a public Git repository containing this folder to Render and create a Blueprint from `render.yaml`. Render gives the service a public `onrender.com` URL. No Google Cloud billing is used.

After the public URL is live, Google can crawl the app's `robots.txt` and `sitemap.xml`. To request indexing directly, add and verify the site in Google Search Console, then submit the sitemap or inspect the homepage. Indexing requests are not guaranteed to appear in results.
