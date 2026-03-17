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
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const ws = new WebSocket(`${protocol}//${host}/ws/projects/${projectId}`);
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
