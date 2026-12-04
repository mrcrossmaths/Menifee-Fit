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
    return {
      sent: false,
      needsConfig: true,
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
    if (!contentType.includes("application/json")) {
      return {
        sent: false,
        needsConfig: true,
        draft,
        message: "Invite email API is available once deployed on Vercel.",
      };
    }

    const data = await resp.json();
    if (!resp.ok) {
      return {
        sent: false,
        needsConfig: false,
        draft,
        error: data?.error || "Could not send invite email automatically.",
      };
    }

    return {
      sent: Boolean(data?.sent),
      needsConfig: Boolean(data?.needsConfig),
      provider: data?.provider || "",
      draft,
      message: data?.message || "",
    };
  } catch {
    return {
      sent: false,
      needsConfig: true,
      draft,
      message: "Could not reach automatic email service; use Gmail or Copy below.",
    };
  }
}
