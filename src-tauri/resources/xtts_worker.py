import contextlib
import json
import sys
import traceback


protocol = sys.stdout

try:
    with contextlib.redirect_stdout(sys.stderr):
        from TTS.api import TTS

        model = TTS("tts_models/multilingual/multi-dataset/xtts_v2", gpu=False)
    protocol.write(json.dumps({"ok": True, "ready": True}) + "\n")
    protocol.flush()
except Exception:
    protocol.write(json.dumps({"ok": False, "error": traceback.format_exc()}) + "\n")
    protocol.flush()
    raise SystemExit(1)

for line in sys.stdin:
    try:
        request = json.loads(line)
        with contextlib.redirect_stdout(sys.stderr):
            model.tts_to_file(
                text=request["text"],
                speaker_wav=request["speaker_wav"],
                language=request.get("language", "en"),
                file_path=request["output_path"],
                speed=request.get("speed", 1.0),
            )
        response = {"ok": True, "output_path": request["output_path"]}
    except Exception:
        response = {"ok": False, "error": traceback.format_exc()}

    protocol.write(json.dumps(response) + "\n")
    protocol.flush()
