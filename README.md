# Orbit

Orbit is a Windows desktop app for keeping news, AI summaries, voice tools, and market information close at hand. It runs as a small panel at the top of the screen and expands into views for news, briefings, an assistant, and finance.

The app is built with **Tauri 2, Rust, React, TypeScript, and SQLite**. This repository contains the application source and an optional VS Code extension.

## What you can do

- Collect articles from RSS and Atom feeds, then browse and search them in Orbit.
- Group related stories and ask an AI provider to summarize them or prepare briefings.
- Chat with an assistant that can use saved conversations and local news context.
- Use voice input and text-to-speech features.
- Configure a finance watchlist and view quotes when a provider is available.
- Keep app settings, articles, briefings, and conversations in a local SQLite database.
- Optionally send VS Code diagnostics to Orbit for an AI review.

AI features and speech transcription require a configured provider and an internet connection. Requests sent to an AI provider leave the device and are handled under that provider's terms. The VS Code extension is optional and requires the user to enable it.

## Run Orbit from source

### Requirements

- Windows 10 or 11
- Node.js and npm
- Rust stable with the MSVC toolchain
- Microsoft C++ Build Tools and WebView2 Runtime (required by Tauri)

Install dependencies and start the desktop app:

```powershell
npm install
npm run tauri dev
```

Create a production build with:

```powershell
npm run tauri build
```

For more detail, see [the build guide](docs/BUILD.md). If you are installing a packaged release, see [the installation guide](docs/INSTALLATION.md).

## Using the app

Orbit opens as a compact panel near the top of the screen. Use **Alt+Space** to toggle the island; you can change the shortcut in Settings. Expand the panel to switch between its news, story, assistant, briefing, finance, and storage views.

Set up AI providers, RSS sources, voice, notifications, and finance from Settings. The [configuration guide](docs/CONFIGURATION.md) walks through those options. Voice transcription uses the configured backend provider; text-to-speech uses the available system or installed voices.

The optional VS Code extension can review selected diagnostics when enabled. Its setup and data-sharing behavior are described in [vscode-extension/README.md](vscode-extension/README.md).

## Data and privacy

Orbit stores application data in SQLite. The current database location is `D:\extra file\database\nexora.db`, with the app data directory used if that location cannot be created. The database contains settings and user data such as articles, briefings, and conversations. Back it up before removing or reinstalling the app if you want to preserve that data.

Provider credentials are currently stored in the app's SQLite settings. Voice recordings are sent to the configured transcription provider when transcription runs. AI questions and related context are sent to the configured AI provider. Review the [security notes](docs/SECURITY.md) before using the app with sensitive data.

## Project layout

```text
src/                 React and TypeScript frontend
  components/        Dynamic Island, settings, and reusable UI
  hooks/             React hooks
  services/          Frontend service and Tauri bridge code
  types/             Shared TypeScript types
src-tauri/           Rust and Tauri backend
  src/ai/            AI provider clients and application logic
  src/commands/      Tauri IPC commands
  src/db/            SQLite connection, migrations, and repository
  src/news/          Feed fetching, normalization, and synchronization
  src/finance/       Market data integration
vscode-extension/    Optional VS Code companion extension
```

## Documentation

- [Build from source](docs/BUILD.md)
- [Install and troubleshoot Orbit](docs/INSTALLATION.md)
- [Configure providers and app features](docs/CONFIGURATION.md)
- [Security notes](docs/SECURITY.md)
- [VS Code companion](vscode-extension/README.md)

## License

No project-level license is currently provided. Check the repository owner’s terms before redistributing Orbit. Third-party dependency licenses are listed by the respective packages.
