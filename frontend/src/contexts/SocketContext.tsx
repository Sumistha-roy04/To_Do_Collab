import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { BACKEND_URL } from '../config';

interface SocketContextType {
  socket: Socket | null;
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
  const { token } = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!token) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocket(null);
      return;
    }

    const socketUrl = BACKEND_URL || 'http://localhost:5001';
    const newSocket = io(socketUrl, { transports: ['websocket', 'polling'] });
    socketRef.current = newSocket;

    newSocket.on('connect', () => {
      newSocket.emit('authenticate', token);
      setSocket(newSocket);
    });

    newSocket.on('presence-update', ({ userId, online }: { userId: string; online: boolean }) => {
      setOnlineUsers(prev => {
        const next = new Set(prev);
        if (online) next.add(userId); else next.delete(userId);
        return next;
      });
    });

    newSocket.on('workspace-presence', ({ onlineUsers: uids }: { workspaceId: string; onlineUsers: string[] }) => {
      setOnlineUsers(prev => {
        const next = new Set(prev);
        uids.forEach(uid => next.add(uid));
        return next;
      });
    });

    return () => {
      newSocket.disconnect();
      setSocket(null);
    };
  }, [token]);

  const joinWorkspace = useCallback((wsId: string) => {
    socketRef.current?.emit('join-workspace', wsId);
  }, []);

  const leaveWorkspace = useCallback((wsId: string) => {
    socketRef.current?.emit('leave-workspace', wsId);
  }, []);

  return (
    <SocketContext.Provider value={{ socket, onlineUsers, joinWorkspace, leaveWorkspace }}>
      {children}
    </SocketContext.Provider>
  );
};
