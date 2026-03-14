from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict, Set
import json

router = APIRouter()


class ConnectionManager:
    """Manages WebSocket connections per project for real-time activity indicators."""

    def __init__(self):
        # project_id -> set of (websocket, user_info)
        self.active: Dict[int, Dict[WebSocket, dict]] = {}

    async def connect(self, ws: WebSocket, project_id: int, user_info: dict):
        await ws.accept()
        if project_id not in self.active:
            self.active[project_id] = {}
        self.active[project_id][ws] = user_info
        await self.broadcast_presence(project_id)

    def disconnect(self, ws: WebSocket, project_id: int):
        if project_id in self.active:
            self.active[project_id].pop(ws, None)
            if not self.active[project_id]:
                del self.active[project_id]

    async def broadcast_presence(self, project_id: int):
        if project_id not in self.active:
            return
        users = [info for info in self.active[project_id].values()]
        message = json.dumps({"type": "presence", "users": users})
        dead = []
        for ws in self.active[project_id]:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.active[project_id].pop(ws, None)

    async def broadcast_activity(self, project_id: int, activity: dict):
        if project_id not in self.active:
            return
        message = json.dumps({"type": "activity", **activity})
        dead = []
        for ws in self.active[project_id]:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.active[project_id].pop(ws, None)


manager = ConnectionManager()


@router.websocket("/ws/projects/{project_id}")
async def websocket_endpoint(ws: WebSocket, project_id: int):
    # Accept first, then get user info from first message
    await ws.accept()

    try:
        # Expect initial auth message: {"token": "...", "user": {"id": 1, "name": "Alice"}}
        init_data = await ws.receive_text()
        init = json.loads(init_data)
        user_info = init.get("user", {"id": 0, "name": "Anonymous"})
        user_info["task_id"] = None

        if project_id not in manager.active:
            manager.active[project_id] = {}
        manager.active[project_id][ws] = user_info
        await manager.broadcast_presence(project_id)

        while True:
            data = await ws.receive_text()
            msg = json.loads(data)

            if msg.get("type") == "editing":
                user_info["task_id"] = msg.get("task_id")
                manager.active[project_id][ws] = user_info
                await manager.broadcast_activity(project_id, {
                    "user": user_info,
                    "action": "editing",
                    "task_id": msg.get("task_id"),
                })

            elif msg.get("type") == "submitted":
                await manager.broadcast_activity(project_id, {
                    "user": user_info,
                    "action": "submitted",
                    "task_id": msg.get("task_id"),
                })

    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        manager.disconnect(ws, project_id)
        await manager.broadcast_presence(project_id)
