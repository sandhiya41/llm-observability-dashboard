from email.message import EmailMessage
import smtplib
from typing import Tuple
from ..config import get_settings

settings = get_settings()


def send_alert_email(to_email: str, subject: str, body: str) -> Tuple[bool, str]:
    if not to_email:
        return False, "No recipient email configured."
    if not settings.SMTP_HOST or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        return (
            False,
            "SMTP credentials not configured in environment (alert logged in-dashboard).",
        )

    msg = EmailMessage()
    msg["From"] = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    msg["To"] = to_email
    msg["Subject"] = f"[AetherPulse Alert] {subject}"
    msg.set_content(body)

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True, f"Email alert sent to {to_email}."
    except Exception as exc:
        return False, f"SMTP delivery failed: {exc}"
