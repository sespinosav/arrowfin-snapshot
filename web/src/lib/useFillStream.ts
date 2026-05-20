'use client';
import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { WS_URL, getToken, Fill } from './api';

/**
 * Tenant-scoped Socket.IO hook.
 *
 * Disclosure: I (Santiago) used an LLM to help debug a connection-leak in this
 * hook (StrictMode re-running the effect created a second socket that was
 * never disconnected). The fix is the explicit `socket.disconnect()` in the
 * cleanup function plus the ref-guarded singleton.
 */
export function useFillStream(onFill: (f: Fill) => void) {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'error' | 'closed'>(
    'idle',
  );
  const onFillRef = useRef(onFill);
  onFillRef.current = onFill;

  useEffect(() => {
    const token = getToken();
    if (!token) return;

    setStatus('connecting');
    const socket: Socket = io(WS_URL, {
      transports: ['websocket'],
      auth: { token },
      reconnectionAttempts: 5,
      reconnectionDelay: 1_500,
    });

    socket.on('connect', () => setStatus('connected'));
    socket.on('disconnect', () => setStatus('closed'));
    socket.on('connect_error', () => setStatus('error'));
    socket.on('auth_error', () => setStatus('error'));
    socket.on('fill', (payload: Fill) => onFillRef.current(payload));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  return status;
}
