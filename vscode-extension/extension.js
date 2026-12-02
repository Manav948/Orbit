const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vscode = require("vscode");

const MAX_DIAGNOSTICS = 8;
const MAX_CONTEXT_BYTES = 4_800;
const DEBOUNCE_MS = 1_800;
const PROACTIVE_COOLDOWN_MS = 45_000;

function getInboxPath() {
  const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
  return path.join(appData, "com.nexora.app", "vscode-diagnostic.json");
}

function getActiveDiagnostics(editor) {
  const diagnostics = vscode.languages.getDiagnostics(editor.document.uri)
    .filter((diagnostic) =>
      diagnostic.severity === vscode.DiagnosticSeverity.Error ||
      diagnostic.severity === vscode.DiagnosticSeverity.Warning,
    )
    .sort((a, b) => a.range.start.line - b.range.start.line)
    .slice(0, MAX_DIAGNOSTICS);

  return diagnostics.map((diagnostic) => {
    const rawCode = diagnostic.code;
    const code = typeof rawCode === "string" || typeof rawCode === "number"
      ? String(rawCode)
      : rawCode && "value" in rawCode
        ? String(rawCode.value)
        : null;
    return {
      line: diagnostic.range.start.line + 1,
      severity: diagnostic.severity === vscode.DiagnosticSeverity.Error ? "error" : "warning",
      message: diagnostic.message.replace(/\s+/g, " ").trim().slice(0, 200),
      code,
      startLine: Math.max(0, diagnostic.range.start.line - 4),
      endLine: Math.min(editor.document.lineCount - 1, diagnostic.range.end.line + 4),
    };
  });
}

function createCodeContext(document, diagnostics) {
  const lines = document.getText().split(/\r?\n/);
  const ranges = diagnostics
    .map(({ startLine, endLine }) => ({ startLine, endLine }))
    .sort((a, b) => a.startLine - b.startLine);
  const mergedRanges = [];
  for (const range of ranges) {
    const previous = mergedRanges[mergedRanges.length - 1];
    if (previous && range.startLine <= previous.endLine + 1) {
      previous.endLine = Math.max(previous.endLine, range.endLine);
    } else {
      mergedRanges.push({ ...range });
    }
  }

  const excerptLines = [];
  let bytes = 0;
  for (const range of mergedRanges) {
    for (let line = range.startLine; line <= range.endLine; line += 1) {
      const entry = `${String(line + 1).padStart(4, " ")} | ${lines[line]}\n`;
      const entryBytes = Buffer.byteLength(entry, "utf8");
      if (bytes + entryBytes > MAX_CONTEXT_BYTES) {
        excerptLines.push("[Code excerpt truncated]");
        return excerptLines.join("");
      }
      excerptLines.push(entry);
      bytes += entryBytes;
    }
  }
  return excerptLines.join("");
}

function createPayload(editor) {
  if (!editor || editor.document.uri.scheme !== "file") return null;

  const diagnostics = getActiveDiagnostics(editor);
  if (diagnostics.length === 0) return null;

  return {
    fileName: path.basename(editor.document.uri.fsPath),
    codeContext: createCodeContext(editor.document, diagnostics),
    diagnostics: diagnostics.map(({ line, severity, message, code }) => ({
      line,
      severity,
      message,
      code,
    })),
    capturedAtMs: Date.now(),
  };
}

function writePayload(payload) {
  const inboxPath = getInboxPath();
  fs.mkdirSync(path.dirname(inboxPath), { recursive: true });

  const temporaryPath = `${inboxPath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(payload), { encoding: "utf8", mode: 0o600 });
  try {
    fs.rmSync(inboxPath, { force: true });
    fs.renameSync(temporaryPath, inboxPath);
  } catch (error) {
    fs.rmSync(temporaryPath, { force: true });
    throw error;
  }
}

function activate(context) {
  let debounceTimer;
  const lastFingerprintsByDocument = new Map();
  const lastSentAtByDocument = new Map();

  const sendCurrentDiagnostics = (manual) => {
    const payload = createPayload(vscode.window.activeTextEditor);
    if (!payload) {
      if (manual) void vscode.window.showInformationMessage("No errors or warnings found in the active file.");
      return;
    }

    try {
      writePayload(payload);
      if (manual) {
        void vscode.window.showInformationMessage("Sent the active-file diagnostics to Orbit for review.");
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      void vscode.window.showErrorMessage(`Could not send diagnostics to Orbit: ${detail}`);
    }
  };

  const queueProactiveReview = () => {
    if (!vscode.workspace.getConfiguration("orbit").get("proactiveDiagnosticsEnabled", false)) return;
    if (debounceTimer) clearTimeout(debounceTimer);

    debounceTimer = setTimeout(() => {
      const editor = vscode.window.activeTextEditor;
      const payload = createPayload(editor);
      if (!payload) return;

      const documentKey = editor.document.uri.toString();
      const fingerprint = crypto.createHash("sha256")
        .update(JSON.stringify({
          fileName: payload.fileName,
          codeContext: payload.codeContext,
          diagnostics: payload.diagnostics,
        }))
        .digest("hex");
      const now = Date.now();
      if (
        fingerprint === lastFingerprintsByDocument.get(documentKey) ||
        now - (lastSentAtByDocument.get(documentKey) ?? 0) < PROACTIVE_COOLDOWN_MS
      ) return;

      try {
        writePayload(payload);
        lastFingerprintsByDocument.set(documentKey, fingerprint);
        lastSentAtByDocument.set(documentKey, now);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        void vscode.window.showErrorMessage(`Could not send diagnostics to Orbit: ${detail}`);
      }
    }, DEBOUNCE_MS);
  };

  context.subscriptions.push(
    vscode.commands.registerCommand("orbit.reviewCurrentDiagnostics", () => sendCurrentDiagnostics(true)),
    vscode.languages.onDidChangeDiagnostics((event) => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || !event.uris.some((uri) => uri.toString() === editor.document.uri.toString())) return;
      queueProactiveReview();
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("orbit.proactiveDiagnosticsEnabled")) queueProactiveReview();
    }),
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
