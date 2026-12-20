use serde::{Deserialize, Serialize};
use std::time::Duration;
use sysinfo::{Disks, System};

#[derive(Clone, Serialize)]
pub struct DiskInfo {
    pub name: String,
    pub mount_point: String,
    pub total_gb: f64,
    pub free_gb: f64,
}

#[derive(Clone, Serialize)]
pub struct SystemStatus {
    pub os_name: String,
    pub os_version: String,
    pub hostname: String,
    pub cpu_percent: f32,
    pub memory_total_mb: u64,
    pub memory_used_mb: u64,
    pub uptime_seconds: u64,
    pub disks: Vec<DiskInfo>,
}

#[derive(Clone, Serialize)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: Option<String>,
    pub update_available: bool,
    pub notes: Option<String>,
    pub download_url: Option<String>,
    pub error: Option<String>,
}

#[derive(Deserialize)]
struct UpdateManifest {
    version: String,
    notes: Option<String>,
    url: Option<String>,
}

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub fn system_get_status() -> Result<SystemStatus, String> {
    let mut sys = System::new();
    sys.refresh_memory();
    sys.refresh_cpu_usage();
    std::thread::sleep(Duration::from_millis(120));
    sys.refresh_cpu_usage();

    let disks_obj = Disks::new_with_refreshed_list();
    let disks = disks_obj
        .iter()
        .map(|d| {
            let total_gb = (d.total_space() as f64) / 1024.0 / 1024.0 / 1024.0;
            let free_gb = (d.available_space() as f64) / 1024.0 / 1024.0 / 1024.0;
            DiskInfo {
                name: d.name().to_string_lossy().to_string(),
                mount_point: d.mount_point().to_string_lossy().to_string(),
                total_gb: (total_gb * 10.0).round() / 10.0,
                free_gb: (free_gb * 10.0).round() / 10.0,
            }
        })
        .collect();

    Ok(SystemStatus {
        os_name: System::name().unwrap_or_else(|| "Windows".to_string()),
        os_version: System::os_version().unwrap_or_else(|| "-".to_string()),
        hostname: System::host_name().unwrap_or_else(|| "-".to_string()),
        cpu_percent: sys.global_cpu_usage(),
        memory_total_mb: sys.total_memory() / 1024 / 1024,
        memory_used_mb: sys.used_memory() / 1024 / 1024,
        uptime_seconds: System::uptime(),
        disks,
    })
}

fn parse_version(s: &str) -> (u32, u32, u32) {
    let clean = s.trim().trim_start_matches('v').trim_start_matches('V');
    let mut parts = clean.split('.');
    let major = parts.next().and_then(|p| p.parse::<u32>().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|p| p.parse::<u32>().ok()).unwrap_or(0);
    let patch_raw = parts.next().unwrap_or("0");
    let patch = patch_raw
        .split(|c: char| !c.is_ascii_digit())
        .next()
        .and_then(|p| p.parse::<u32>().ok())
        .unwrap_or(0);
    (major, minor, patch)
}

#[tauri::command]
pub async fn check_update(url: Option<String>) -> Result<UpdateCheckResult, String> {
    let current = env!("CARGO_PKG_VERSION").to_string();

    let Some(manifest_url) = url.filter(|u| !u.trim().is_empty()) else {
        return Ok(UpdateCheckResult {
            current_version: current,
            latest_version: None,
            update_available: false,
            notes: None,
            download_url: None,
            error: Some("URL manifest update belum diatur.".to_string()),
        });
    };

    let client = reqwest::Client::builder()
        .user_agent(format!("AureoDesktop/{}", current))
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = match client.get(manifest_url.trim()).send().await {
        Ok(r) => r,
        Err(e) => {
            return Ok(UpdateCheckResult {
                current_version: current,
                latest_version: None,
                update_available: false,
                notes: None,
                download_url: None,
                error: Some(format!("Gagal menghubungi server: {e}")),
            });
        }
    };

    if !resp.status().is_success() {
        return Ok(UpdateCheckResult {
            current_version: current,
            latest_version: None,
            update_available: false,
            notes: None,
            download_url: None,
            error: Some(format!("Server mengembalikan status {}", resp.status())),
        });
    }

    let manifest: UpdateManifest = match resp.json().await {
        Ok(m) => m,
        Err(e) => {
            return Ok(UpdateCheckResult {
                current_version: current,
                latest_version: None,
                update_available: false,
                notes: None,
                download_url: None,
                error: Some(format!("Format manifest tidak valid: {e}")),
            });
        }
    };

    let cur_v = parse_version(&current);
    let lat_v = parse_version(&manifest.version);
    let update_available = lat_v > cur_v;

    Ok(UpdateCheckResult {
        current_version: current,
        latest_version: Some(manifest.version),
        update_available,
        notes: manifest.notes,
        download_url: manifest.url,
        error: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_comparison() {
        assert!(parse_version("0.2.0") > parse_version("0.1.0"));
        assert!(parse_version("v0.10.0") > parse_version("0.9.9"));
        assert_eq!(parse_version("1.2.3-beta"), parse_version("1.2.3"));
    }
}