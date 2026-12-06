// Live updates: one Socket.io connection per logged-in tab, through the gateway.
// Pages subscribe to events with useSocketEvent(name, handler).
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../auth/AuthContext';

const SocketContext = createContext({ socket: null, connected: false });

export function SocketProvider({ children }) {
  const { token, user } = useAuth();
  const [state, setState] = useState({ socket: null, connected: false });

  useEffect(() => {
    if (!token || !user) return undefined;
    const socket = io(window.location.origin, { path: '/socket.io', query: { token }, transports: ['websocket'] });
    setState({ socket, connected: false });
    socket.on('connect', () => setState({ socket, connected: true }));
    socket.on('disconnect', () => setState({ socket, connected: false }));
    return () => { socket.close(); setState({ socket: null, connected: false }); };
  }, [token, user]);

  return <SocketContext.Provider value={state}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}

export function useSocketEvent(event, handler) {
  const { socket } = useSocket();
  const saved = useRef(handler);
  saved.current = handler;
  useEffect(() => {
    if (!socket) return undefined;
    const fn = (payload) => saved.current(payload);
    socket.on(event, fn);
    return () => socket.off(event, fn);
  }, [socket, event]);
}
