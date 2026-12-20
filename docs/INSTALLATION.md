# Install Orbit

Orbit runs on 64-bit Windows 10 and Windows 11. Microsoft WebView2 is also required; most Windows systems already have it.

## Install a packaged release

When a release installer is provided, download it from the project's GitHub Releases page and follow the setup prompts. Open Orbit from the Start menu after installation. Press **Alt+Space** to show or hide the island.

If you are building Orbit from source, follow [BUILD.md](BUILD.md) instead.

## First launch

Orbit creates its local database automatically. No database setup is needed. If you want AI summaries, chat, or voice transcription, add a provider and API key in Settings. See [CONFIGURATION.md](CONFIGURATION.md).

## Troubleshooting

- **The window is blank or does not open:** install or repair the Microsoft WebView2 Runtime, then restart Orbit.
- **Alt+Space does not work:** another app may already use that shortcut. Change it in Orbit's Shortcut settings.
- **The app cannot open its database:** make sure the database folder is writable. Orbit falls back to its app data folder if its preferred location is unavailable.

Uninstall Orbit from **Windows Settings → Apps → Installed apps**. Uninstalling does not remove the database; delete it separately only if you no longer need its contents.
