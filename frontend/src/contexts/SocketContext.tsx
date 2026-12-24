import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/types';
import { useAuth } from './AuthContext';
import { BACKEND_URL } from '../config';
import { getAccessToken, refreshSession } from '../lib/api';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface SocketContextType {
  socket: AppSocket | null;
  onlineUsers: Set<string>;
  joinWorkspace: (wsId: string) => void;
  leaveWorkspace: (wsId: string) => void;
}

const SocketContext = createContext<SocketContextType | null>(null);

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be inside SocketProvider');
  return ctx;
};

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const socketRef = useRef<AppSocket | null>(null);
  const joinedRooms = useRef(new Set<string>());
  const [socket, setSocket] = useState<AppSocket | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return undefined;

    // `auth` is a function so every (re)connect sends the current access token.
    const s: AppSocket = io(BACKEND_URL || window.location.origin, {
      transports: ['websocket', 'polling'],
      auth: (cb) => cb({ token: getAccessToken() }),
    });
    socketRef.current = s;

    s.on('connect', () => {
      setSocket(s);
      // Rejoin rooms after a reconnect (server restart, network drop, token refresh).
      joinedRooms.current.forEach((id) => s.emit('join-workspace', id));
    });

    s.on('connect_error', async (err) => {
      if (err.message !== 'unauthorized') return; // network errors: socket.io retries on its own
      if (await refreshSession()) s.connect();
    });

    s.on('presence-update', ({ userId: uid, online }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        if (online) next.add(uid); else next.delete(uid);
        return next;
      });
    });

    s.on('workspace-presence', ({ onlineUsers: uids }) => {
      setOnlineUsers((prev) => new Set([...prev, ...uids]));
    });

    return () => {
      s.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [userId]);

  const joinWorkspace = useCallback((wsId: string) => {
    joinedRooms.current.add(wsId);
    socketRef.current?.emit('join-workspace', wsId);
  }, []);

  const leaveWorkspace = useCallback((wsId: string) => {
    joinedRooms.current.delete(wsId);
    socketRef.current?.emit('leave-workspace', wsId);
  }, []);

  return (
    <SocketContext.Provider value={{ socket, onlineUsers, joinWorkspace, leaveWorkspace }}>
      {children}
    </SocketContext.Provider>
  );
};
