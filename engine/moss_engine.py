#!/usr/bin/env python3
"""MOSS engine: one process carrying both engines for Miyu.

  stt.engine.transcribe  — MOSS-Transcribe-Diarize 0.9B, speech to text
  tts.engine.synthesize  — MOSS VITS voice, text to speech
  tts.engine.voices      — the voice list

Both models load lazily, each on its own first use.
"""
from __future__ import annotations

import base64
import io
import json
import os
import sys
import tempfile
import threading
import time
import traceback
import urllib.parse
import urllib.request
import wave
from pathlib import Path

PROTOCOL = [1, 1]
HEAD = {"kind": "moss-engine", "version": "0.1.0"}

HERE = Path(__file__).resolve().parent
VENDOR = HERE.parent / "vendor"
sys.path.insert(0, str(VENDOR))

PROMPTS = {
    "zh": "请把这段语音转写成文字，只输出文字内容，不要添加时间戳或说话人标签。",
    "en": "Transcribe this audio into plain text. Output only the text, without timestamps or speaker labels.",
}
DEFAULT_PROMPT = "Transcribe the speech into plain text, in its own language, without timestamps or speaker labels."

_out_lock = threading.Lock()
_seq = 0
_pending: dict[str, list] = {}
_inbox: list[dict] = []


def log(*args):
    print("[moss-engine]", *args, file=sys.stderr, flush=True)


def send(obj: dict) -> None:
    line = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    with _out_lock:
        sys.stdout.write(line + "\n")
        sys.stdout.flush()


def reply(rid, result):
    send({"jsonrpc": "2.0", "id": rid, "result": result})


def fail(rid, code: int, reason: str, message: str):
    send({"jsonrpc": "2.0", "id": rid, "error": {"code": code, "message": message, "data": {"reason": reason}}})


def call(method: str, params: dict, timeout: float = 60.0):
    global _seq
    _seq += 1
    rid = f"m{_seq}"
    slot: list = []
    _pending[rid] = slot
    send({"jsonrpc": "2.0", "id": rid, "method": method, "params": params})
    deadline = time.time() + timeout
    while not slot:
        if time.time() > deadline:
            _pending.pop(rid, None)
            raise TimeoutError(f"{method} timed out")
        line = sys.stdin.readline()
        if not line:
            raise SystemExit(0)
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            continue
        mid = msg.get("id")
        if mid is not None and mid in _pending:
            _pending[mid].append(msg)
        elif msg.get("method"):
            _inbox.append(msg)
    _pending.pop(rid, None)
    msg = slot[0]
    if "error" in msg:
        err = msg["error"] or {}
        reason = (err.get("data") or {}).get("reason") or err.get("message") or "error"
        raise RuntimeError(f"{method}: {reason}")
    return msg.get("result") or {}


def fetch_blob(blob_hash: str) -> bytes:
    out: list[bytes] = []
    offset = 0
    while True:
        r = call("blob.get", {"blob": blob_hash, "offset": offset, "length": 512 * 1024}, timeout=120)
        raw = base64.b64decode(r.get("data") or "")
        out.append(raw)
        offset += len(raw)
        if not raw or offset >= int(r.get("size") or 0):
            break
    return b"".join(out)


def upload_blob(data: bytes, name: str, media_type: str) -> str:
    opened = call("blob.open", {"name": name, "media_type": media_type, "size": len(data)})
    upload = opened["upload"]
    step = 512 * 1024
    for offset in range(0, len(data), step):
        chunk = data[offset:offset + step]
        call("blob.write", {"upload": upload, "offset": offset, "data": base64.b64encode(chunk).decode()},
             timeout=120)
    return call("blob.close", {"upload": upload})["blob"]


class SttEngine:
    def __init__(self):
        self.model = None
        self.processor = None
        self.device = None
        self.dtype = None
        self.lock = threading.Lock()
        self.model_path = os.environ.get("MOSS_STT_MODEL", "~/models/MOSS-Transcribe-Diarize")

    def reset(self, cfg: dict):
        mp = cfg.get("stt_model")
        if isinstance(mp, str) and mp.strip():
            self.model_path = mp.strip()
        self.model = None
        self.processor = None

    def ensure(self):
        if self.model is not None:
            return
        import torch
        from transformers import AutoModelForCausalLM, AutoProcessor

        cuda = torch.cuda.is_available() and DEVICE_PREF != "cpu"
        self.device = torch.device("cuda:0" if cuda else "cpu")
        self.dtype = torch.bfloat16 if cuda else torch.float32
        path = os.path.expanduser(self.model_path)
        t0 = time.time()
        log(f"loading STT model from {path} on {self.device}")
        self.model = (AutoModelForCausalLM.from_pretrained(
            path, trust_remote_code=True, dtype="auto", attn_implementation="sdpa")
            .to(dtype=self.dtype).to(self.device).eval())
        self.processor = AutoProcessor.from_pretrained(path, trust_remote_code=True)
        log(f"STT ready in {time.time() - t0:.1f}s")

    def transcribe(self, wav: bytes, language: str) -> str:
        try:
            from moss_transcribe_diarize.inference_utils import (
                build_transcription_messages, generate_transcription)
        except ImportError:  # 没装上游那份包时用包里自带的最小实现
            from stt_infer import build_transcription_messages, generate_transcription
        with self.lock:
            self.ensure()
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
                f.write(wav)
                tmp = f.name
            try:
                messages = build_transcription_messages(tmp, prompt=PROMPTS.get(language, DEFAULT_PROMPT))
                got = generate_transcription(
                    self.model, self.processor, messages, max_new_tokens=4096,
                    do_sample=False, device=self.device, dtype=self.dtype)
                return clean_text(got.get("text") or "")
            finally:
                try:
                    os.unlink(tmp)
                except OSError:
                    pass


class TtsEngine:
    def __init__(self):
        self.impl = None
        self.lock = threading.Lock()
        self.model_dir = os.environ.get("MOSS_TTS_MODEL", "~/models/moss-vits")

    def reset(self, cfg: dict):
        mp = cfg.get("tts_model")
        if isinstance(mp, str) and mp.strip():
            self.model_dir = mp.strip()
        self.impl = None

    def ensure(self):
        if self.impl is not None:
            return self.impl
        from moss_tts_core import MossVits

        t0 = time.time()
        log(f"loading voice from {self.model_dir}")
        self.impl = MossVits(self.model_dir, DEVICE_PREF)
        log(f"voice ready in {time.time() - t0:.1f}s on {self.impl.device}")
        return self.impl

    def wav_bytes(self, text: str, speed: float) -> tuple[bytes, int]:
        import numpy as np
        impl = self.ensure()
        audio = impl.synthesize(pronounce(text), speed)
        pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2")
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(impl.sampling_rate)
            w.writeframes(pcm.tobytes())
        return buf.getvalue(), int(round(len(pcm) / impl.sampling_rate * 1000))


DEVICE_PREF = os.environ.get("MOSS_DEVICE", "auto")
STT = SttEngine()
TTS = TtsEngine()

# 模型从 Hugging Face 拉：识别约 1.9 GB，声线约 152 MB。国内先走镜像。
MODELS = {
    "stt": {"repo": "OpenMOSS-Team/MOSS-Transcribe-Diarize", "name": "识别模型", "files": None},
    "tts": {"repo": "OpenMOSS/moss-vits-model", "name": "声线模型", "files": ("moss.pth", "config.json")},
}
USER_AGENT = "miyu-moss-bundle/0.4"
DL = {"running": False, "which": "", "bytes": 0, "error": None, "done": False}
DL_LOCK = threading.Lock()


def base_urls() -> list[str]:
    env = (os.environ.get("HF_ENDPOINT") or "").strip().rstrip("/")
    out = [env] if env else []
    for base in ("https://hf-mirror.com", "https://huggingface.co"):
        if base not in out:
            out.append(base)
    return out


def model_dir(kind: str) -> Path:
    return Path(os.path.expanduser(STT.model_path if kind == "stt" else TTS.model_dir))


def model_ready(kind: str, path: Path) -> bool:
    if kind == "tts":
        return (path / "moss.pth").is_file() and (path / "config.json").is_file()
    return (path / "config.json").is_file() and any(path.glob("*.safetensors"))


def dir_size(path: Path) -> int:
    total = 0
    try:
        for item in path.rglob("*"):
            try:
                if item.is_file():
                    total += item.stat().st_size
            except OSError:
                pass
    except OSError:
        pass
    return total


def models_status() -> dict:
    rows = []
    for kind, spec in MODELS.items():
        path = model_dir(kind)
        rows.append({"id": kind, "name": spec["name"], "path": str(path),
                     "ready": model_ready(kind, path), "bytes": dir_size(path)})
    return {"models": rows, "download": dict(DL)}


def start_download(which: str = "all") -> dict:
    with DL_LOCK:
        if DL["running"]:
            return {"started": False, "reason": "already_running", "which": DL["which"]}
        targets = [k for k in ("tts", "stt")
                   if which in ("all", k) and not model_ready(k, model_dir(k))]
        if not targets:
            return {"started": False, "reason": "already_present"}
        DL.update({"running": True, "which": ",".join(targets), "error": None, "done": False,
                   "bytes": sum(dir_size(model_dir(k)) for k in targets)})
    threading.Thread(target=download_worker, args=(targets,), daemon=True).start()
    return {"started": True, "which": DL["which"]}


def http_json(url: str, timeout: float = 30) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", "replace"))


def file_list(repo: str) -> tuple[str, list[str]]:
    errors = []
    for base in base_urls():
        try:
            data = http_json(f"{base}/api/models/{repo}")
            names = [s["rfilename"] for s in (data.get("siblings") or []) if s.get("rfilename")]
            if names:
                log(f"listing {repo} from {base}: {len(names)} files")
                return base, names
            errors.append(f"{base}: empty listing")
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{base}: {type(exc).__name__}: {exc}")
    raise RuntimeError("no mirror answered; " + "; ".join(errors))


def fetch_file(base: str, repo: str, name: str, dest: Path) -> None:
    url = f"{base}/{repo}/resolve/main/{urllib.parse.quote(name)}"
    target = dest / name
    target.parent.mkdir(parents=True, exist_ok=True)
    want = 0
    try:
        head = urllib.request.Request(url, method="HEAD", headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(head, timeout=45) as resp:
            want = int(resp.headers.get("Content-Length") or 0)
    except Exception:  # noqa: BLE001 - 有的镜像不给 HEAD，照下
        pass
    if target.is_file() and want and target.stat().st_size == want:
        return
    part = target.with_name(target.name + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=120) as resp, open(part, "wb") as out:
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            out.write(chunk)
            DL["bytes"] += len(chunk)
    part.replace(target)
    log(f"got {name}")


def download_worker(targets: list[str]) -> None:
    try:
        for kind in targets:
            spec = MODELS[kind]
            dest = model_dir(kind)
            dest.mkdir(parents=True, exist_ok=True)
            base, names = file_list(spec["repo"])
            only = spec["files"]
            for name in names:
                if only and name not in only:
                    continue
                if name.endswith("/") or name.startswith("."):
                    continue
                fetch_file(base, spec["repo"], name, dest)
            DL["bytes"] = sum(dir_size(model_dir(k)) for k in targets)
        if all(model_ready(k, model_dir(k)) for k in targets):
            DL["done"] = True
            log("models ready")
        else:
            DL["error"] = "下载完成但文件不齐"
    except Exception as exc:  # noqa: BLE001
        log("download failed:", exc)
        log(traceback.format_exc())
        DL["error"] = f"{type(exc).__name__}: {exc}"
    finally:
        DL["running"] = False


def clean_text(text: str) -> str:
    import re
    text = re.sub(r"\[\d+(?:\.\d+)?\]", "", text)
    text = re.sub(r"\[S\d+\]", "", text)
    return re.sub(r"\s+", " ", text).strip()


def pronounce(text: str) -> str:
    """Say MOSS the way the station AI does: English "moss", not "em-oh-ess"."""
    import re
    return re.sub(r"moss", "mos", text, flags=re.I)


def handle(msg: dict):
    rid = msg.get("id")
    method = msg.get("method") or ""
    params = msg.get("params") or {}

    if method == "extension.config":
        cfg = params.get("config") or params
        if isinstance(cfg, dict):
            global DEVICE_PREF
            dv = cfg.get("device")
            if isinstance(dv, str) and dv in ("auto", "cuda", "cpu"):
                DEVICE_PREF = dv
            STT.reset(cfg)
            TTS.reset(cfg)
        reply(rid, {})
        return

    if method != "method.call":
        reply(rid, {})
        return

    name = params.get("method") or ""
    p = params.get("params") or {}

    if name == "stt.engine.transcribe":
        try:
            audio = p.get("audio")
            language = str(p.get("language") or "zh")
            if not isinstance(audio, str) or not audio:
                fail(rid, -32602, "bad_params", "audio is required")
                return
            wav = fetch_blob(audio)
            if not wav:
                fail(rid, -32010, "bad_audio", "empty audio")
                return
            reply(rid, {"text": STT.transcribe(wav, language), "language": language})
        except SystemExit:
            raise
        except Exception as exc:  # noqa: BLE001
            log("transcribe failed:", exc)
            log(traceback.format_exc())
            fail(rid, -32010, "engine_failed", f"{type(exc).__name__}: {exc}")
        return

    if name == "tts.engine.synthesize":
        try:
            text = str(p.get("text") or "").strip()
            if not text:
                fail(rid, -32010, "empty_text", "nothing to say")
                return
            speed = max(0.5, min(2.0, float(p.get("speed") or 1.0)))
            with TTS.lock:
                wav, ms = TTS.wav_bytes(text[:500], speed)
            blob = upload_blob(wav, "moss.wav", "audio/wav")
            reply(rid, {"audio": blob, "media_type": "audio/wav", "duration_ms": ms})
        except SystemExit:
            raise
        except Exception as exc:  # noqa: BLE001
            log("synthesize failed:", exc)
            log(traceback.format_exc())
            fail(rid, -32010, "engine_failed", f"{type(exc).__name__}: {exc}")
        return

    if name == "tts.engine.voices":
        reply(rid, {"voices": [{"id": "moss", "name": "MOSS", "language": "zh"}]})
        return

    if name == "models.status":
        reply(rid, models_status())
        return

    if name == "models.download":
        reply(rid, start_download(str(p.get("which") or "all")))
        return

    fail(rid, -32010, "not_exported", f"unknown method {name}")


def serve():
    send({"jsonrpc": "2.0", "id": "hello", "method": "hello",
          "params": {"protocol": PROTOCOL, "head": HEAD,
                     "locale": os.environ.get("LANG", "zh_CN.UTF-8")}})
    while True:
        line = sys.stdin.readline()
        if not line:
            return
        try:
            msg = json.loads(line.strip() or "{}")
        except json.JSONDecodeError:
            continue
        if str(msg.get("id")) == "hello":
            result = msg.get("result") or {}
            cfg = result.get("config") or {}
            global DEVICE_PREF
            if isinstance(cfg, dict):
                dv = cfg.get("device")
                if isinstance(dv, str) and dv in ("auto", "cuda", "cpu"):
                    DEVICE_PREF = dv
                STT.reset(cfg)
                TTS.reset(cfg)
            log("connected, core", (result.get("core") or {}).get("version"))
            break
        if msg.get("method"):
            _inbox.append(msg)

    send({"jsonrpc": "2.0", "id": "methods", "method": "package.methods",
          "params": {"methods": [
              {"name": "stt.engine.transcribe", "timeout_ms": 120000},
              {"name": "tts.engine.synthesize", "timeout_ms": 60000},
              {"name": "tts.engine.voices", "timeout_ms": 10000},
              {"name": "models.status", "timeout_ms": 20000},
              {"name": "models.download", "timeout_ms": 20000},
          ]}})

    while True:
        if _inbox:
            handle(_inbox.pop(0))
            continue
        line = sys.stdin.readline()
        if not line:
            return
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            continue
        if msg.get("method"):
            handle(msg)


def main():
    args = sys.argv[1:]
    if args and args[0] == "serve":
        try:
            serve()
        except (KeyboardInterrupt, BrokenPipeError):
            pass
        return
    print(f"STT model: {os.path.expanduser(STT.model_path)}")
    print(f"TTS voice: {os.path.expanduser(TTS.model_dir)}")
    print(f"vendor:    {VENDOR}")
    print(f"device:    {DEVICE_PREF}")
    try:
        import torch
        print(f"cuda available: {torch.cuda.is_available()}")
        if torch.cuda.is_available():
            print(f"gpu: {torch.cuda.get_device_name(0)}")
    except Exception as exc:  # noqa: BLE001
        print("torch missing:", exc)
    print("methods: stt.engine.transcribe, tts.engine.synthesize, tts.engine.voices")


if __name__ == "__main__":
    main()
