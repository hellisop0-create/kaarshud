import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';

const HIDDEN_ROUTES = ['/chats', '/auth', '/login', '/register', '/signup', '/apply-pro'];

export function FloatingChatButton() {
  const { firebaseUser } = useAuth();
  const { unreadMessagesCount } = useMarketplace();
  const location = useLocation();
  const navigate = useNavigate();

  if (!firebaseUser || HIDDEN_ROUTES.includes(location.pathname)) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => navigate('/chats')}
      aria-label={
        unreadMessagesCount > 0
          ? `Open messages (${unreadMessagesCount} unread)`
          : 'Open messages'
      }
      className="fixed bottom-20 right-4 sm:right-6 z-40 w-12 h-12 rounded-full bg-[#2684FF] hover:bg-[#3D92FF] text-white flex items-center justify-center transition-colors cursor-pointer"
    >
      <MessageSquare className="w-5 h-5" />
      {firebaseUser && unreadMessagesCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#08090B] border border-[#36373B] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
          {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
        </span>
      )}
    </button>
  );
}
