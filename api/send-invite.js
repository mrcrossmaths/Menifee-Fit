const SUPER_ADMIN_EMAILS = ["ddprophoto@gmail.com"];

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function verifySuperAdminToken(idToken, apiKey) {
  if (!idToken || !apiKey) return { ok: false, reason: "Missing credentials" };
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!resp.ok) {
    return { ok: false, reason: "Invalid or expired Firebase ID token" };
  }
  const data = await resp.json();
  const email = String(data?.users?.[0]?.email || "")
    .trim()
    .toLowerCase();
  if (!SUPER_ADMIN_EMAILS.includes(email)) {
    return { ok: false, reason: "Only Super Admin can send teacher invites" };
  }
  return { ok: true, email };
}

function buildEmailContent({ toEmail, teacherName, schoolName, appUrl }) {
  const safeSchool = schoolName || "your school";
  const greeting = teacherName ? `Hi ${teacherName},` : "Hello,";
  const cleanUrl = appUrl || "https://menifee-fit.crosstechnow.com";

  const subject = `You're invited to Menifee-Fit — ${safeSchool}`;
  const text = [
    greeting,
    "",
    `Your Menifee-Fit PE & FitnessGram teacher account has been set up for ${safeSchool}.`,
    "",
    `Sign in here: ${cleanUrl}`,
    "",
    `Click "Sign in with Google" and select your school Google email (${toEmail}).`,
    "",
    "You will have your own private rosters and activities, with the option to view or share students with other PE teachers at your school.",
    "",
    "— Menifee-Fit Administrator",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a; background: #f8fafc; padding: 24px; border-radius: 16px;">
      <div style="background: #0f4c81; color: #ffffff; padding: 20px 24px; border-radius: 12px 12px 0 0;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #bae6fd; font-weight: 700;">
          Menifee-Fit PE &amp; FitnessGram
        </div>
        <h1 style="margin: 6px 0 0; font-size: 22px; font-weight: 800;">
          Your Teacher Account Is Ready
        </h1>
      </div>
      <div style="background: #ffffff; padding: 24px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
        <p style="margin: 0 0 12px; font-size: 15px;">${escapeHtml(greeting)}</p>
        <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.5;">
          You have been added to <strong>${escapeHtml(safeSchool)}</strong> on <strong>Menifee-Fit</strong>.
        </p>
        <div style="margin: 24px 0; text-align: center;">
          <a href="${escapeHtml(cleanUrl)}" style="display: inline-block; background: #0f4c81; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 15px; padding: 12px 24px; border-radius: 10px;">
            Open Menifee-Fit &amp; Sign In with Google
          </a>
        </div>
        <p style="margin: 0 0 12px; font-size: 13px; color: #334155; line-height: 1.5;">
          Click <strong>Sign in with Google</strong> and choose your school Google email:
          <strong>${escapeHtml(toEmail)}</strong>.
        </p>
        <p style="margin: 0; font-size: 13px; color: #64748b; line-height: 1.5;">
          Your rosters and activities are private to you by default, with the option to view or share students with other PE teachers at your school.
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">
          Direct link: <a href="${escapeHtml(cleanUrl)}" style="color: #0f4c81;">${escapeHtml(cleanUrl)}</a>
        </p>
      </div>
    </div>
  `;

  return { subject, text, html };
}

async function fetchResendEmailDetails(resendKey, emailId) {
  const resp = await fetch(
    `https://api.resend.com/emails/${encodeURIComponent(emailId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${resendKey}`,
      },
    }
  );
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const rawMsg = String(data?.message || "");
    const restrictedKey = /restricted to only send emails/i.test(rawMsg);
    return {
      ok: false,
      statusCode: resp.status,
      restrictedKey,
      error: restrictedKey
        ? 'Your Resend API key is set to "Sending access" only. The email was accepted by Resend, but live delivery status checks require a "Full access" API key in Resend.'
        : rawMsg || `Resend status lookup failed (HTTP ${resp.status}).`,
    };
  }
  return {
    ok: true,
    id: data?.id || emailId,
    lastEvent: String(data?.last_event || "sent").toLowerCase(),
    createdAt: data?.created_at || "",
    to: Array.isArray(data?.to) ? data.to : [],
    subject: data?.subject || "",
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const authHeader = String(req.headers.authorization || "");
  const idToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const apiKey = process.env.VITE_FIREBASE_API_KEY || "";

  const verified = await verifySuperAdminToken(idToken, apiKey);
  if (!verified.ok) {
    return res.status(403).json({ error: verified.reason });
  }

  // GET /api/send-invite?emailId=<resend_id> — Live delivery status lookup from Resend
  if (req.method === "GET") {
    const emailId = String(req.query?.emailId || "").trim();
    if (!emailId) {
      return res.status(400).json({ error: "Missing emailId query parameter." });
    }
    const resendKey = process.env.RESEND_API_KEY || "";
    if (!resendKey) {
      return res.status(400).json({
        ok: false,
        error: "RESEND_API_KEY is not configured in Vercel environment variables.",
      });
    }
    const lookup = await fetchResendEmailDetails(resendKey, emailId);
    const checkedAt = new Date().toISOString();
    if (!lookup.ok) {
      return res.status(lookup.statusCode || 502).json({
        ok: false,
        provider: "resend",
        id: emailId,
        restrictedKey: Boolean(lookup.restrictedKey),
        checkedAt,
        error: lookup.error,
      });
    }
    return res.status(200).json({
      ok: true,
      provider: "resend",
      id: lookup.id,
      status: lookup.lastEvent || "sent",
      lastEvent: lookup.lastEvent || "sent",
      sentAt: lookup.createdAt || checkedAt,
      checkedAt,
      to: lookup.to,
      subject: lookup.subject,
    });
  }

  const body =
    typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const toEmail = String(body.toEmail || "")
    .trim()
    .toLowerCase();
  const teacherName = String(body.teacherName || "").trim();
  const schoolName = String(body.schoolName || "").trim();
  const appUrl = String(
    body.appUrl ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "https://menifee-fit.crosstechnow.com")
  ).trim();

  if (!toEmail || !toEmail.includes("@")) {
    return res.status(400).json({ error: "Valid recipient email is required." });
  }

  const { subject, text, html } = buildEmailContent({
    toEmail,
    teacherName,
    schoolName,
    appUrl,
  });

  // Provider 1: Resend API (RESEND_API_KEY)
  const resendKey = process.env.RESEND_API_KEY || "";
  if (resendKey) {
    const attemptAt = new Date().toISOString();
    const fromAddr =
      process.env.RESEND_FROM ||
      process.env.INVITE_FROM_EMAIL ||
      "Menifee-Fit <onboarding@resend.dev>";
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [toEmail],
        reply_to: verified.email,
        subject,
        text,
        html,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const errDetail = data?.message
        ? data?.name
          ? `${data.name}: ${data.message}`
          : data.message
        : `Resend failed to deliver email (HTTP ${resp.status}).`;
      return res.status(502).json({
        sent: false,
        provider: "resend",
        status: "failed",
        sentAt: attemptAt,
        checkedAt: attemptAt,
        error: errDetail,
      });
    }

    // Immediately query Resend for official created_at & last_event status
    let sentAt = attemptAt;
    let lastEvent = "sent";
    if (data?.id) {
      try {
        const details = await fetchResendEmailDetails(resendKey, data.id);
        if (details.ok) {
          if (details.createdAt) sentAt = details.createdAt;
          if (details.lastEvent) lastEvent = details.lastEvent;
        }
      } catch {
        // Non-fatal: email was already accepted by Resend
      }
    }

    return res.status(200).json({
      sent: true,
      provider: "resend",
      id: data?.id || "",
      status: lastEvent,
      lastEvent,
      sentAt,
      checkedAt: new Date().toISOString(),
    });
  }

  // Provider 2: Gmail / SMTP via Nodemailer (GMAIL_USER + GMAIL_APP_PASSWORD, or SMTP_HOST/USER/PASS)
  const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER || "";
  const smtpPass =
    process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || "";
  const smtpHost = process.env.SMTP_HOST || (process.env.GMAIL_USER ? "smtp.gmail.com" : "");
  const smtpPort = Number(process.env.SMTP_PORT || 465);

  if (smtpHost && smtpUser && smtpPass) {
    const attemptAt = new Date().toISOString();
    try {
      const nodemailerMod = await import("nodemailer");
      const nodemailer = nodemailerMod.default || nodemailerMod;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      const fromAddr =
        process.env.INVITE_FROM_EMAIL || `Menifee-Fit <${smtpUser}>`;
      await transporter.sendMail({
        from: fromAddr,
        to: toEmail,
        replyTo: verified.email,
        subject,
        text,
        html,
      });
      return res.status(200).json({
        sent: true,
        provider: "smtp",
        status: "sent",
        lastEvent: "sent",
        sentAt: attemptAt,
        checkedAt: attemptAt,
      });
    } catch (err) {
      return res.status(502).json({
        sent: false,
        provider: "smtp",
        status: "failed",
        sentAt: attemptAt,
        checkedAt: attemptAt,
        error: err?.message || "SMTP failed to send invite email.",
      });
    }
  }

  // Neither email provider configured yet on Vercel
  return res.status(200).json({
    sent: false,
    needsConfig: true,
    message:
      "Automatic email sending is not configured yet in Vercel environment variables.",
  });
}
