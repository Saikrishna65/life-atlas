import { cloudProgress, getCloudLink, uploadSections } from "./client";
import { isControlRestoreActive } from "../control-room/maintenance";

/** The standalone companion must never upload other Atlas sections. */
export function beginFinanceAutomaticCloudSync() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = true;
  const eligible = () => {
    const link = getCloudLink();
    return active && link?.accountManaged && link.ready && link.automatic && navigator.onLine !== false && !isControlRestoreActive();
  };
  const schedule = () => {
    if (timer) clearTimeout(timer);
    if (!eligible()) return;
    timer = setTimeout(() => {
      if (eligible() && !cloudProgress.busy) void uploadSections(["finance"]).catch(() => {});
    }, 3000);
  };
  const events = ["finance-ledger-updated", "online", "atlas-cloud-link", "atlas-cloud-restored"];
  for (const event of events) window.addEventListener(event, schedule);
  const tick = setInterval(schedule, 60000);
  schedule();
  return () => {
    active = false;
    if (timer) clearTimeout(timer);
    clearInterval(tick);
    for (const event of events) window.removeEventListener(event, schedule);
  };
}
