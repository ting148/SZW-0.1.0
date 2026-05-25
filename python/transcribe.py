#!/usr/bin/env python3

import argparse
import json
import os
import sys
import time
import numpy as np

from faster_whisper import WhisperModel


def print_progress(percentage):
    sys.stdout.write(f"PROGRESS:{int(percentage)}\n")
    sys.stdout.flush()


def get_audio_duration(audio_path):
    try:
        import subprocess
        result = subprocess.run(
            [
                "ffprobe", "-v", "quiet", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", audio_path
            ],
            capture_output=True, text=True
        )
        if result.returncode == 0 and result.stdout.strip():
            return float(result.stdout.strip())
    except Exception:
        pass
    return None


def parse_args():
    parser = argparse.ArgumentParser(description="TransWizard audio transcription")
    parser.add_argument("--audio", required=True, help="Input audio file path")
    parser.add_argument("--model-dir", required=True, help="Directory to store/load the model")
    parser.add_argument("--output", required=True, help="Output JSON file path")
    parser.add_argument("--language", default=None, help="Language code (e.g. zh, en), default auto-detect")
    return parser.parse_args()


def load_model(model_dir):
    print("正在加载转录模型...", file=sys.stderr)
    print_progress(5)

    device = "cuda" if os.environ.get("CUDA_VISIBLE_DEVICES") else "cpu"
    compute_type = "float16" if device == "cuda" else "int8"

    print_progress(15)
    model = WhisperModel("medium", device=device, compute_type=compute_type, download_root=model_dir)
    print_progress(45)
    print("模型加载完成", file=sys.stderr)
    return model


def run_transcription(model, audio_path, language):
    print("正在转录音频...", file=sys.stderr)
    print_progress(50)

    audio_duration = get_audio_duration(audio_path)

    segments_raw, info = model.transcribe(
        audio_path,
        language=language,
        word_timestamps=True,
        vad_filter=True,
        beam_size=5,
    )

    detected_language = info.language
    print(f"检测到语言: {detected_language}", file=sys.stderr)

    segments = list(segments_raw)
    total_segments = len(segments)

    return segments, detected_language, audio_duration, total_segments


def estimate_progress_during_transcription(current_idx, total_segments, audio_duration):
    if total_segments == 0:
        return
    fraction = current_idx / total_segments
    progress = 50 + int(fraction * 45)
    print_progress(min(progress, 95))


def assign_speakers(segments):
    if len(segments) <= 1:
        for seg in segments:
            seg["speaker"] = "说话人1"
        return

    gaps = []
    for i in range(1, len(segments)):
        gap = segments[i]["start"] - segments[i - 1]["end"]
        gaps.append(gap)

    if not gaps:
        for seg in segments:
            seg["speaker"] = "说话人1"
        return

    median_gap = float(np.median(gaps))

    # A gap is "significant" if it's > 1.0s AND > 2x the median gap
    speaker_boundaries = []
    for i, gap in enumerate(gaps):
        if gap > 1.0 and gap > median_gap * 2.0:
            speaker_boundaries.append(i + 1)

    if not speaker_boundaries:
        for seg in segments:
            seg["speaker"] = "说话人1"
        return

    speaker_idx = 0
    speaker_names = []
    boundary_set = set(speaker_boundaries)

    for seg_idx, seg in enumerate(segments):
        if seg_idx in boundary_set and seg_idx > 0:
            speaker_idx = (speaker_idx + 1) % 2
        if speaker_idx == 0:
            seg["speaker"] = "说话人1"
        else:
            seg["speaker"] = "说话人2"

    unique_speakers = set(s["speaker"] for s in segments)
    if len(unique_speakers) < 2:
        for seg in segments:
            seg["speaker"] = "说话人1"


def merge_segments_to_paragraphs(segments):
    if not segments:
        return []

    paragraphs = []
    current_speaker = segments[0]["speaker"]
    current_texts = [segments[0]["text"].strip()]
    current_start = segments[0]["start"]
    current_end = segments[0]["end"]
    sentence_count = count_sentences(segments[0]["text"])

    for i in range(1, len(segments)):
        seg = segments[i]
        gap = seg["start"] - segments[i - 1]["end"]
        speaker_changed = seg["speaker"] != current_speaker
        new_sentence_count = sentence_count + count_sentences(seg["text"])

        if gap > 2.0 or speaker_changed or new_sentence_count > 5:
            paragraphs.append({
                "speaker": current_speaker,
                "text": "".join(current_texts),
                "start_time": current_start,
                "end_time": current_end,
            })
            current_speaker = seg["speaker"]
            current_texts = [seg["text"].strip()]
            current_start = seg["start"]
            current_end = seg["end"]
            sentence_count = count_sentences(seg["text"])
        else:
            current_texts.append(seg["text"].strip())
            current_end = seg["end"]
            sentence_count = new_sentence_count

    paragraphs.append({
        "speaker": current_speaker,
        "text": "".join(current_texts),
        "start_time": current_start,
        "end_time": current_end,
    })

    return paragraphs


def count_sentences(text):
    count = 0
    for ch in text:
        if ch in "。！？.!?":
            count += 1
    return max(count, 1)


def main():
    args = parse_args()

    if not os.path.exists(args.audio):
        print(f"错误: 音频文件不存在: {args.audio}", file=sys.stderr)
        sys.exit(1)

    os.makedirs(args.model_dir, exist_ok=True)

    model = load_model(args.model_dir)

    raw_segments, detected_language, audio_duration, total_segments = run_transcription(
        model, args.audio, args.language
    )

    enriched_segments = []
    for idx, seg in enumerate(raw_segments):
        enriched_segments.append({
            "text": seg.text,
            "start": seg.start,
            "end": seg.end,
        })
        estimate_progress_during_transcription(idx + 1, total_segments, audio_duration)

    assign_speakers(enriched_segments)

    paragraphs = merge_segments_to_paragraphs(enriched_segments)

    duration = audio_duration
    if duration is None and paragraphs:
        duration = paragraphs[-1]["end_time"]

    output = {
        "segments": paragraphs,
        "language": detected_language,
        "duration": round(duration, 2) if duration else 0.0,
    }

    os.makedirs(os.path.dirname(args.output) or ".", exist_ok=True)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print_progress(100)
    print(f"转录完成，输出已保存到: {args.output}", file=sys.stderr)


if __name__ == "__main__":
    main()