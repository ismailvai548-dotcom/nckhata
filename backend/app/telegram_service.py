"""Telethon MTProto service for Telegram phone login and Vault storage."""

import base64
import binascii
import io
import json
import os
import re
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from telethon import TelegramClient
from telethon.errors import (
    FloodWaitError,
    PasswordHashInvalidError,
    PhoneCodeExpiredError,
    PhoneCodeInvalidError,
    PhoneNumberInvalidError,
    SessionPasswordNeededError,
)
from telethon.tl.functions.channels import CreateChannelRequest
from telethon.tl.types import Channel

from .models import TelegramUserInfo

VAULT_CHANNEL_TITLE = "HisabKhata Cloud Vault"
VAULT_CHANNEL_ABOUT = "Encrypted/JSON cloud backup vault for Dokan HisabKhata app."
BACKUP_FILENAME = "hisab_khata_backup.json"
SESSION_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,128}$")
MAX_REPORT_BYTES = 10 * 1024 * 1024


class TelegramConfigError(RuntimeError):
    """Raised when Telegram API credentials are missing or invalid."""


class TelegramAuthError(RuntimeError):
    """Raised when Telegram authentication fails."""


class TelegramRateLimitError(RuntimeError):
    """Raised when Telegram asks the client to wait before retrying."""


def _sanitize_phone(phone: str) -> str:
    cleaned = re.sub(r"[\s\-()]", "", phone.strip())
    if not cleaned.startswith("+"):
        # Default to Bangladesh country code if local 01... format is passed.
        if cleaned.startswith("01") and len(cleaned) == 11:
            cleaned = "+88" + cleaned
        else:
            cleaned = "+" + cleaned
    return cleaned


class TelegramService:
    """Manages Telethon client sessions, Vault channels, and sync operations."""

    def __init__(self, sessions_dir: Optional[str] = None) -> None:
        base_dir = Path(sessions_dir or os.getenv("SESSIONS_DIR", "./sessions")).resolve()
        base_dir.mkdir(parents=True, exist_ok=True)
        self.sessions_dir = base_dir
        self._clients: dict[str, TelegramClient] = {}
        self._pending_2fa: set[str] = set()

    def _validate_session_id(self, session_id: str) -> str:
        sid = str(session_id or "").strip()
        if not SESSION_ID_RE.fullmatch(sid):
            raise TelegramAuthError("Invalid session identifier.")
        return sid

    def _resolve_credentials(
        self, api_id: Optional[int] = None, api_hash: Optional[str] = None
    ) -> tuple[int, str]:
        resolved_id = api_id or int(os.getenv("TELEGRAM_API_ID", "0") or "0")
        resolved_hash = api_hash or os.getenv("TELEGRAM_API_HASH", "")
        if not resolved_id or not resolved_hash or resolved_hash == "your_telegram_api_hash_here":
            raise TelegramConfigError(
                "TELEGRAM_API_ID and TELEGRAM_API_HASH are required. "
                "Create them at https://my.telegram.org/apps and set them in backend/.env "
                "or pass them from the app settings."
            )
        return resolved_id, resolved_hash

    def _session_path(self, session_id: str) -> str:
        sid = self._validate_session_id(session_id)
        candidate = (self.sessions_dir / f"{sid}.session").resolve()
        if candidate.parent != self.sessions_dir:
            raise TelegramAuthError("Invalid session path.")
        return str(candidate)

    async def _cleanup_failed_session(self, session_id: str) -> None:
        self._pending_2fa.discard(session_id)
        client = self._clients.pop(session_id, None)
        if client is not None:
            try:
                await client.disconnect()
            except Exception:
                pass
        try:
            session_file = Path(self._session_path(session_id))
            session_file.unlink(missing_ok=True)
        except Exception:
            pass

    async def _get_client(
        self,
        session_id: str,
        api_id: Optional[int] = None,
        api_hash: Optional[str] = None,
    ) -> TelegramClient:
        sid = self._validate_session_id(session_id)
        if sid in self._clients:
            client = self._clients[sid]
            if not client.is_connected():
                await client.connect()
            return client

        resolved_id, resolved_hash = self._resolve_credentials(api_id, api_hash)
        client = TelegramClient(self._session_path(sid), resolved_id, resolved_hash)
        await client.connect()
        self._clients[sid] = client
        return client

    async def send_code(
        self,
        phone: str,
        api_id: Optional[int] = None,
        api_hash: Optional[str] = None,
    ) -> tuple[str, str]:
        normalized_phone = _sanitize_phone(phone)
        session_id = secrets.token_urlsafe(32)
        client = await self._get_client(session_id, api_id, api_hash)
        try:
            sent = await client.send_code_request(normalized_phone)
        except PhoneNumberInvalidError as exc:
            await self._cleanup_failed_session(session_id)
            raise TelegramAuthError("Invalid Telegram phone number format.") from exc
        except FloodWaitError as exc:
            await self._cleanup_failed_session(session_id)
            raise TelegramRateLimitError(f"Too many attempts. Retry in {exc.seconds}s.") from exc
        except Exception:
            await self._cleanup_failed_session(session_id)
            raise
        return session_id, sent.phone_code_hash

    async def verify_code(
        self,
        session_id: str,
        phone: str,
        code: str,
        phone_code_hash: str,
        password: Optional[str] = None,
        api_id: Optional[int] = None,
        api_hash: Optional[str] = None,
    ) -> tuple[bool, Optional[TelegramUserInfo]]:
        sid = self._validate_session_id(session_id)
        normalized_phone = _sanitize_phone(phone)
        client = await self._get_client(sid, api_id, api_hash)

        try:
            if sid in self._pending_2fa and password:
                await client.sign_in(password=password)
                self._pending_2fa.discard(sid)
            else:
                try:
                    await client.sign_in(
                        phone=normalized_phone,
                        code=code.strip(),
                        phone_code_hash=phone_code_hash,
                    )
                except SessionPasswordNeededError:
                    self._pending_2fa.add(sid)
                    if not password:
                        return True, None
                    await client.sign_in(password=password)
                    self._pending_2fa.discard(sid)
        except PhoneCodeInvalidError as exc:
            raise TelegramAuthError("The verification code is incorrect.") from exc
        except PhoneCodeExpiredError as exc:
            raise TelegramAuthError("The verification code has expired. Request a new code.") from exc
        except PasswordHashInvalidError as exc:
            raise TelegramAuthError("Two-step verification password is incorrect.") from exc
        except FloodWaitError as exc:
            raise TelegramRateLimitError(f"Too many attempts. Retry in {exc.seconds}s.") from exc

        me = await client.get_me()
        vault_entity = await self._get_or_create_vault_channel(client)
        vault_id = getattr(vault_entity, "id", None)
        user_info = TelegramUserInfo(
            id=me.id,
            first_name=me.first_name or "User",
            last_name=me.last_name,
            username=me.username,
            phone=me.phone or normalized_phone,
            vault_channel_id=vault_id,
            vault_channel_title=VAULT_CHANNEL_TITLE,
        )
        return False, user_info

    async def _get_or_create_vault_channel(self, client: TelegramClient) -> Any:
        """Find existing private HisabKhata Cloud Vault channel or create one."""
        async for dialog in client.iter_dialogs():
            entity = dialog.entity
            if isinstance(entity, Channel) and dialog.title == VAULT_CHANNEL_TITLE and getattr(entity, "creator", False):
                return entity

        try:
            result = await client(
                CreateChannelRequest(
                    title=VAULT_CHANNEL_TITLE,
                    about=VAULT_CHANNEL_ABOUT,
                    megagroup=False,
                )
            )
            return result.chats[0]
        except Exception:
            # Fallback to Saved Messages if channel creation is restricted.
            return "me"

    async def _require_authorized_client(self, session_id: str) -> TelegramClient:
        sid = self._validate_session_id(session_id)
        session_file = Path(self._session_path(sid))
        if sid not in self._clients and not session_file.exists():
            raise TelegramAuthError("Telegram session is not authorized. Please login again.")
        client = await self._get_client(sid)
        if not await client.is_user_authorized():
            raise TelegramAuthError("Telegram session is not authorized. Please login again.")
        return client

    async def sync_push(
        self,
        session_id: str,
        ledger_data: dict[str, Any],
        summary_text: Optional[str] = None,
    ) -> tuple[int, str, str]:
        client = await self._require_authorized_client(session_id)
        vault = await self._get_or_create_vault_channel(client)
        synced_at = datetime.now(timezone.utc).isoformat()

        payload = {
            "app": "hisab_khata",
            "version": 1,
            "synced_at": synced_at,
            "data": ledger_data,
        }
        raw_bytes = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        file_obj = io.BytesIO(raw_bytes)
        file_obj.name = BACKUP_FILENAME

        caption = summary_text or f"HisabKhata Backup • {synced_at}"
        msg = await client.send_file(vault, file=file_obj, caption=caption)
        vault_title = VAULT_CHANNEL_TITLE if vault != "me" else "Saved Messages"
        return msg.id, synced_at, vault_title

    async def sync_pull(self, session_id: str) -> tuple[bool, Optional[str], Optional[dict[str, Any]]]:
        client = await self._require_authorized_client(session_id)
        vault = await self._get_or_create_vault_channel(client)

        async for msg in client.iter_messages(vault, limit=30):
            if msg.file and msg.file.name == BACKUP_FILENAME:
                raw_bytes = await msg.download_media(file=bytes)
                if not raw_bytes:
                    continue
                parsed = json.loads(raw_bytes.decode("utf-8"))
                return True, parsed.get("synced_at"), parsed.get("data")

        return False, None, None

    async def send_reminder(self, session_id: str, target: str, message: str) -> None:
        client = await self._require_authorized_client(session_id)
        dest: Any = "me" if target.strip().lower() == "me" else target.strip()
        if isinstance(dest, str) and dest != "me" and not dest.startswith("@"):
            dest = _sanitize_phone(dest)
        await client.send_message(dest, message)

    async def send_report_file(
        self,
        session_id: str,
        filename: str,
        content_base64: str,
        caption: Optional[str] = None,
    ) -> int:
        client = await self._require_authorized_client(session_id)
        if not content_base64 or len(content_base64) > (MAX_REPORT_BYTES * 2):
            raise TelegramAuthError("Invalid or oversized report attachment.")
        try:
            raw_bytes = base64.b64decode(content_base64, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise TelegramAuthError("Invalid base64 report payload.") from exc
        if len(raw_bytes) > MAX_REPORT_BYTES:
            raise TelegramAuthError("Report attachment exceeds 10 MB limit.")

        safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", str(filename or "")).lstrip(".") or "report.csv"
        vault = await self._get_or_create_vault_channel(client)
        file_obj = io.BytesIO(raw_bytes)
        file_obj.name = safe_name
        msg = await client.send_file(vault, file=file_obj, caption=caption or safe_name)
        return msg.id

    async def logout(self, session_id: str) -> None:
        sid = self._validate_session_id(session_id)
        self._pending_2fa.discard(sid)
        if sid in self._clients:
            client = self._clients.pop(sid)
            try:
                if await client.is_user_authorized():
                    await client.log_out()
            finally:
                await client.disconnect()
        session_file = Path(self._session_path(sid))
        if session_file.exists():
            session_file.unlink(missing_ok=True)

    async def close_all(self) -> None:
        clients = list(self._clients.values())
        self._clients.clear()
        self._pending_2fa.clear()
        for client in clients:
            try:
                await client.disconnect()
            except Exception:
                pass
