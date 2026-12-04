import { useEffect, useState } from "react";
import { onSnapshotsInSync } from "firebase/firestore";
import { db } from "../lib/firebase";

export default function OfflineSyncBadge({ demoMode = false }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSynced, setIsSynced] = useState(true);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => {
      setIsOnline(false);
      setIsSynced(false);
    };

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    let unsubscribe = () => {};
    if (!demoMode && db) {
      unsubscribe = onSnapshotsInSync(db, () => {
        if (navigator.onLine) setIsSynced(true);
      });
    }

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      unsubscribe();
    };
  }, [demoMode]);

  if (demoMode) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300">
        <span className="w-2 h-2 rounded-full bg-amber-500" />
        Local Demo Mode
      </span>
    );
  }

  if (!isOnline) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
        Offline (Saving Locally)
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
        isSynced
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-blue-50 text-blue-700 border-blue-200"
      }`}
    >
      <span
        className={`w-2 h-2 rounded-full ${
          isSynced ? "bg-emerald-500" : "bg-blue-500 animate-ping"
        }`}
      />
      {isSynced ? "Cloud Synced" : "Syncing..."}
    </span>
  );
}
