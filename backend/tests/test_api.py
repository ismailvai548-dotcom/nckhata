"""Unit and API tests for NC Khata Backend."""

import asyncio
import base64
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import app.main as main_mod
from app.main import app, get_telegram_service
from app.models import TelegramUserInfo
from app.telegram_service import TelegramAuthError, TelegramService, _sanitize_phone


class FakeTelegramService:
    """In-memory mock of TelegramService for API contract verification."""

    def __init__(self) -> None:
        self.last_pushed = None
        self.last_reminder = None
        self.last_report = None
        self.logged_out_sessions = []

    async def send_code(self, phone: str, api_id=None, api_hash=None):
        return "sess_12345678", "hash_abc"

    async def verify_code(
        self,
        session_id: str,
        phone: str,
        code: str,
        phone_code_hash: str,
        password=None,
        api_id=None,
        api_hash=None,
    ):
        if code == "2fa" and not password:
            return True, None
        return False, TelegramUserInfo(
            id=999001,
            first_name="Karim",
            last_name="Store",
            username="karimstore",
            phone=_sanitize_phone(phone),
            vault_channel_id=777001,
        )

    async def sync_push(self, session_id: str, ledger_data: dict, summary_text=None):
        self.last_pushed = ledger_data
        return 42, "2026-11-30T12:00:00+00:00", "NC Khata Cloud Vault"

    async def sync_pull(self, session_id: str):
        if self.last_pushed is None:
            return False, None, None
        return True, "2026-11-30T12:00:00+00:00", self.last_pushed

    async def send_reminder(self, session_id: str, target: str, message: str):
        self.last_reminder = (target, message)

    async def send_report_file(self, session_id: str, filename: str, content_base64: str, caption=None):
        self.last_report = (filename, base64.b64decode(content_base64), caption)
        return 88

    async def logout(self, session_id: str):
        self.logged_out_sessions.append(session_id)
        return None


def test_sanitize_phone_bangladesh_local():
    assert _sanitize_phone("01712345678") == "+8801712345678"
    assert _sanitize_phone("+880 1712-345678") == "+8801712345678"


def test_validate_session_id_rejects_traversal_and_short_ids(tmp_path: Path):
    svc = TelegramService(sessions_dir=str(tmp_path))
    assert svc._validate_session_id("valid_session_id_12345") == "valid_session_id_12345"
    for bad in ("", "short", "../victim", "..\\victim", "bad space id", "id.with.dot"):
        with pytest.raises(TelegramAuthError):
            svc._validate_session_id(bad)

    async def _check_missing():
        with pytest.raises(TelegramAuthError):
            await svc._require_authorized_client("unknown_session_12345")

    asyncio.run(_check_missing())
    assert list(tmp_path.glob("*.session")) == []


def test_send_reminder_me_preserves_me_target(tmp_path: Path):
    svc = TelegramService(sessions_dir=str(tmp_path))
    sent_calls = []

    class DummyClient:
        def is_connected(self):
            return True

        async def is_user_authorized(self):
            return True

        async def send_message(self, dest, msg):
            sent_calls.append((dest, msg))

    sid = "sess_reminder_1234"
    svc._clients[sid] = DummyClient()  # type: ignore[assignment]
    asyncio.run(svc.send_reminder(sid, "me", "Test note"))
    asyncio.run(svc.send_reminder(sid, "01712345678", "Due"))
    assert sent_calls == [("me", "Test note"), ("+8801712345678", "Due")]


def test_sw_and_static_cache_headers(tmp_path: Path, monkeypatch):
    fake_dist = tmp_path / "dist"
    fake_dist.mkdir()
    (fake_dist / "index.html").write_text("<html></html>", encoding="utf-8")
    (fake_dist / "sw.js").write_text("const CACHE_NAME='x';", encoding="utf-8")
    (fake_dist / "manifest.webmanifest").write_text("{}", encoding="utf-8")
    monkeypatch.setattr(main_mod, "_VITE_DIST_DIR", fake_dist)

    client = TestClient(app)
    res_index = client.get("/")
    assert res_index.status_code == 200
    assert res_index.headers.get("cache-control") == "no-cache"

    res_sw = client.get("/sw.js")
    assert res_sw.status_code == 200
    assert res_sw.headers.get("cache-control") == "no-cache, no-store, must-revalidate"

    res_manifest = client.get("/manifest.webmanifest")
    assert res_manifest.status_code == 200
    assert res_manifest.headers.get("cache-control") == "no-cache"


def test_health_and_full_telegram_flow():
    fake = FakeTelegramService()
    app.dependency_overrides[get_telegram_service] = lambda: fake
    client = TestClient(app)

    try:
        res = client.get("/health")
        assert res.status_code == 200
        assert res.json()["status"] == "ok"
        assert res.json()["service"] == "nc-khata-backend"

        # 1. Send code
        res = client.post("/api/auth/send-code", json={"phone": "01712345678"})
        assert res.status_code == 200
        data = res.json()
        assert data["session_id"] == "sess_12345678"
        assert data["phone_code_hash"] == "hash_abc"

        # 2. Verify code with 2FA required
        res = client.post(
            "/api/auth/verify-code",
            json={
                "session_id": "sess_12345678",
                "phone": "01712345678",
                "code": "2fa",
                "phone_code_hash": "hash_abc",
            },
        )
        assert res.status_code == 200
        assert res.json()["requires_2fa"] is True

        # 3. Verify code complete
        res = client.post(
            "/api/auth/verify-code",
            json={
                "session_id": "sess_12345678",
                "phone": "01712345678",
                "code": "12345",
                "phone_code_hash": "hash_abc",
            },
        )
        assert res.status_code == 200
        verify_json = res.json()
        assert verify_json["status"] == "authenticated"
        assert verify_json["user"]["phone"] == "+8801712345678"

        # 4. Sync pull empty
        res = client.get("/api/sync/pull", params={"session_id": "sess_12345678"})
        assert res.status_code == 200
        assert res.json()["found"] is False

        # 5. Sync push & pull round-trip
        ledger = {"transactions": [{"id": "t1", "amount": 500}], "customers": []}
        res = client.post(
            "/api/sync/push",
            json={"session_id": "sess_12345678", "ledger_data": ledger, "summary_text": "Daily backup"},
        )
        assert res.status_code == 200
        assert res.json()["message_id"] == 42

        res = client.get("/api/sync/pull", params={"session_id": "sess_12345678"})
        assert res.status_code == 200
        assert res.json()["found"] is True
        assert res.json()["ledger_data"]["transactions"][0]["amount"] == 500

        # 6. Send reminder & report
        res = client.post(
            "/api/telegram/send-reminder",
            json={"session_id": "sess_12345678", "target": "+8801811223344", "message": "Baki reminder: 500 BDT"},
        )
        assert res.status_code == 200
        assert fake.last_reminder == ("+8801811223344", "Baki reminder: 500 BDT")

        payload_b64 = base64.b64encode(b"col1,col2\n1,2\n").decode("ascii")
        res = client.post(
            "/api/telegram/send-report",
            json={"session_id": "sess_12345678", "filename": "report.csv", "content_base64": payload_b64},
        )
        assert res.status_code == 200
        assert res.json()["message_id"] == 88

        # 7. Logout
        res = client.post("/api/auth/logout", params={"session_id": "sess_12345678"})
        assert res.status_code == 200
        assert res.json()["status"] == "logged_out"
        assert "sess_12345678" in fake.logged_out_sessions
    finally:
        app.dependency_overrides.clear()
