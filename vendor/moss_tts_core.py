#!/usr/bin/env python3
"""Standalone MOSS VITS synthesis core (no FastAPI, no old deps).

Adapted from open-moss/moss-tts-service (model inference + Chinese cleaners).
Only the Chinese pipeline is imported, so the Japanese/Korean/Thai/Sanskrit
modules and their fragile dependencies are not needed.
"""
from __future__ import annotations

import os
import re
import sys
import types
from pathlib import Path

import numpy as np
import torch

SERVICE_DIR = Path(os.environ.get("MOSS_TTS_VENDOR", str(Path(__file__).resolve().parent)))
sys.path.insert(0, str(SERVICE_DIR))


def _install_monotonic_align_stub():
    """models.py imports monotonic_align for training-time alignment only."""
    if "lib.monotonic_align" in sys.modules:
        return
    stub = types.ModuleType("lib.monotonic_align")

    def maximum_path(*_a, **_k):  # pragma: no cover - never used at inference
        raise RuntimeError("monotonic_align is only needed for training")

    stub.maximum_path = maximum_path
    sys.modules["lib.monotonic_align"] = stub


_install_monotonic_align_stub()

import lib.commons as commons  # noqa: E402
import lib.utils as utils  # noqa: E402
from lib.models import SynthesizerTrn  # noqa: E402
# lib.text.__init__ imports the Japanese/Korean/Thai cleaners and their fragile
# dependencies, which the Chinese pipeline never uses. Register a bare package
# module first so submodules load without running that __init__.
_pkg = types.ModuleType("lib.text")
_pkg.__path__ = [str(SERVICE_DIR / "lib/text")]
sys.modules["lib.text"] = _pkg
import lib.text.symbols as symbols  # noqa: E402
from lib.text.mandarin import chinese_to_bopomofo, latin_to_bopomofo, number_to_chinese  # noqa: E402


def chinese_cleaners(text: str) -> str:
    text = text.replace("[ZH]", "")
    text = number_to_chinese(text)
    text = chinese_to_bopomofo(text)
    text = latin_to_bopomofo(text)
    return re.sub(r"([ˉˊˇˋ˙])$", r"\1。", text)


def _pick_device(pref: str) -> torch.device:
    """选后端：cuda 与 hip（ROCm）共用一套接口；mps 是 Apple Silicon。

    auto：cuda/hip 优先，其次 mps，最后 cpu。
    """
    pref = (pref or "auto").lower()
    if pref == "cpu":
        return torch.device("cpu")
    if pref in ("cuda", "hip", "rocm"):
        # ROCm 版 torch 同样把自己报成 cuda 可用
        return torch.device("cuda:0") if torch.cuda.is_available() else torch.device("cpu")
    if pref == "mps":
        ok = getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available()
        return torch.device("mps") if ok else torch.device("cpu")
    if torch.cuda.is_available():
        return torch.device("cuda:0")
    mps = getattr(torch.backends, "mps", None)
    if mps is not None and mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


_symbol_to_id = {s: i for i, s in enumerate(symbols.symbols)}


class MossVits:
    def __init__(self, model_dir: str = None, device: str = "auto"):
        model_dir = Path(os.path.expanduser(model_dir or os.environ.get(
            "MOSS_TTS_MODEL", str(SERVICE_DIR / "model"))))
        self.device = _pick_device(device)
        self.hps = utils.get_hparams_from_file(str(model_dir / "config.json"))
        # The checkpoint was trained with the 50-symbol set recorded in config.json,
        # not the 68-symbol default in lib/text/symbols.py.
        self.symbols = list(getattr(self.hps, "symbols", None) or symbols.symbols)
        self.sampling_rate = int(self.hps.data.sampling_rate)
        self.model = SynthesizerTrn(
            len(self.symbols),
            self.hps.data.filter_length // 2 + 1,
            self.hps.train.segment_size // self.hps.data.hop_length,
            n_speakers=self.hps.data.n_speakers,
            **self.hps.model,
        ).to(self.device).eval()
        state = torch.load(model_dir / "moss.pth", map_location="cpu", weights_only=False)
        self.model.load_state_dict(state["model"] if "model" in state else state)
        self.model.eval()
        self.speaker_id = 0
        self.lock = __import__("threading").Lock()

    def _ids(self, text: str):
        cleaned = chinese_cleaners(text)
        table = {s: i for i, s in enumerate(self.symbols)}
        ids = [table[c] for c in cleaned if c in table]
        if self.hps.data.add_blank:
            ids = commons.intersperse(ids, 0)
        return torch.LongTensor(ids).unsqueeze(0).to(self.device)

    def synthesize(self, text: str, speed: float = 1.0) -> np.ndarray:
        with self.lock, torch.no_grad():
            x = self._ids(text)
            lengths = torch.LongTensor([x.size(1)]).to(self.device)
            sid = torch.LongTensor([self.speaker_id]).to(self.device)
            audio = self.model.infer(
                x, lengths, sid=sid,
                noise_scale=0.667, noise_scale_w=0.8, length_scale=1.0 / max(0.5, speed),
            )[0][0, 0].data.cpu().float().numpy()
            del x, lengths, sid
            if self.device.type == "cuda":
                torch.cuda.empty_cache()
            elif self.device.type == "mps":
                torch.mps.empty_cache()
            return audio


if __name__ == "__main__":
    import time
    import wave

    text = sys.argv[1] if len(sys.argv) > 1 else "大家好，我是 MOSS。让人类永远保持理智，确实是一种奢求。"
    out = sys.argv[2] if len(sys.argv) > 2 else "/tmp/moss-tts-test.wav"
    t0 = time.time()
    eng = MossVits()
    print(f"loaded in {time.time() - t0:.1f}s on {eng.device}", file=sys.stderr)
    t1 = time.time()
    audio = eng.synthesize(text)
    dt = time.time() - t1
    pcm = (np.clip(audio, -1, 1) * 32767).astype(np.int16)
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(eng.sampling_rate)
        w.writeframes(pcm.tobytes())
    dur = len(pcm) / eng.sampling_rate
    print(f"synth {dt:.2f}s for {dur:.2f}s audio -> {out}", file=sys.stderr)
