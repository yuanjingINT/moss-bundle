#!/usr/bin/env python3
"""MOSS-Transcribe-Diarize 的最小推理代码（只走文字转写，不管视频、字幕、分轨）。

改自 OpenMOSS/MOSS-Transcribe-Diarize 的 ``moss_transcribe_diarize/inference_utils.py``
（Apache-2.0）。上游那份要 PyAV 才能解视频容器，这里只留 audio 这一条路，免掉一个重依赖。

装好权重就能用：模型与 processor 由 transformers 自带的
``moss_transcribe_diarize`` 支持读取，不需要 trust_remote_code。
"""
from __future__ import annotations

import copy
from pathlib import Path
from typing import Any

import numpy as np
import torch
from transformers.audio_utils import load_audio

DEFAULT_PROMPT = (
    "请将音频转写为文本，每一段需以起始时间戳和说话人编号"
    "（[S01]、[S02]、[S03]…）开头，正文为对应的语音内容，"
    "并在段末标注结束时间戳，以清晰标明该段语音范围。"
)


def build_transcription_messages(audio_path: str | Path, prompt: str = DEFAULT_PROMPT) -> list[dict[str, Any]]:
    return [{
        "role": "user",
        "content": [
            {"type": "audio", "audio": str(audio_path)},
            {"type": "text", "text": prompt.strip() or DEFAULT_PROMPT},
        ],
    }]


def _audios(messages: list[dict[str, Any]], sampling_rate: int) -> list[np.ndarray]:
    out = []
    for message in messages:
        content = message["content"]
        if isinstance(content, str):
            continue
        for item in content:
            if item.get("type") != "audio":
                continue
            audio = item.get("audio") or item.get("audio_url") or item.get("url") or item.get("path")
            if audio is None:
                raise ValueError("audio content needs audio, audio_url, url or path")
            out.append(load_audio(audio, sampling_rate=sampling_rate))
    return out


def prepare_inputs(processor, messages, *, max_length: int = 131072, device: torch.device | None = None):
    text = processor.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    audios = _audios(messages, sampling_rate=processor.feature_extractor.sampling_rate)
    audio_kwargs = {"device": str(device)} if device is not None and device.type == "cuda" else {}
    return processor(text=text, audio=audios, max_length=max_length, audio_kwargs=audio_kwargs, return_tensors="pt")


def generate_transcription(
    model,
    processor,
    messages,
    *,
    max_length: int = 131072,
    max_new_tokens: int | None = None,
    do_sample: bool = False,
    device: torch.device | None = None,
    dtype: torch.dtype | None = None,
) -> dict[str, Any]:
    device = device or next(model.parameters()).device
    dtype = dtype or next(model.parameters()).dtype
    autocast = device.type == "cuda" and dtype in (torch.float16, torch.bfloat16)

    def ctx():
        return torch.amp.autocast("cuda", dtype=dtype) if autocast else torch.no_grad()

    with ctx():
        inputs = prepare_inputs(processor, messages, max_length=max_length, device=device).to(device)

    prompt_len = int(inputs["attention_mask"][0].sum().item())
    generation_config = copy.deepcopy(model.generation_config)
    if max_new_tokens is not None:
        generation_config.max_new_tokens = max_new_tokens
    generation_config.do_sample = do_sample

    with torch.inference_mode(), ctx():
        outputs = model.generate(
            input_ids=inputs["input_ids"],
            attention_mask=inputs["attention_mask"],
            input_features=inputs["input_features"],
            audio_feature_lengths=inputs["audio_feature_lengths"],
            audio_chunk_mapping=inputs["audio_chunk_mapping"],
            generation_config=generation_config,
        )

    generated = outputs[0][prompt_len:]
    return {
        "text": processor.tokenizer.decode(generated, skip_special_tokens=True).strip(),
        "prompt_len": prompt_len,
        "generated_tokens": int(generated.numel()),
    }
