export function buildInviteEmailDraft({
  toEmail,
  teacherName = "",
  schoolName = "",
  appUrl = "",
}) {
  const cleanEmail = String(toEmail || "").trim().toLowerCase();
  const safeSchool = String(schoolName || "").trim() || "your school";
  const resolvedUrl =
    appUrl ||
    (typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
      ? window.location.origin
      : "https://menifee-fit.crosstechnow.com");

  const greeting = teacherName ? `Hi ${teacherName},` : "Hello,";
  const subject = `You're invited to Menifee-Fit — ${safeSchool}`;
  const body = [
    greeting,
    "",
    `Your Menifee-Fit PE & FitnessGram teacher account has been set up for ${safeSchool}.`,
    "",
    `Sign in here: ${resolvedUrl}`,
    "",
    `Click "Sign in with Google" and choose your school Google email (${cleanEmail}).`,
    "",
    "You will have your own rosters and activities, with the option to view or share students with other PE teachers at your school.",
    "",
    "— Menifee-Fit Administrator",
  ].join("\n");

  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    cleanEmail
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const mailtoUrl = `mailto:${encodeURIComponent(
    cleanEmail
  )}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return {
    toEmail: cleanEmail,
    teacherName,
    schoolName: safeSchool,
    appUrl: resolvedUrl,
    subject,
    body,
    gmailComposeUrl,
    mailtoUrl,
  };
}

export async function sendTeacherInviteEmail({
  currentUser,
  toEmail,
  teacherName = "",
  schoolName = "",
  demoMode = false,
}) {
  const draft = buildInviteEmailDraft({ toEmail, teacherName, schoolName });

  if (demoMode || !currentUser || typeof currentUser.getIdToken !== "function") {
    const nowIso = new Date().toISOString();
    return {
      sent: false,
      needsConfig: true,
      provider: "demo",
      status: "needs_config",
      sentAt: nowIso,
      checkedAt: nowIso,
      draft,
      message: "Demo mode: use the Gmail or Copy button to preview the invite.",
    };
  }

  try {
    const idToken = await currentUser.getIdToken();
    const resp = await fetch("/api/send-invite", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        toEmail: draft.toEmail,
        teacherName: draft.teacherName,
        schoolName: draft.schoolName,
        appUrl: draft.appUrl,
      }),
    });

    const contentType = resp.headers.get("content-type") || "";
    const nowIso = new Date().toISOString();
    if (!contentType.includes("application/json")) {
      return {
        sent: false,
        needsConfig: true,
        status: "needs_config",
        sentAt: nowIso,
        checkedAt: nowIso,
        draft,
        message: "Invite email API is available once deployed on Vercel.",
      };
    }

    const data = await resp.json();
    if (!resp.ok) {
      return {
        sent: false,
        needsConfig: false,
        provider: data?.provider || "resend",
        id: data?.id || "",
        status: data?.status || "failed",
        lastEvent: data?.lastEvent || "failed",
        sentAt: data?.sentAt || nowIso,
        checkedAt: data?.checkedAt || nowIso,
        draft,
        error: data?.error || "Could not send invite email automatically.",
      };
    }

    return {
      sent: Boolean(data?.sent),
      needsConfig: Boolean(data?.needsConfig),
      provider: data?.provider || "",
      id: data?.id || "",
      status: data?.status || (data?.sent ? "sent" : "needs_config"),
      lastEvent: data?.lastEvent || (data?.sent ? "sent" : ""),
      sentAt: data?.sentAt || nowIso,
      checkedAt: data?.checkedAt || nowIso,
      draft,
      message: data?.message || "",
    };
  } catch (err) {
    const nowIso = new Date().toISOString();
    return {
      sent: false,
      needsConfig: true,
      status: "failed",
      sentAt: nowIso,
      checkedAt: nowIso,
      draft,
      error: err?.message || "Network error reaching /api/send-invite.",
      message: "Could not reach automatic email service; use Gmail or Copy below.",
    };
  }
}

export async function checkResendEmailStatus({
  currentUser,
  emailId,
  demoMode = false,
}) {
  const cleanId = String(emailId || "").trim();
  const nowIso = new Date().toISOString();
  if (!cleanId) {
    return { ok: false, error: "No Resend email ID available for this invite.", checkedAt: nowIso };
  }
  if (demoMode || !currentUser || typeof currentUser.getIdToken !== "function") {
    return {
      ok: true,
      provider: "resend",
      id: cleanId,
      status: "delivered",
      lastEvent: "delivered",
      sentAt: nowIso,
      checkedAt: nowIso,
    };
  }

  try {
    const idToken = await currentUser.getIdToken();
    const resp = await fetch(
      `/api/send-invite?emailId=${encodeURIComponent(cleanId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      }
    );
    const contentType = resp.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return {
        ok: false,
        checkedAt: nowIso,
        error: "Resend status API is only available when deployed on Vercel.",
      };
    }
    const data = await resp.json();
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        provider: data?.provider || "resend",
        id: cleanId,
        restrictedKey: Boolean(data?.restrictedKey),
        checkedAt: data?.checkedAt || nowIso,
        error: data?.error || "Could not retrieve delivery status from Resend.",
      };
    }
    return {
      ok: true,
      provider: data?.provider || "resend",
      id: data?.id || cleanId,
      status: data?.status || data?.lastEvent || "sent",
      lastEvent: data?.lastEvent || data?.status || "sent",
      sentAt: data?.sentAt || nowIso,
      checkedAt: data?.checkedAt || nowIso,
    };
  } catch (err) {
    return {
      ok: false,
      checkedAt: nowIso,
      error: err?.message || "Network error checking Resend status.",
    };
  }
}
