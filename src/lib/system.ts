import { invoke } from "@tauri-apps/api/core";

export interface DiskInfo {
  name: string;
  mount_point: string;
  total_gb: number;
  free_gb: number;
}

export interface SystemStatus {
  os_name: string;
  os_version: string;
  hostname: string;
  cpu_percent: number;
  memory_total_mb: number;
  memory_used_mb: number;
  uptime_seconds: number;
  disks: DiskInfo[];
}

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string | null;
  update_available: boolean;
  notes: string | null;
  download_url: string | null;
  error: string | null;
}

export const getAppVersion = () => invoke<string>("get_app_version");
export const systemGetStatus = () => invoke<SystemStatus>("system_get_status");
export const checkUpdate = (url: string | null) =>
  invoke<UpdateCheckResult>("check_update", { url });