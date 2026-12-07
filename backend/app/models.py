"""Pydantic request/response models for HisabKhata Telegram Sync Backend."""

from typing import Any, Optional
from pydantic import BaseModel, Field


class SendCodeRequest(BaseModel):
    phone: str = Field(..., description="Phone number in E.164 format, e.g. +88017XXXXXXXX")
    api_id: Optional[int] = Field(None, description="Optional override for Telegram API ID")
    api_hash: Optional[str] = Field(None, description="Optional override for Telegram API Hash")


class SendCodeResponse(BaseModel):
    session_id: str
    phone_code_hash: str
    message: str


class VerifyCodeRequest(BaseModel):
    session_id: str
    phone: str
    code: str
    phone_code_hash: str
    password: Optional[str] = Field(None, description="Telegram 2FA cloud password if enabled")
    api_id: Optional[int] = None
    api_hash: Optional[str] = None


class TelegramUserInfo(BaseModel):
    id: int
    first_name: str
    last_name: Optional[str] = None
    username: Optional[str] = None
    phone: str
    vault_channel_id: Optional[int] = None
    vault_channel_title: str = "HisabKhata Cloud Vault"


class VerifyCodeResponse(BaseModel):
    status: str
    requires_2fa: bool = False
    session_id: str
    user: Optional[TelegramUserInfo] = None
    message: str


class SyncPushRequest(BaseModel):
    session_id: str
    ledger_data: dict[str, Any]
    summary_text: Optional[str] = None


class SyncPushResponse(BaseModel):
    status: str
    message_id: Optional[int] = None
    synced_at: str
    vault_title: str


class SyncPullResponse(BaseModel):
    status: str
    found: bool
    synced_at: Optional[str] = None
    ledger_data: Optional[dict[str, Any]] = None
    message: str


class SendReminderRequest(BaseModel):
    session_id: str
    target: str = Field(..., description="Customer phone (+880...), @username, or 'me'")
    message: str


class SendReminderResponse(BaseModel):
    status: str
    message: str


class SendReportRequest(BaseModel):
    session_id: str
    filename: str
    content_base64: str
    caption: Optional[str] = None
