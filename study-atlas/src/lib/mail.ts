import "server-only";

function env(name: string) {
  return process.env[name]?.trim() ?? "";
}

export async function sendOtpEmail(input: {
  to: string;
  name: string;
  otp: string;
  expiresInMinutes: number;
}) {
  const from = env("STUDY_ATLAS_EMAIL_FROM") || "Study Atlas <onboarding@resend.dev>";
  const subject = "Your Study Atlas verification code";
  const text = `Hi ${input.name},\n\nYour Study Atlas verification code is ${input.otp}. It expires in ${input.expiresInMinutes} minutes.\n\nIf you did not request this, you can ignore this email.`;

  if (env("RESEND_API_KEY")) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: input.to,
        subject,
        text,
      }),
    });

    if (!response.ok) {
      const message = await response.text().catch(() => "");
      throw new Error(message || "Verification email could not be sent.");
    }

    return { delivered: true, mode: "resend" as const };
  }

  if (process.env.NODE_ENV !== "production") {
    console.log(`[Study Atlas OTP] ${input.to}: ${input.otp}`);
    return { delivered: false, mode: "development-log" as const };
  }

  throw new Error("Email is not configured. Set RESEND_API_KEY and STUDY_ATLAS_EMAIL_FROM.");
}
