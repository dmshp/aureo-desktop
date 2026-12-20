use regex::Regex;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

#[derive(Clone, Serialize, Deserialize)]
pub struct LyricLine {
    pub time_ms: i64,
    pub text: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct LyricsData {
    pub found: bool,
    pub synced: bool,
    pub source: String,
    pub track_name: Option<String>,
    pub artist_name: Option<String>,
    pub lines: Vec<LyricLine>,
    pub plain: Option<String>,
}

impl LyricsData {
    fn empty() -> Self {
        Self {
            found: false,
            synced: false,
            source: "none".to_string(),
            track_name: None,
            artist_name: None,
            lines: Vec::new(),
            plain: None,
        }
    }
}

#[derive(Deserialize)]
struct LrclibResponse {
    #[serde(rename = "trackName")]
    track_name: Option<String>,
    #[serde(rename = "artistName")]
    artist_name: Option<String>,
    #[serde(rename = "syncedLyrics")]
    synced_lyrics: Option<String>,
    #[serde(rename = "plainLyrics")]
    plain_lyrics: Option<String>,
}

fn cache_key(title: &str, artist: &str) -> String {
    format!(
        "{}|{}",
        title.trim().to_lowercase(),
        artist.trim().to_lowercase()
    )
}

fn sanitize_filename(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect::<String>()
        .trim()
        .replace(' ', "_")
        .to_lowercase()
}

pub fn parse_lrc(content: &str) -> Vec<LyricLine> {
    let re = Regex::new(r"\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]").unwrap();
    let mut lines: Vec<LyricLine> = Vec::new();

    for raw in content.lines() {
        let mut times: Vec<i64> = Vec::new();
        for cap in re.captures_iter(raw) {
            let min: i64 = cap[1].parse().unwrap_or(0);
            let sec: i64 = cap[2].parse().unwrap_or(0);
            let frac_str = cap.get(3).map(|m| m.as_str()).unwrap_or("");
            let frac_ms: i64 = match frac_str.len() {
                0 => 0,
                1 => frac_str.parse::<i64>().unwrap_or(0) * 100,
                2 => frac_str.parse::<i64>().unwrap_or(0) * 10,
                3 => frac_str.parse::<i64>().unwrap_or(0),
                _ => frac_str[..3].parse::<i64>().unwrap_or(0),
            };
            times.push(min * 60_000 + sec * 1000 + frac_ms);
        }

        if times.is_empty() {
            continue;
        }

        let text = re.replace_all(raw, "").trim().to_string();
        if text.is_empty() {
            continue;
        }

        for t in times {
            lines.push(LyricLine {
                time_ms: t,
                text: text.clone(),
            });
        }
    }

    lines.sort_by_key(|l| l.time_ms);
    lines.dedup_by(|a, b| a.time_ms == b.time_ms && a.text == b.text);
    lines
}

fn plain_to_lines(plain: &str) -> Vec<LyricLine> {
    plain
        .lines()
        .enumerate()
        .filter(|(_, l)| !l.trim().is_empty())
        .map(|(i, l)| LyricLine {
            time_ms: (i as i64) * 4000,
            text: l.trim().to_string(),
        })
        .collect()
}

#[tauri::command]
pub async fn lyrics_fetch(
    app: AppHandle,
    title: String,
    artist: String,
    album: Option<String>,
    duration_ms: Option<i64>,
) -> Result<LyricsData, String> {
    let title_clean = title.trim().to_string();
    let artist_clean = artist.trim().to_string();
    if title_clean.is_empty() {
        return Ok(LyricsData::empty());
    }

    let key = cache_key(&title_clean, &artist_clean);

    // 1) Cek cache SQLite
    if let Some(db) = app.try_state::<Mutex<Connection>>() {
        if let Ok(conn) = db.lock() {
            let cached: Result<(Option<String>, Option<String>, String), rusqlite::Error> = conn
                .query_row(
                    "SELECT synced_lyrics, plain_lyrics, source
                     FROM lyrics_cache WHERE cache_key = ?1",
                    [&key],
                    |row| {
                        Ok((
                            row.get::<_, Option<String>>(0)?,
                            row.get::<_, Option<String>>(1)?,
                            row.get::<_, String>(2)?,
                        ))
                    },
                );

            if let Ok((synced, plain, source)) = cached {
                if let Some(s) = synced {
                    let lines = parse_lrc(&s);
                    if !lines.is_empty() {
                        return Ok(LyricsData {
                            found: true,
                            synced: true,
                            source: format!("cache ({})", source),
                            track_name: Some(title_clean),
                            artist_name: Some(artist_clean),
                            lines,
                            plain: None,
                        });
                    }
                }
                if let Some(p) = plain {
                    if !p.trim().is_empty() {
                        return Ok(LyricsData {
                            found: true,
                            synced: false,
                            source: format!("cache ({})", source),
                            track_name: Some(title_clean),
                            artist_name: Some(artist_clean),
                            lines: plain_to_lines(&p),
                            plain: Some(p),
                        });
                    }
                }
            }
        }
    }

    // 2) Cek file .lrc lokal di AppData/lyrics
    if let Ok(dir) = app.path().app_data_dir() {
        let lyrics_dir = dir.join("lyrics");
        let _ = std::fs::create_dir_all(&lyrics_dir);
        let filename = format!(
            "{}-{}.lrc",
            sanitize_filename(&title_clean),
            sanitize_filename(&artist_clean)
        );
        let local_path = lyrics_dir.join(&filename);
        if let Ok(content) = std::fs::read_to_string(&local_path) {
            let lines = parse_lrc(&content);
            if !lines.is_empty() {
                return Ok(LyricsData {
                    found: true,
                    synced: true,
                    source: "lokal (.lrc)".to_string(),
                    track_name: Some(title_clean),
                    artist_name: Some(artist_clean),
                    lines,
                    plain: None,
                });
            }
        }
    }

    // 3) Query LRCLIB
    let client = reqwest::Client::builder()
        .user_agent("AureoDesktop/0.1.0")
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;

    let duration_sec = duration_ms.map(|ms| (ms / 1000).max(0));
    let mut url = format!(
        "https://lrclib.net/api/get?track_name={}&artist_name={}",
        urlencoding(&title_clean),
        urlencoding(&artist_clean)
    );
    if let Some(album_name) = album.as_deref().filter(|a| !a.trim().is_empty()) {
        url.push_str(&format!("&album_name={}", urlencoding(album_name)));
    }
    if let Some(d) = duration_sec {
        url.push_str(&format!("&duration={}", d));
    }

    let resp = client.get(&url).send().await;
    let mut found: Option<LrclibResponse> = None;

    if let Ok(r) = resp {
        if r.status().is_success() {
            if let Ok(parsed) = r.json::<LrclibResponse>().await {
                found = Some(parsed);
            }
        }
    }

    // Fallback: search endpoint jika /get 404
    if found.is_none() {
        let search_url = format!(
            "https://lrclib.net/api/search?track_name={}&artist_name={}",
            urlencoding(&title_clean),
            urlencoding(&artist_clean)
        );
        if let Ok(r) = client.get(&search_url).send().await {
            if r.status().is_success() {
                if let Ok(list) = r.json::<Vec<LrclibResponse>>().await {
                    found = list.into_iter().find(|x| {
                        x.synced_lyrics
                            .as_ref()
                            .map(|s| !s.trim().is_empty())
                            .unwrap_or(false)
                    });
                }
            }
        }
    }

    if let Some(item) = found {
        let synced = item.synced_lyrics.clone().filter(|s| !s.trim().is_empty());
        let plain = item.plain_lyrics.clone().filter(|s| !s.trim().is_empty());

        if synced.is_some() || plain.is_some() {
            if let Some(db) = app.try_state::<Mutex<Connection>>() {
                if let Ok(conn) = db.lock() {
                    let _ = conn.execute(
                        "INSERT INTO lyrics_cache
                         (cache_key, track_name, artist_name, album_name, duration_ms,
                          synced_lyrics, plain_lyrics, source)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'lrclib')
                         ON CONFLICT(cache_key) DO UPDATE SET
                           synced_lyrics = excluded.synced_lyrics,
                           plain_lyrics = excluded.plain_lyrics,
                           source = 'lrclib',
                           fetched_at = datetime('now')",
                        params![
                            key,
                            title_clean,
                            artist_clean,
                            album,
                            duration_ms,
                            synced,
                            plain
                        ],
                    );
                }
            }

            if let Some(s) = synced {
                let lines = parse_lrc(&s);
                return Ok(LyricsData {
                    found: true,
                    synced: !lines.is_empty(),
                    source: "lrclib".to_string(),
                    track_name: item.track_name.or(Some(title_clean)),
                    artist_name: item.artist_name.or(Some(artist_clean)),
                    lines: if lines.is_empty() {
                        plain.as_deref().map(plain_to_lines).unwrap_or_default()
                    } else {
                        lines
                    },
                    plain,
                });
            }

            if let Some(p) = plain {
                return Ok(LyricsData {
                    found: true,
                    synced: false,
                    source: "lrclib".to_string(),
                    track_name: item.track_name.or(Some(title_clean)),
                    artist_name: item.artist_name.or(Some(artist_clean)),
                    lines: plain_to_lines(&p),
                    plain: Some(p),
                });
            }
        }
    }

    Ok(LyricsData::empty())
}

fn urlencoding(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push_str("%20"),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_lrc_basic() {
        let lrc = "[00:12.34]Hello\n[01:02.50]World\n[00:05.00]Intro";
        let lines = parse_lrc(lrc);
        assert_eq!(lines.len(), 3);
        assert_eq!(lines[0].time_ms, 5000);
        assert_eq!(lines[0].text, "Intro");
        assert_eq!(lines[1].time_ms, 12340);
        assert_eq!(lines[1].text, "Hello");
        assert_eq!(lines[2].time_ms, 62500);
        assert_eq!(lines[2].text, "World");
    }

    #[test]
    fn parse_lrc_multi_timestamp_and_empty() {
        let lrc = "[00:10.00][00:20.00]Chorus\n\n[00:30.00]\n[00:40.00] Verse ";
        let lines = parse_lrc(lrc);
        assert_eq!(lines.len(), 3);
        assert_eq!(lines[0].text, "Chorus");
        assert_eq!(lines[0].time_ms, 10000);
        assert_eq!(lines[1].time_ms, 20000);
        assert_eq!(lines[2].time_ms, 40000);
        assert_eq!(lines[2].text, "Verse");
    }
}