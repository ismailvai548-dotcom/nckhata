"""FastAPI application exposing PWA preview and Telegram MTProto sync endpoints."""

import mimetypes
import os
from contextlib import asynccontextmanager
from pathlib import Path
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/wasm", ".wasm")

from .models import (
    SendCodeRequest,
    SendCodeResponse,
    SendReminderRequest,
    SendReminderResponse,
    SendReportRequest,
    SyncPullResponse,
    SyncPushRequest,
    SyncPushResponse,
    VerifyCodeRequest,
    VerifyCodeResponse,
)
from .telegram_service import (
    TelegramAuthError,
    TelegramConfigError,
    TelegramRateLimitError,
    TelegramService,
)

load_dotenv()

_telegram_service = TelegramService()
_STATIC_INDEX = Path(__file__).resolve().parent / "static" / "index.html"
_VITE_DIST_DIR = Path(__file__).resolve().parents[2] / "android_app" / "dist"
_VITE_ASSETS_DIR = _VITE_DIST_DIR / "assets"

_DEFAULT_ORIGINS = [
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
_cors_env = os.getenv("CORS_ORIGINS", "")
_ALLOWED_ORIGINS = [o.strip() for o in _cors_env.split(",") if o.strip()] or _DEFAULT_ORIGINS


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        yield
    finally:
        await _telegram_service.close_all()


app = FastAPI(
    title="NC Khata Backend",
    version="1.1.0",
    description="PWA server & MTProto Telegram Vault Sync API for NC Khata",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

if _VITE_ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(_VITE_ASSETS_DIR)), name="assets")


def get_telegram_service() -> TelegramService:
    return _telegram_service


@app.get("/", include_in_schema=False)
async def serve_web_preview() -> FileResponse:
    dist_index = _VITE_DIST_DIR / "index.html"
    return FileResponse(
        dist_index if dist_index.exists() else _STATIC_INDEX,
        headers={"Cache-Control": "no-cache"},
    )


def _serve_dist_root_file(
    filename: str,
    media_type: str,
    headers: dict[str, str] | None = None,
) -> FileResponse:
    target = _VITE_DIST_DIR / filename
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"{filename} not found")
    return FileResponse(target, media_type=media_type, headers=headers)


@app.get("/manifest.webmanifest", include_in_schema=False)
async def serve_manifest() -> FileResponse:
    return _serve_dist_root_file(
        "manifest.webmanifest",
        "application/manifest+json",
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/sw.js", include_in_schema=False)
async def serve_sw() -> FileResponse:
    return _serve_dist_root_file(
        "sw.js",
        "application/javascript",
        headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
    )


@app.get("/icon-192.png", include_in_schema=False)
async def serve_icon_192() -> FileResponse:
    return _serve_dist_root_file("icon-192.png", "image/png")


@app.get("/icon-512.png", include_in_schema=False)
async def serve_icon_512() -> FileResponse:
    return _serve_dist_root_file("icon-512.png", "image/png")


@app.get("/health")
async def health_check() -> dict[str, str]:
    api_configured = bool(
        os.getenv("TELEGRAM_API_ID")
        and os.getenv("TELEGRAM_API_HASH")
        and os.getenv("TELEGRAM_API_HASH") != "your_telegram_api_hash_here"
    )
    return {
        "status": "ok",
        "service": "nc-khata-backend",
        "telegram_env_configured": str(api_configured).lower(),
    }


@app.post("/api/auth/send-code", response_model=SendCodeResponse)
async def send_code(
    req: SendCodeRequest,
    tg: TelegramService = Depends(get_telegram_service),
) -> SendCodeResponse:
    try:
        session_id, phone_code_hash = await tg.send_code(
            phone=req.phone,
            api_id=req.api_id,
            api_hash=req.api_hash,
        )
        return SendCodeResponse(
            session_id=session_id,
            phone_code_hash=phone_code_hash,
            message="Verification code sent to your Telegram app.",
        )
    except TelegramConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TelegramRateLimitError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TelegramAuthError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to send Telegram verification code.") from exc


@app.post("/api/auth/verify-code", response_model=VerifyCodeResponse)
async def verify_code(
    req: VerifyCodeRequest,
    tg: TelegramService = Depends(get_telegram_service),
) -> VerifyCodeResponse:
    try:
        requires_2fa, user = await tg.verify_code(
            session_id=req.session_id,
            phone=req.phone,
            code=req.code,
            phone_code_hash=req.phone_code_hash,
            password=req.password,
            api_id=req.api_id,
            api_hash=req.api_hash,
        )
        if requires_2fa:
            return VerifyCodeResponse(
                status="2fa_required",
                requires_2fa=True,
                session_id=req.session_id,
                message="Two-step verification password required.",
            )
        return VerifyCodeResponse(
            status="authenticated",
            requires_2fa=False,
            session_id=req.session_id,
            user=user,
            message="Logged in with Telegram successfully.",
        )
    except TelegramConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TelegramRateLimitError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TelegramAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Verification failed.") from exc


@app.post("/api/auth/logout")
async def logout(
    session_id: str,
    tg: TelegramService = Depends(get_telegram_service),
) -> dict[str, str]:
    try:
        await tg.logout(session_id)
        return {"status": "logged_out"}
    except TelegramAuthError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/sync/push", response_model=SyncPushResponse)
async def sync_push(
    req: SyncPushRequest,
    tg: TelegramService = Depends(get_telegram_service),
) -> SyncPushResponse:
    try:
        msg_id, synced_at, vault_title = await tg.sync_push(
            session_id=req.session_id,
            ledger_data=req.ledger_data,
            summary_text=req.summary_text,
        )
        return SyncPushResponse(
            status="synced",
            message_id=msg_id,
            synced_at=synced_at,
            vault_title=vault_title,
        )
    except TelegramConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TelegramRateLimitError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TelegramAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Sync push failed.") from exc


@app.get("/api/sync/pull", response_model=SyncPullResponse)
async def sync_pull(
    session_id: str,
    tg: TelegramService = Depends(get_telegram_service),
) -> SyncPullResponse:
    try:
        found, synced_at, ledger_data = await tg.sync_pull(session_id)
        return SyncPullResponse(
            status="ok",
            found=found,
            synced_at=synced_at,
            ledger_data=ledger_data,
            message="Loaded backup from Telegram Vault." if found else "No existing backup found in Telegram Vault.",
        )
    except TelegramConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TelegramRateLimitError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TelegramAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Sync pull failed.") from exc


@app.post("/api/telegram/send-reminder", response_model=SendReminderResponse)
async def send_reminder(
    req: SendReminderRequest,
    tg: TelegramService = Depends(get_telegram_service),
) -> SendReminderResponse:
    try:
        await tg.send_reminder(req.session_id, req.target, req.message)
        return SendReminderResponse(
            status="sent",
            message=f"Reminder sent via Telegram to {req.target}.",
        )
    except TelegramConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TelegramRateLimitError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TelegramAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to send reminder.") from exc


@app.post("/api/telegram/send-report")
async def send_report(
    req: SendReportRequest,
    tg: TelegramService = Depends(get_telegram_service),
) -> dict[str, object]:
    try:
        msg_id = await tg.send_report_file(
            session_id=req.session_id,
            filename=req.filename,
            content_base64=req.content_base64,
            caption=req.caption,
        )
        return {"status": "sent", "message_id": msg_id}
    except TelegramConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TelegramRateLimitError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except TelegramAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to upload report.") from exc
