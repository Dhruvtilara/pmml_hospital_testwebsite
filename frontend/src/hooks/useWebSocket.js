import { useEffect, useRef, useCallback, useState } from "react";

const WS_URL = import.meta.env.VITE_WS_URL || "";
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 3000;

export function useWebSocket(onMessage) {
  const ws = useRef(null);
  const retryCount = useRef(0);
  const retryTimer = useRef(null);
  const [connected, setConnected] = useState(false);

  const onMessageRef = useRef(onMessage);
  useEffect(() => {
    onMessageRef.current = onMessage;
  });

  const send = useCallback((data) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(data));
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!WS_URL) return;
    let unmounted = false;

    const openSocket = () => {
      if (unmounted) return;
      try {
        const socket = new WebSocket(WS_URL);
        ws.current = socket;

        socket.onopen = () => {
          if (unmounted) {
            socket.close();
            return;
          }
          retryCount.current = 0;
          setConnected(true);
        };

        socket.onmessage = (e) => {
          try {
            const msg = JSON.parse(e.data);
            onMessageRef.current(msg);
          } catch {
            // Ignore malformed messages
          }
        };

        socket.onerror = () => {
          // Handled in onclose
        };

        socket.onclose = () => {
          setConnected(false);
          ws.current = null;

          if (!unmounted && retryCount.current < MAX_RETRIES) {
            retryCount.current += 1;
            retryTimer.current = setTimeout(openSocket, RETRY_DELAY_MS);
          }
        };
      } catch {
        // Graceful degradation when WS is unavailable
      }
    };

    openSocket();

    return () => {
      unmounted = true;
      clearTimeout(retryTimer.current);
      if (ws.current) {
        ws.current.close();
        ws.current = null;
      }
    };
  }, []);

  return { send, connected };
}
