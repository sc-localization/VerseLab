import { useState, useEffect, useRef, useCallback } from 'react';
import { authStore } from '../store/authStore';

interface PresenceUser {
  id: number;
  name: string;
  task_id: number | null;
}

interface PresenceState {
  users: PresenceUser[];
  connected: boolean;
}

interface PresenceMessage {
  type: string;
  users?: PresenceUser[];
}

export function usePresence(projectId: string | undefined): PresenceState & {
  sendEditing: (taskId: number) => void;
  sendSubmitted: (taskId: number) => void;
} {
  const [users, setUsers] = useState<PresenceUser[]>([]);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!projectId || !authStore.user) return;

    const currentUser = authStore.user;

    // Use VITE_WS_URL if set, otherwise construct from current location
    let wsUrl = import.meta.env.VITE_WS_URL as string | undefined;
    if (!wsUrl) {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      wsUrl = `${protocol}//${host}/ws/projects/${projectId}`;
    } else {
      // If VITE_WS_URL is set, ensure it includes the project path
      wsUrl = wsUrl.endsWith('/') ? wsUrl : `${wsUrl}/`;
      wsUrl = `${wsUrl}projects/${projectId}`;
    }

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      ws.send(
        JSON.stringify({
          user: {
            id: currentUser.id,
            name: currentUser.full_name ?? currentUser.email,
          },
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as PresenceMessage;
        if (data.type === 'presence') {
          setUsers(
            (data.users ?? []).filter((u) => u.id !== authStore.user?.id)
          );
        }
      } catch {
        // ignore
      }
    };

    ws.onclose = () => {
      setConnected(false);
    };
    ws.onerror = () => {
      setConnected(false);
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [projectId]);

  const sendEditing = useCallback((taskId: number) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'editing', task_id: taskId }));
    }
  }, []);

  const sendSubmitted = useCallback((taskId: number) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'submitted', task_id: taskId })
      );
    }
  }, []);

  return { users, connected, sendEditing, sendSubmitted };
}
