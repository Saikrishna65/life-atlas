"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";

export default function MobileAppBridge() {
  useEffect(() => {
    if (typeof window === "undefined" || !Capacitor.isNativePlatform()) {
      return;
    }

    // Configure status bar for true edge-to-edge immersion without hiding bars
    StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});

    // Register offline Service Worker for caching application shell
    if (process.env.NEXT_PUBLIC_OFFLINE_APP !== 'true' && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    // Immediate native route guard: Android app must strictly remain in private atlas
    if (!window.location.pathname.startsWith("/secret")) {
      window.location.replace("/secret");
      return;
    }

    // Android hardware & gesture back button listener
    const backButtonListener = CapApp.addListener("backButton", () => {
      if (!window.dispatchEvent(new Event("atlas:back", { cancelable: true }))) return;
      const path = window.location.pathname;
      if (path === "/secret/atlas" && window.history.length <= 1) {
        window.location.replace("/secret");
      } else if (path === "/" || path === "/secret" || path === "/secret/vault") {
        try {
          // Explicitly lock vault before exiting process
          const win = window as unknown as { __revokeLifeAtlasSecretAccess?: () => void; __lockVault?: () => void };
          if (win.__lockVault) win.__lockVault();
          if (win.__revokeLifeAtlasSecretAccess) win.__revokeLifeAtlasSecretAccess();
          window.sessionStorage.clear();
        } catch {}
        CapApp.exitApp();
      } else if(window.history.length<=1){
        window.location.replace("/secret/vault");
      } else {
        window.history.back();
      }
    });

    // In-app single-swipe from left edge detection
    let touchStartX = 0;
    let touchStartY = 0;
    let isEdgeSwipe = false;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      // Only capture swipes starting within 35px of the left edge
      if (touch.clientX <= 35 && !(e.target as HTMLElement)?.closest(".pv-viewer")) {
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        isEdgeSwipe = true;
      } else {
        isEdgeSwipe = false;
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!isEdgeSwipe) return;
      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - touchStartX;
      const deltaY = Math.abs(touch.clientY - touchStartY);

      // Horizontal rightward swipe from edge
      if (deltaX > 55 && deltaY < deltaX * 0.75) {
        const path = window.location.pathname;
        if (path !== "/" && path !== "/secret" && path !== "/secret/vault") {
          if (!window.dispatchEvent(new Event("atlas:back", { cancelable: true }))) return;
          window.history.back();
        }
      }
      isEdgeSwipe = false;
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      backButtonListener.then((sub) => sub.remove()).catch(() => {});
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, []);

  return null;
}
