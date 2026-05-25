#!/usr/bin/env python3

import argparse
import json
import os
import subprocess
import sys
import tempfile


def parse_args():
    parser = argparse.ArgumentParser(description="Extract embedded subtitles from media files")
    parser.add_argument("--input", required=True, help="Input media file path")
    parser.add_argument("--output", required=True, help="Output text file path")
    return parser.parse_args()


def probe_subtitle_streams(input_path):
    cmd = [
        "ffprobe", "-v", "quiet", "-print_format", "json",
        "-show_streams", "-select_streams", "s", input_path
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode != 0:
            print(f"ffprobe 错误: {result.stderr}", file=sys.stderr)
            return []
        data = json.loads(result.stdout)
        streams = data.get("streams", [])
        return streams
    except FileNotFoundError:
        print("错误: 未找到 ffprobe，请确保已安装 ffmpeg", file=sys.stderr)
        sys.exit(1)
    except json.JSONDecodeError as e:
        print(f"ffprobe 输出解析失败: {e}", file=sys.stderr)
        return []


def extract_subtitle(input_path, stream_index, output_path):
    cmd = [
        "ffmpeg", "-y", "-v", "quiet",
        "-i", input_path,
        "-map", f"0:s:{stream_index}",
        output_path
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode != 0:
            print(f"ffmpeg 提取字幕失败: {result.stderr}", file=sys.stderr)
            return False
        return True
    except FileNotFoundError:
        print("错误: 未找到 ffmpeg，请确保已安装 ffmpeg", file=sys.stderr)
        sys.exit(1)


def main():
    args = parse_args()

    if not os.path.exists(args.input):
        print(f"错误: 输入文件不存在: {args.input}", file=sys.stderr)
        sys.exit(1)

    streams = probe_subtitle_streams(args.input)

    if not streams:
        output = {
            "status": "no_subtitle",
            "text": "",
            "message": "媒体文件中未找到内嵌字幕流",
        }
    else:
        first_stream = streams[0]
        codec = first_stream.get("codec_name", "unknown")
        print(f"找到字幕流: codec={codec}, index=0", file=sys.stderr)

        output_dir = os.path.dirname(args.output)
        if output_dir:
            os.makedirs(output_dir, exist_ok=True)

        success = extract_subtitle(args.input, 0, args.output)

        if success:
            try:
                with open(args.output, "r", encoding="utf-8") as f:
                    text = f.read()
            except UnicodeDecodeError:
                with open(args.output, "r", encoding="latin-1") as f:
                    text = f.read()

            output = {
                "status": "success",
                "text": text,
                "codec": codec,
            }
        else:
            output = {
                "status": "error",
                "text": "",
                "message": "字幕提取失败",
            }

    print(json.dumps(output, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()