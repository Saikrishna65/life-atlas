"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { uploadGalleryPrivate } from "@/lib/gallery/actions";
import { mediaStamp } from "@/lib/gallery/model";
import type { DeviceMedia } from "@/lib/gallery/types";
import { R2, storageError, systemAction } from "@/lib/r2/native";
import type { StorageSummary, Transfer } from "@/lib/r2/types";

type CheckResult = NonNullable<DeviceMedia["copies"]>;

export function usePhotoBackup(
  saveCheck: (media: DeviceMedia, copies: CheckResult) => void,
  reloadJobs: () => Promise<void>,
) {
  const lock = useRef(false);
  const [pending, setPending] = useState("");
  const [feedback, setFeedback] = useState({ key: "", text: "", requested: false });

  async function check(media: DeviceMedia, backUpIfMissing: boolean) {
    if (lock.current) return;
    lock.current = true;
    const key = media.id + "|" + mediaStamp(media);
    setPending(key);
    setFeedback({ key, text: "", requested: false });
    try {
      const result = await systemAction(() => R2.checkDeviceCloud({ ids: [media.id] }));
      const copies = result.items.find(item => item.id === media.id)?.copies;
      if (!copies?.private) {
        setFeedback({ key, text: "Couldn’t check the private cloud. Try again.", requested: false });
        return;
      }
      saveCheck(media, copies);
      if (backUpIfMissing && ["missing", "not-found"].includes(copies.private.state)) {
        const queued = await uploadGalleryPrivate([media]);
        if (!Object.values(queued.transferIds).some(Boolean)) {
          setFeedback({ key, text: "Android didn’t confirm the backup. Check again.", requested: false });
          return;
        }
        setFeedback({ key, text: "Backup requested.", requested: true });
        await reloadJobs();
      }
    } catch (error) {
      setFeedback({ key, text: storageError(error), requested: false });
    } finally {
      setPending("");
      lock.current = false;
    }
  }
  return { check, pending, feedback };
}

export default function PhotoBackupDetails({ media, job, summary, online, action }: {
  media: DeviceMedia;
  job?: Transfer;
  summary?: StorageSummary;
  online: boolean;
  action: ReturnType<typeof usePhotoBackup>;
}) {
  const key = media.id + "|" + mediaStamp(media);
  const copy = media.copies?.private;
  const completed = job?.status === "complete" && job.verified &&
    (job.updatedAt ?? job.createdAt) > (copy?.checkedAt ?? 0);
  const verified = completed || copy?.state === "verified";
  const active = job && ["queued", "preparing", "uploading", "verifying", "cancelling"].includes(job.status);
  let label = "Not checked yet";
  if (verified) label = "Backed up to your private cloud";
  else if (active) label = job.status === "verifying" ? "Verifying upload…" :
    job.status === "queued" ? "Backup queued" : job.status === "cancelling" ? "Cancelling backup…" : "Uploading…";
  else if (job?.status === "paused") label = "Backup paused";
  else if (job?.status === "failed" || job?.status === "interrupted") label = "Backup didn’t finish";
  else if (copy?.state === "unavailable") label = "Couldn’t verify the private copy";
  else if (copy?.state === "missing") label = "The previous private copy is missing";
  else if (copy?.state === "not-found") label = "No matching private backup found";

  const checkedAt = completed ? (job.updatedAt ?? job.createdAt) : copy?.checkedAt;
  const showFeedback = action.feedback.key === key && action.feedback.text &&
    (!action.feedback.requested || (!verified && !active && !job));

  return <section className="pv-private-backup" aria-label="Private cloud backup">
    <h3>Private cloud backup</h3>
    <p role="status">{action.pending === key ? "Checking private backup…" :
      summary && !summary.private.configured ? "Private cloud isn’t connected" : label}</p>
    {checkedAt && summary?.private.configured && !active &&
      <p>Last checked {new Date(checkedAt).toLocaleString()}</p>}
    {media.copies?.public?.state === "verified" && <p>Public cloud copy verified.</p>}
    {!online && <p>You’re offline. Reconnect to check this photo.</p>}
    <div>
      {summary?.private.configured && <>
        <button disabled={!online || !!action.pending || !!active} onClick={() => void action.check(media, false)}>Check cloud</button>
        {!verified && !active && summary.recoveryVerified &&
          <button disabled={!online || !!action.pending} onClick={() => void action.check(media, true)}>Back up privately</button>}
      </>}
      {summary && (!summary.private.configured || !summary.recoveryVerified) &&
        <Link href="/secret/gallery/library#backup">Set up private backup</Link>}
      {!summary && <Link href="/secret/gallery/library#backup">Check backup settings</Link>}
    </div>
    {showFeedback && <p role="status">{action.feedback.text}</p>}
  </section>;
}
