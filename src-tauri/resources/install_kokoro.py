import os
import sys
import urllib.request
from pathlib import Path


FILES = {
    "kokoro-v1.0.fp16.onnx": (
        "https://github.com/thewh1teagle/kokoro-onnx/releases/download/"
        "model-files-v1.1/kokoro-v1.0.fp16.onnx"
    ),
    "voices-v1.0.bin": (
        "https://github.com/thewh1teagle/kokoro-onnx/releases/download/"
        "model-files-v1.1/voices-v1.0.bin"
    ),
}


def download(url: str, destination: Path) -> None:
    temporary = destination.with_suffix(destination.suffix + ".download")
    request = urllib.request.Request(url, headers={"User-Agent": "Orbit-Voice-Setup"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            with temporary.open("wb") as output:
                while chunk := response.read(1024 * 1024):
                    output.write(chunk)
        os.replace(temporary, destination)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def main() -> None:
    model_dir = Path(sys.argv[1])
    model_dir.mkdir(parents=True, exist_ok=True)
    for filename, url in FILES.items():
        destination = model_dir / filename
        if not destination.is_file() or destination.stat().st_size < 1024 * 1024:
            print(f"Downloading {filename}...")
            download(url, destination)


if __name__ == "__main__":
    main()
