//! Finance intelligence: Market data, Watchlist management, and Quote fetching.
//!
//! Integrates with Finnhub API for real-time/delayed quotes while keeping credentials
//! secure on the Rust backend. Includes fallback sample data and sparkline generation
//! so the user can explore finance features without requiring an instant API key.

use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Candle {
    pub timestamp: i64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
}

fn currency_for_symbol(symbol: &str) -> &'static str {
    let symbol = symbol.to_uppercase();
    if symbol == "USDINR=X"
        || symbol == "^BSESN"
        || symbol == "^NSEI"
        || symbol.ends_with(".NS")
        || symbol.ends_with(".BO")
    {
        "INR"
    } else {
        "USD"
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StockQuote {
    pub symbol: String,
    pub name: String,
    pub currency: String,
    pub price: f64,
    pub change: f64,
    pub change_percent: f64,
    pub high: f64,
    pub low: f64,
    pub open: f64,
    pub previous_close: f64,
    pub timestamp: String,
    pub source_timestamp: Option<i64>,
    pub is_delayed: bool,
    pub provider: String,
    pub sparkline: Vec<f64>,
    pub candles: Vec<Candle>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FinanceConfig {
    pub has_key: bool,
    pub masked_key: String,
    pub provider: String,
    pub watchlist: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct FinnhubQuoteResponse {
    c: Option<f64>,  // Current price
    d: Option<f64>,  // Change
    dp: Option<f64>, // Percent change
    h: Option<f64>,  // High
    l: Option<f64>,  // Low
    o: Option<f64>,  // Open
    pc: Option<f64>, // Previous close
    t: Option<i64>,  // Timestamp
}

#[derive(Debug, Deserialize)]
struct BseSensexResponse {
    #[serde(rename = "PrevClose")]
    previous_close: Option<String>,
    #[serde(rename = "LatestVal")]
    latest_value: Option<String>,
    #[serde(rename = "Data")]
    data: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BseSensexPoint {
    date: Option<String>,
    value1: Option<String>,
    value: Option<String>,
}

#[derive(Debug, Deserialize)]
struct MoneycontrolSensexResponse {
    data: Option<MoneycontrolSensexData>,
}

#[derive(Debug, Deserialize)]
struct MoneycontrolSensexData {
    pricecurrent: Option<serde_json::Value>,
    priceprevclose: Option<serde_json::Value>,
    #[serde(rename = "OPEN")]
    open: Option<serde_json::Value>,
    #[serde(rename = "HIGH")]
    high: Option<serde_json::Value>,
    #[serde(rename = "LOW")]
    low: Option<serde_json::Value>,
    lastupd_epoch: Option<serde_json::Value>,
}

pub fn get_finnhub_key(conn: &Connection) -> Option<String> {
    if let Ok(Some(k)) = crate::db::repository::get_setting(conn, "finnhub_api_key") {
        let trimmed = k.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }
    if let Ok(k) = std::env::var("FINNHUB_API_KEY") {
        let trimmed = k.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }
    None
}

pub fn get_finance_config(conn: &Connection) -> FinanceConfig {
    let key = get_finnhub_key(conn);
    let has_key = key.is_some();
    let masked_key = key
        .as_deref()
        .map(|k| crate::ai::client::mask_key(k))
        .unwrap_or_default();

    let provider = crate::db::repository::get_setting(conn, "finance_provider")
        .ok()
        .flatten()
        .unwrap_or_else(|| "finnhub".to_string());

    let watchlist_raw = crate::db::repository::get_setting(conn, "finance_watchlist")
        .ok()
        .flatten()
        .unwrap_or_else(|| "AAPL,MSFT,NVDA,GOOGL,TSLA".to_string());

    let watchlist: Vec<String> = watchlist_raw
        .split(',')
        .map(|s| s.trim().to_uppercase())
        .filter(|s| !s.is_empty())
        .collect();

    FinanceConfig {
        has_key,
        masked_key,
        provider,
        watchlist,
    }
}

pub fn save_finance_config(
    conn: &Connection,
    api_key: Option<String>,
    provider: Option<String>,
) -> Result<(), String> {
    if let Some(key) = api_key {
        let trimmed = key.trim();
        if !trimmed.is_empty() && !trimmed.contains('•') {
            crate::db::repository::upsert_setting(conn, "finnhub_api_key", trimmed)?;
        }
    }
    if let Some(prov) = provider {
        crate::db::repository::upsert_setting(conn, "finance_provider", prov.trim())?;
    }
    Ok(())
}

pub fn save_watchlist(conn: &Connection, symbols: &[String]) -> Result<(), String> {
    let joined = symbols
        .iter()
        .map(|s| s.trim().to_uppercase())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(",");
    crate::db::repository::upsert_setting(conn, "finance_watchlist", &joined)
}

fn company_name_for_symbol(symbol: &str) -> &'static str {
    match symbol {
        "AAPL" => "Apple Inc.",
        "MSFT" => "Microsoft Corporation",
        "NVDA" => "NVIDIA Corporation",
        "GOOGL" | "GOOG" => "Alphabet Inc.",
        "AMZN" => "Amazon.com Inc.",
        "META" => "Meta Platforms Inc.",
        "TSLA" => "Tesla Inc.",
        "BRK.B" | "BRK.A" => "Berkshire Hathaway",
        "BTC-USD" | "BTC" => "Bitcoin (USD)",
        "ETH-USD" | "ETH" => "Ethereum (USD)",
        "SPY" => "SPDR S&P 500 ETF",
        "QQQ" => "Invesco QQQ Trust",
        _ => "Asset / Corporation",
    }
}

#[derive(Debug, Deserialize)]
struct YahooChartResponse {
    chart: Option<YahooChartContent>,
}

#[derive(Debug, Deserialize)]
struct YahooChartContent {
    result: Option<Vec<YahooChartResult>>,
}

#[derive(Debug, Deserialize)]
struct YahooChartResult {
    meta: Option<YahooChartMeta>,
    timestamp: Option<Vec<i64>>,
    indicators: Option<YahooChartIndicators>,
}

#[derive(Debug, Deserialize)]
struct YahooChartMeta {
    currency: Option<String>,
    #[serde(rename = "regularMarketPrice")]
    regular_market_price: Option<f64>,
    #[serde(rename = "regularMarketTime")]
    regular_market_time: Option<i64>,
    #[serde(rename = "regularMarketOpen")]
    regular_market_open: Option<f64>,
    #[serde(rename = "chartPreviousClose")]
    chart_previous_close: Option<f64>,
    #[serde(rename = "regularMarketDayHigh")]
    regular_market_day_high: Option<f64>,
    #[serde(rename = "regularMarketDayLow")]
    regular_market_day_low: Option<f64>,
    #[serde(rename = "shortName")]
    short_name: Option<String>,
    #[serde(rename = "longName")]
    long_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct YahooChartIndicators {
    quote: Option<Vec<YahooChartQuoteIndicator>>,
}

#[derive(Debug, Deserialize)]
struct YahooChartQuoteIndicator {
    open: Option<Vec<Option<f64>>>,
    high: Option<Vec<Option<f64>>>,
    low: Option<Vec<Option<f64>>>,
    close: Option<Vec<Option<f64>>>,
}

fn build_candles(timestamps: &[i64], quote: &YahooChartQuoteIndicator) -> Vec<Candle> {
    let (Some(opens), Some(highs), Some(lows), Some(closes)) =
        (&quote.open, &quote.high, &quote.low, &quote.close)
    else {
        return Vec::new();
    };

    timestamps
        .iter()
        .enumerate()
        .filter_map(|(index, timestamp)| {
            let (Some(open), Some(high), Some(low), Some(close)) = (
                opens.get(index).copied().flatten(),
                highs.get(index).copied().flatten(),
                lows.get(index).copied().flatten(),
                closes.get(index).copied().flatten(),
            ) else {
                return None;
            };

            if ![open, high, low, close].iter().all(|value| value.is_finite())
                || high < open.max(close)
                || low > open.min(close)
                || low > high
            {
                return None;
            }

            Some(Candle {
                timestamp: *timestamp,
                open: (open * 100.0).round() / 100.0,
                high: (high * 100.0).round() / 100.0,
                low: (low * 100.0).round() / 100.0,
                close: (close * 100.0).round() / 100.0,
            })
        })
        .collect()
}

fn latest_session_open(candles: &[Candle], market_open: Option<f64>, previous_close: f64) -> f64 {
    candles
        .iter()
        .max_by_key(|candle| candle.timestamp)
        .map(|candle| candle.open)
        .filter(|value| value.is_finite() && *value > 0.0)
        .or_else(|| market_open.filter(|value| value.is_finite() && *value > 0.0))
        .unwrap_or(previous_close)
}

fn previous_close_from_candles(
    candles: &[Candle],
    fallback: Option<f64>,
    current_price: f64,
) -> f64 {
    let previous_candle_close = candles
        .iter()
        .max_by_key(|candle| candle.timestamp)
        .and_then(|latest| {
            candles
                .iter()
                .filter(|candle| candle.timestamp < latest.timestamp)
                .max_by_key(|candle| candle.timestamp)
                .map(|candle| candle.close)
        });
    previous_candle_close
        .or(fallback)
        .unwrap_or(current_price)
}

fn is_recent_market_timestamp(timestamp: i64) -> bool {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or(Duration::ZERO)
        .as_secs() as i64;
    timestamp <= now + 300 && now.saturating_sub(timestamp) <= 5 * 86_400
}

fn same_indian_trading_day(first: i64, second: i64) -> bool {
    (first + 19_800).div_euclid(86_400) == (second + 19_800).div_euclid(86_400)
}

fn merge_sensex_history(mut history: Vec<Candle>, current_quote: &StockQuote) -> Vec<Candle> {
    let Some(current_candle) = current_quote
        .candles
        .iter()
        .max_by_key(|candle| candle.timestamp)
    else {
        return history;
    };

    history.retain(|candle| {
        !same_indian_trading_day(candle.timestamp, current_candle.timestamp)
    });
    history.extend(current_quote.candles.iter().cloned());
    history.sort_by_key(|candle| candle.timestamp);
    history
}

fn parse_bse_timestamp(value: &str) -> Option<i64> {
    let mut parts = value.split_whitespace();
    let _weekday = parts.next()?;
    let month = match parts.next()? {
        "Jan" => 1,
        "Feb" => 2,
        "Mar" => 3,
        "Apr" => 4,
        "May" => 5,
        "Jun" => 6,
        "Jul" => 7,
        "Aug" => 8,
        "Sep" => 9,
        "Oct" => 10,
        "Nov" => 11,
        "Dec" => 12,
        _ => return None,
    };
    let day = parts.next()?.parse::<i64>().ok()?;
    let year = parts.next()?.parse::<i64>().ok()?;
    let mut time = parts.next()?.split(':');
    let hour = time.next()?.parse::<i64>().ok()?;
    let minute = time.next()?.parse::<i64>().ok()?;
    let second = time.next()?.parse::<i64>().ok()?;
    if !(1..=31).contains(&day)
        || !(0..=23).contains(&hour)
        || !(0..=59).contains(&minute)
        || !(0..=59).contains(&second)
    {
        return None;
    }

    let adjusted_year = year - i64::from(month <= 2);
    let era = adjusted_year.div_euclid(400);
    let year_of_era = adjusted_year - era * 400;
    let adjusted_month = month + if month > 2 { -3 } else { 9 };
    let day_of_year = (153 * adjusted_month + 2) / 5 + day - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    let days_since_epoch = era * 146_097 + day_of_era - 719_468;

    Some(days_since_epoch * 86_400 + hour * 3_600 + minute * 60 + second - 19_800)
}

fn parse_bse_sensex_quote(data: BseSensexResponse) -> Option<StockQuote> {
    let price = data.latest_value?.parse::<f64>().ok()?;
    let previous_close = data.previous_close?.parse::<f64>().ok()?;
    if !price.is_finite() || price <= 0.0 || !previous_close.is_finite() || previous_close <= 0.0 {
        return None;
    }

    let points: Vec<BseSensexPoint> = serde_json::from_str(data.data.as_deref()?).ok()?;
    let values: Vec<(Option<i64>, f64)> = points
        .iter()
        .filter_map(|point| {
            let value = point
                .value
                .as_deref()
                .or(point.value1.as_deref())?
                .parse::<f64>()
                .ok()?;
            if !value.is_finite() || value <= 0.0 {
                return None;
            }
            Some((point.date.as_deref().and_then(parse_bse_timestamp), value))
        })
        .collect();

    let source_time = points
        .iter()
        .filter_map(|point| {
            let date = point.date.as_deref()?;
            Some((parse_bse_timestamp(date)?, date))
        })
        .max();
    let source_timestamp = source_time.map(|(timestamp, _)| timestamp);
    if !source_timestamp.map(is_recent_market_timestamp).unwrap_or(false) {
        return None;
    }
    let open = values.first().map(|(_, value)| *value).unwrap_or(price);
    let high = values.iter().map(|(_, value)| *value).fold(price, f64::max);
    let low = values.iter().map(|(_, value)| *value).fold(price, f64::min);
    let change = price - previous_close;
    let change_percent = change / previous_close * 100.0;
    let mut sparkline: Vec<f64> = values.iter().map(|(_, value)| *value).collect();
    if sparkline
        .last()
        .map_or(true, |last| (*last - price).abs() > 0.005)
    {
        sparkline.push(price);
    }
    let candles = source_timestamp
        .map(|timestamp| {
            vec![Candle {
                timestamp,
                open: (open * 100.0).round() / 100.0,
                high: (high * 100.0).round() / 100.0,
                low: (low * 100.0).round() / 100.0,
                close: (price * 100.0).round() / 100.0,
            }]
        })
        .unwrap_or_default();

    Some(StockQuote {
        symbol: "^BSESN".to_string(),
        name: "S&P BSE Sensex".to_string(),
        currency: "INR".to_string(),
        price: (price * 100.0).round() / 100.0,
        change: (change * 100.0).round() / 100.0,
        change_percent: (change_percent * 100.0).round() / 100.0,
        high: (high * 100.0).round() / 100.0,
        low: (low * 100.0).round() / 100.0,
        open: (open * 100.0).round() / 100.0,
        previous_close: (previous_close * 100.0).round() / 100.0,
        timestamp: source_time
            .map(|(_, date)| format!("{date} IST"))
            .unwrap_or_else(|| "BSE source time unavailable".to_string()),
        source_timestamp,
        is_delayed: false,
        provider: "BSE India".to_string(),
        sparkline,
        candles,
    })
}

fn json_number(value: Option<serde_json::Value>) -> Option<f64> {
    match value? {
        serde_json::Value::Number(number) => number.as_f64(),
        serde_json::Value::String(number) => number.parse().ok(),
        _ => None,
    }
}

fn json_integer(value: Option<serde_json::Value>) -> Option<i64> {
    match value? {
        serde_json::Value::Number(number) => number.as_i64(),
        serde_json::Value::String(number) => number.parse().ok(),
        _ => None,
    }
}

fn parse_moneycontrol_sensex_quote(data: MoneycontrolSensexResponse) -> Option<StockQuote> {
    let data = data.data?;
    let price = json_number(data.pricecurrent)?;
    let previous_close = json_number(data.priceprevclose)?;
    let open = json_number(data.open)?;
    let high = json_number(data.high)?;
    let low = json_number(data.low)?;
    let source_timestamp = json_integer(data.lastupd_epoch).filter(|timestamp| *timestamp > 0)?;
    if !is_recent_market_timestamp(source_timestamp) {
        return None;
    }
    if ![price, previous_close, open, high, low]
        .iter()
        .all(|value| value.is_finite() && *value > 0.0)
        || high < low
        || high < price
        || low > price
    {
        return None;
    }

    let change = price - previous_close;
    let change_percent = change / previous_close * 100.0;
    Some(StockQuote {
        symbol: "^BSESN".to_string(),
        name: "S&P BSE Sensex".to_string(),
        currency: "INR".to_string(),
        price: (price * 100.0).round() / 100.0,
        change: (change * 100.0).round() / 100.0,
        change_percent: (change_percent * 100.0).round() / 100.0,
        high: (high * 100.0).round() / 100.0,
        low: (low * 100.0).round() / 100.0,
        open: (open * 100.0).round() / 100.0,
        previous_close: (previous_close * 100.0).round() / 100.0,
        timestamp: "Moneycontrol quote".to_string(),
        source_timestamp: Some(source_timestamp),
        is_delayed: true,
        provider: "Moneycontrol (BSE fallback)".to_string(),
        sparkline: vec![previous_close, open, low, high, price],
        candles: vec![Candle {
            timestamp: source_timestamp,
            open: (open * 100.0).round() / 100.0,
            high: (high * 100.0).round() / 100.0,
            low: (low * 100.0).round() / 100.0,
            close: (price * 100.0).round() / 100.0,
        }],
    })
}

async fn fetch_moneycontrol_sensex_quote(client: &reqwest::Client) -> Option<StockQuote> {
    let response = match client
        .get("https://priceapi.moneycontrol.com/pricefeed/notapplicable/inidicesindia/in%3BSEN")
        .header(reqwest::header::CACHE_CONTROL, "no-cache")
        .header(
            reqwest::header::USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        )
        .header(reqwest::header::REFERER, "https://www.moneycontrol.com/indian-indices/sensex-4.html")
        .send()
        .await
    {
        Ok(response) => response,
        Err(error) => {
            eprintln!("[Orbit Finance] Moneycontrol Sensex request failed: {error}");
            return None;
        }
    };

    if !response.status().is_success() {
        eprintln!(
            "[Orbit Finance] Moneycontrol Sensex returned HTTP {}",
            response.status()
        );
        return None;
    }

    let data: MoneycontrolSensexResponse = match response.json().await {
        Ok(data) => data,
        Err(error) => {
            eprintln!("[Orbit Finance] Could not decode Moneycontrol Sensex response: {error}");
            return None;
        }
    };
    let quote = parse_moneycontrol_sensex_quote(data);
    if quote.is_none() {
        eprintln!("[Orbit Finance] Moneycontrol Sensex response failed validation");
    }
    quote
}

async fn fetch_bse_sensex_quote(client: &reqwest::Client) -> Option<StockQuote> {
    let response = client
        .get("https://api.bseindia.com/BseIndiaAPI/api/IndexSensexData1/w")
        .header(
            reqwest::header::USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        )
        .header(reqwest::header::ORIGIN, "https://www.bseindia.com")
        .header(
            reqwest::header::REFERER,
            "https://www.bseindia.com/markets/MarketInfo/indices",
        )
        .send()
        .await
        .ok()?;

    if !response.status().is_success() {
        return None;
    }

    let data: BseSensexResponse = response.json().await.ok()?;
    parse_bse_sensex_quote(data)
}

/// Fetches the latest available quote and up to five days of daily OHLC candles.
async fn fetch_yahoo_quote(client: &reqwest::Client, sym: &str) -> Option<StockQuote> {
    let url = format!("https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval=1d&range=5d");
    let resp = client
        .get(&url)
        .header(reqwest::header::USER_AGENT, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .send()
        .await
        .ok()?;

    if !resp.status().is_success() {
        return None;
    }

    let data: YahooChartResponse = resp.json().await.ok()?;
    let item = data.chart?.result?.into_iter().next()?;
    let meta = item.meta?;
    let price = meta.regular_market_price?;
    if !meta
        .regular_market_time
        .map(is_recent_market_timestamp)
        .unwrap_or(false)
    {
        return None;
    }
    let reported_market_open = meta.regular_market_open;
    let high = meta.regular_market_day_high.unwrap_or(price);
    let low = meta.regular_market_day_low.unwrap_or(price);

    let mut candles = match (
        item.timestamp.as_deref(),
        item.indicators
            .as_ref()
            .and_then(|indicators| indicators.quote.as_ref())
            .and_then(|quotes| quotes.first()),
    ) {
        (Some(timestamps), Some(quote)) => build_candles(timestamps, quote),
        _ => Vec::new(),
    };
    let prev_close =
        previous_close_from_candles(&candles, meta.chart_previous_close, price);
    let change = price - prev_close;
    let change_percent = if prev_close > 0.0 { (change / prev_close) * 100.0 } else { 0.0 };

    if candles.is_empty() {
        let timestamp = item
            .timestamp
            .as_ref()
            .and_then(|timestamps| timestamps.last())
            .copied()
            .unwrap_or_else(|| {
                SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .unwrap_or(Duration::ZERO)
                    .as_secs() as i64
            });
        candles.push(Candle {
            timestamp,
            open: reported_market_open.unwrap_or(prev_close),
            high: high.max(reported_market_open.unwrap_or(prev_close)).max(price),
            low: low.min(reported_market_open.unwrap_or(prev_close)).min(price),
            close: price,
        });
    }
    let market_open = latest_session_open(&candles, reported_market_open, prev_close);
    let mut sparkline: Vec<f64> = candles.iter().map(|candle| candle.close).collect();
    if sparkline.is_empty() {
        sparkline = vec![prev_close, low, (high + low) / 2.0, high, price];
    } else {
        sparkline.push((price * 100.0).round() / 100.0);
    }

    let name = meta.long_name
        .or(meta.short_name)
        .unwrap_or_else(|| company_name_for_symbol(sym).to_string());

    Some(StockQuote {
        symbol: sym.to_string(),
        name,
        currency: meta
            .currency
            .unwrap_or_else(|| currency_for_symbol(sym).to_string()),
        price: (price * 100.0).round() / 100.0,
        change: (change * 100.0).round() / 100.0,
        change_percent: (change_percent * 100.0).round() / 100.0,
        high: (high * 100.0).round() / 100.0,
        low: (low * 100.0).round() / 100.0,
        open: market_open,
        previous_close: (prev_close * 100.0).round() / 100.0,
        timestamp: "Yahoo Finance quote".to_string(),
        source_timestamp: meta.regular_market_time.filter(|timestamp| *timestamp > 0),
        is_delayed: true,
        provider: "Yahoo Finance".to_string(),
        sparkline,
        candles,
    })
}

/// Fetch a single quote with Finnhub (if key present), falling back to Yahoo Finance, then offline sample.
pub async fn get_single_quote_with_client(
    client: &reqwest::Client,
    api_key: Option<&str>,
    symbol: &str,
) -> StockQuote {
    let sym = symbol.trim().to_uppercase();

    if sym == "^BSESN" {
        if let Some(mut quote) = fetch_moneycontrol_sensex_quote(client).await {
            if let Some(history_quote) = fetch_yahoo_quote(client, &sym).await {
                let candles = merge_sensex_history(history_quote.candles, &quote);
                if !candles.is_empty() {
                    quote.sparkline = candles.iter().map(|candle| candle.close).collect();
                    quote.candles = candles;
                }
            }
            return quote;
        }
        if let Some(quote) = fetch_bse_sensex_quote(client).await {
            return quote;
        }
        if let Some(mut quote) = fetch_yahoo_quote(client, &sym).await {
            quote.provider = "Yahoo Finance (BSE fallback)".to_string();
            quote.timestamp = "Yahoo Finance source time".to_string();
            return quote;
        }
        return generate_sample_quote(&sym);
    }

    // Try Finnhub if user provided an API key
    if let Some(key) = api_key {
        let url = format!("https://finnhub.io/api/v1/quote?symbol={}&token={}", sym, key);
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                if let Ok(finnhub) = resp.json::<FinnhubQuoteResponse>().await {
                    if let Some(price) = finnhub.c {
                        if price > 0.0 {
                            let open = finnhub.o.unwrap_or(price);
                            let high = finnhub.h.unwrap_or(price);
                            let low = finnhub.l.unwrap_or(price);
                            let pc = finnhub.pc.unwrap_or(price);
                            let change = finnhub.d.unwrap_or(price - pc);
                            let change_percent = finnhub.dp.unwrap_or((change / pc) * 100.0);
                            let sparkline = vec![pc, open, low, (high + low) / 2.0, high, price];
                            let candles = fetch_yahoo_quote(client, &sym)
                                .await
                                .map(|quote| quote.candles)
                                .filter(|candles| !candles.is_empty())
                                .unwrap_or_else(|| {
                                    vec![Candle {
                                        timestamp: finnhub.t.unwrap_or_default(),
                                        open,
                                        high: high.max(open).max(price),
                                        low: low.min(open).min(price),
                                        close: price,
                                    }]
                                });

                            return StockQuote {
                                symbol: sym.clone(),
                                name: company_name_for_symbol(&sym).to_string(),
                                currency: currency_for_symbol(&sym).to_string(),
                                price: (price * 100.0).round() / 100.0,
                                change: (change * 100.0).round() / 100.0,
                                change_percent: (change_percent * 100.0).round() / 100.0,
                                high: (high * 100.0).round() / 100.0,
                                low: (low * 100.0).round() / 100.0,
                                open: (open * 100.0).round() / 100.0,
                                previous_close: (pc * 100.0).round() / 100.0,
                                timestamp: "Real-time / Finnhub".to_string(),
                                source_timestamp: finnhub.t.filter(|timestamp| *timestamp > 0),
                                is_delayed: false,
                                provider: "Finnhub Live".to_string(),
                                sparkline,
                                candles,
                            };
                        }
                    }
                }
            }
        }
    }

    // Try Yahoo Finance without requiring a user API key. Its timing is not guaranteed.
    if let Some(q) = fetch_yahoo_quote(client, &sym).await {
        return q;
    }

    // Fall back to sample quotes when network is completely unreachable.
    generate_sample_quote(&sym)
}

/// Fetch a single quote.
pub async fn get_quote(api_key: Option<&str>, symbol: &str) -> Result<StockQuote, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    Ok(get_single_quote_with_client(&client, api_key, symbol).await)
}

/// Fetch quotes for an array of symbols concurrently (user watchlist).
pub async fn get_watchlist_quotes(
    api_key: Option<&str>,
    symbols: &[String],
) -> Result<Vec<StockQuote>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let mut tasks = Vec::new();
    for sym in symbols {
        let s = sym.clone();
        let key = api_key.map(|k| k.to_string());
        let c = client.clone();
        tasks.push(tokio::spawn(async move {
            get_single_quote_with_client(&c, key.as_deref(), &s).await
        }));
    }

    let mut quotes = Vec::new();
    for t in tasks {
        if let Ok(q) = t.await {
            quotes.push(q);
        }
    }
    Ok(quotes)
}

/// Fetch basic candle data / historical data points for chart display.
#[allow(dead_code)]
pub async fn get_candles(
    symbol: &str,
    _days: u32,
) -> Result<Vec<f64>, String> {
    let quote = generate_sample_quote(symbol);
    Ok(quote.sparkline)
}

fn generate_sample_quote(symbol: &str) -> StockQuote {
    let (base_price, change_pct): (f64, f64) = match symbol {
        "AAPL" => (232.50, 1.25),
        "MSFT" => (428.10, -0.65),
        "NVDA" => (143.80, 3.40),
        "GOOGL" | "GOOG" => (188.45, 0.85),
        "TSLA" => (342.10, -2.10),
        "AMZN" => (210.30, 1.60),
        "META" => (585.20, 2.15),
        "BTC-USD" | "BTC" => (96450.00, 2.80),
        "ETH-USD" | "ETH" => (3520.00, -1.20),
        "SPY" => (598.20, 0.45),
        _ => (150.00, 0.50),
    };

    let change = (base_price * (change_pct / 100.0) * 100.0).round() / 100.0;
    let pc = base_price - change;
    let high = base_price * 1.015;
    let low = base_price * 0.985;
    let open = pc * 1.002;

    let sparkline = vec![
        pc * 0.98,
        pc * 0.99,
        pc * 0.995,
        open,
        low,
        high,
        base_price,
    ];
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or(Duration::ZERO)
        .as_secs() as i64;
    let candles = sparkline
        .windows(2)
        .enumerate()
        .map(|(index, prices)| {
            let open = prices[0];
            let close = prices[1];
            let spread = open.abs().max(close.abs()) * 0.003;
            Candle {
                timestamp: now - ((sparkline.len() - index - 1) as i64 * 86_400),
                open,
                high: open.max(close) + spread,
                low: (open.min(close) - spread).max(0.0),
                close,
            }
        })
        .collect();

    StockQuote {
        symbol: symbol.to_string(),
        name: company_name_for_symbol(symbol).to_string(),
        currency: currency_for_symbol(symbol).to_string(),
        price: base_price,
        change,
        change_percent: change_pct,
        high: (high * 100.0).round() / 100.0,
        low: (low * 100.0).round() / 100.0,
        open: (open * 100.0).round() / 100.0,
        previous_close: (pc * 100.0).round() / 100.0,
        timestamp: "Sample / Delayed (Market Preview)".to_string(),
        source_timestamp: None,
        is_delayed: true,
        provider: "Sample Market Data".to_string(),
        sparkline,
        candles,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_only_complete_valid_ohlc_candles() {
        let quote = YahooChartQuoteIndicator {
            open: Some(vec![Some(10.0), Some(12.0)]),
            high: Some(vec![Some(13.0), Some(11.0)]),
            low: Some(vec![Some(9.0), Some(10.0)]),
            close: Some(vec![Some(12.0), Some(10.5)]),
        };

        let candles = build_candles(&[100, 200], &quote);

        assert_eq!(candles.len(), 1);
        assert_eq!(candles[0].timestamp, 100);
        assert_eq!(candles[0].open, 10.0);
        assert_eq!(candles[0].high, 13.0);
        assert_eq!(candles[0].low, 9.0);
        assert_eq!(candles[0].close, 12.0);
    }

    #[test]
    fn uses_latest_daily_candle_open_when_provider_omits_market_open() {
        let candles = vec![
            Candle {
                timestamp: 100,
                open: 90.0,
                high: 100.0,
                low: 85.0,
                close: 95.0,
            },
            Candle {
                timestamp: 200,
                open: 96.0,
                high: 105.0,
                low: 94.0,
                close: 101.0,
            },
        ];

        assert_eq!(latest_session_open(&candles, None, 95.0), 96.0);
    }

    #[test]
    fn uses_reported_open_when_daily_candles_are_unavailable() {
        assert_eq!(latest_session_open(&[], Some(98.5), 95.0), 98.5);
        assert_eq!(latest_session_open(&[], None, 95.0), 95.0);
    }

    #[test]
    fn uses_immediately_previous_daily_candle_as_previous_close() {
        let candles = vec![
            Candle {
                timestamp: 100,
                open: 80.0,
                high: 85.0,
                low: 79.0,
                close: 83.0,
            },
            Candle {
                timestamp: 200,
                open: 84.0,
                high: 88.0,
                low: 82.0,
                close: 86.0,
            },
            Candle {
                timestamp: 300,
                open: 87.0,
                high: 90.0,
                low: 86.0,
                close: 89.0,
            },
        ];

        assert_eq!(previous_close_from_candles(&candles, Some(83.0), 89.0), 86.0);
        assert_eq!(previous_close_from_candles(&[], Some(83.0), 89.0), 83.0);
    }

    #[test]
    fn rejects_market_quotes_with_stale_or_future_source_times() {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock after Unix epoch")
            .as_secs() as i64;

        assert!(is_recent_market_timestamp(now));
        assert!(!is_recent_market_timestamp(now - 6 * 86_400));
        assert!(!is_recent_market_timestamp(now + 600));
    }

    #[test]
    fn merges_historical_sensex_candles_and_keeps_moneycontrol_for_today() {
        let current_timestamp = 1_796_812_802;
        let current_quote = StockQuote {
            symbol: "^BSESN".to_string(),
            name: "S&P BSE Sensex".to_string(),
            currency: "INR".to_string(),
            price: 84_512.45,
            change: 105.51,
            change_percent: 0.13,
            high: 84_925.69,
            low: 84_222.16,
            open: 84_692.28,
            previous_close: 84_406.94,
            timestamp: "Moneycontrol quote".to_string(),
            source_timestamp: Some(current_timestamp),
            is_delayed: true,
            provider: "Moneycontrol (BSE fallback)".to_string(),
            sparkline: vec![84_406.94, 84_692.28, 84_512.45],
            candles: vec![Candle {
                timestamp: current_timestamp,
                open: 84_692.28,
                high: 84_925.69,
                low: 84_222.16,
                close: 84_512.45,
            }],
        };
        let history = vec![
            Candle {
                timestamp: current_timestamp - 2 * 86_400,
                open: 100.0,
                high: 110.0,
                low: 90.0,
                close: 105.0,
            },
            Candle {
                timestamp: current_timestamp - 86_400,
                open: 105.0,
                high: 115.0,
                low: 100.0,
                close: 110.0,
            },
            Candle {
                timestamp: current_timestamp - 1_000,
                open: 1.0,
                high: 2.0,
                low: 0.5,
                close: 1.5,
            },
        ];

        let candles = merge_sensex_history(history, &current_quote);

        assert_eq!(candles.len(), 3);
        assert_eq!(candles[0].close, 105.0);
        assert_eq!(candles[1].close, 110.0);
        assert_eq!(candles[2].close, 84_512.45);
        assert_eq!(candles[2].timestamp, current_timestamp);
    }

    #[test]
    fn parses_official_bse_sensex_close_and_source_time() {
        let data = BseSensexResponse {
            previous_close: Some("84478.13".to_string()),
            latest_value: Some("84406.94".to_string()),
            data: Some(
                r#"[{"date":"Tue Dec 08 2026 15:59:00","value1":"84539.02","value":null},{"date":"Tue Dec 08 2026 16:00:00","value1":null,"value":"84406.94"}]"#
                    .to_string(),
            ),
        };

        let quote = parse_bse_sensex_quote(data).expect("valid BSE Sensex data");

        assert_eq!(quote.price, 84406.94);
        assert_eq!(quote.previous_close, 84478.13);
        assert_eq!(quote.source_timestamp, Some(1_796_725_800));
        assert_eq!(quote.provider, "BSE India");
    }

    #[test]
    fn parses_moneycontrol_sensex_quote_with_string_and_numeric_prices() {
        let data = serde_json::from_str(
            r#"{"code":"200","message":"Success","data":{"pricecurrent":"84512.45","priceprevclose":"84406.94","OPEN":"84692.28","HIGH":"84925.69","LOW":"84222.16","CHANGE":105.51,"PERCCHANGE":0.13,"lastupd_epoch":"1796812802"}}"#,
        )
        .expect("valid Moneycontrol response");

        let quote = parse_moneycontrol_sensex_quote(data).expect("valid Sensex quote");

        assert_eq!(quote.price, 84512.45);
        assert_eq!(quote.previous_close, 84406.94);
        assert_eq!(quote.change, 105.51);
        assert_eq!(quote.source_timestamp, Some(1_796_812_802));
        assert_eq!(quote.provider, "Moneycontrol (BSE fallback)");
    }

    #[test]
    fn rejects_invalid_bse_timestamps() {
        assert_eq!(parse_bse_timestamp("Tue Foo 08 2026 16:00:00"), None);
        assert_eq!(parse_bse_timestamp("Tue Dec 08 2026 25:00:00"), None);
    }
}
