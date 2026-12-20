# Configure Orbit

Open the expanded island and choose **Settings**. Most features work without setup. AI, voice transcription, and live finance data need a provider account and API key.

## AI and voice

1. Open **Multi-Provider AI** in Settings.
2. Choose Groq, OpenAI, or Google Gemini, enter your API key, and save it.
3. Use **Test Connection** to check the key.

Orbit uses the selected provider for AI questions, story summaries, briefings, and voice transcription. Provider credentials are saved in Orbit's local SQLite database. Your provider may charge for requests and applies its own privacy terms.

Text-to-speech uses voices available on your computer. Additional voice options can be installed from **Voice & Speech** settings.

## News feeds

Orbit starts with a set of RSS feeds. To add another, open **News Feeds**, enter its name and feed URL, choose a category, and save it. Use **Sync All Feeds** to fetch updates.

## Finance

To load live quotes, add a Finnhub API key in **Finance & Stocks**. Without a key, the finance view may show sample data. Add symbols to the watchlist from Settings or the Markets view.

## Other settings

- **Shortcuts:** change the default **Alt+Space** shortcut.
- **Notifications:** choose which alerts Orbit may show and set quiet hours.
- **Appearance:** adjust the theme, accent color, island size, and animation settings.

For details about stored data and provider requests, see [SECURITY.md](SECURITY.md).
