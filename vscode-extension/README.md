# Orbit VS Code Companion

The extension sends errors and warnings from the active VS Code file to Orbit. Orbit asks the configured AI provider for feedback, saves the review in an Orbit conversation, and sends a desktop notification. It never edits files.

## Install

1. Make sure Orbit is installed and running.
2. In PowerShell, from the repository root, run:

   ```powershell
   cd vscode-extension
   npm run package
   ```

3. Install the generated `.vsix` file:

   ```powershell
   code --install-extension .\orbit-vscode-companion-0.1.0.vsix
   ```

4. In VS Code Settings, enable **Orbit: Proactive Diagnostics Enabled** to opt into automatic reviews.

The extension sends only the active file name, up to 8 error/warning messages, and short code excerpts around those diagnostics. Orbit forwards that content to the AI provider configured in Orbit and saves the result in its conversation history. Turn the setting off to stop automatic sharing. You can also run **Orbit: Review Current Diagnostics** from the Command Palette for a one-time review.

Orbit checks the local inbox while running. Diagnostic reports expire after five minutes. The extension requires Windows and writes only to Orbit's per-user configuration folder.
