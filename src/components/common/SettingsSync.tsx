"use client";

import { useEffect } from "react";
import { onSettingsUpdated } from "@/lib/settingsBroadcast";

/** 다른 탭에서 Settings 저장 시 현재 페이지를 자동 새로고침. */
export default function SettingsSync() {
  useEffect(() => onSettingsUpdated(() => window.location.reload()), []);

  return null;
}
