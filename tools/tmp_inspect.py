#!/usr/bin/env python3
from __future__ import annotations

import argparse
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("file")
    parser.add_argument("--find", action="append", default=[])
    parser.add_argument("--start", type=int)
    parser.add_argument("--end", type=int)
    args = parser.parse_args()
    lines = Path(args.file).read_text(encoding="utf-8").splitlines()
    if args.find:
        for pat in args.find:
            sys.stdout.buffer.write((f"\n### {pat}\n").encode("utf-8"))
            for i, line in enumerate(lines, 1):
                if pat in line:
                    sys.stdout.buffer.write((f"{i}: {line[:260]}\n").encode("utf-8", "replace"))
    if args.start and args.end:
        sys.stdout.buffer.write((f"\n### RANGE {args.start}-{args.end}\n").encode("utf-8"))
        for i in range(args.start, min(args.end, len(lines)) + 1):
            sys.stdout.buffer.write((f"{i}: {lines[i-1]}\n").encode("utf-8", "replace"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
