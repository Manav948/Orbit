import contextlib
import json
import sys
import traceback


protocol = sys.stdout
model_path, voices_path = sys.argv[1:3]

try:
    with contextlib.redirect_stdout(sys.stderr):
        import soundfile as sf
        from kokoro_onnx import Kokoro

        model = Kokoro(model_path, voices_path)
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
            samples, sample_rate = model.create(
                request["text"],
                voice="af_heart",
                speed=request.get("speed", 1.0),
                lang="en-us",
            )
            sf.write(request["output_path"], samples, sample_rate)
        response = {"ok": True}
    except Exception:
        response = {"ok": False, "error": traceback.format_exc()}

    protocol.write(json.dumps(response) + "\n")
    protocol.flush()
