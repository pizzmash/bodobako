import { UserRoundPlus } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "../ui/Avatar";
import { Spinner } from "../ui/Spinner";

export interface Friend {
  uid: string;
  displayName: string;
  friendCode: string;
  photoURL: string;
}

export interface Follower extends Friend {
  isFollowing: boolean;
}

interface Props<T extends Friend> {
  loading: boolean;
  items: T[];
  emptyTitle: string;
  emptySubTitle: string;
  renderActions: (friend: T) => ReactNode;
}

export function FriendsList<T extends Friend>({ loading, items, emptyTitle, emptySubTitle, renderActions }: Props<T>) {
  if (loading) {
    return (
      <div className="bb-note flex items-center gap-3 py-6">
        <Spinner size={18} />読み込み中…
      </div>
    );
  }
  if (!items.length) {
    return (
      <div className="py-10 text-center">
        <UserRoundPlus size={32} aria-hidden className="bb-muted mx-auto mb-3" />
        <p className="font-semibold">{emptyTitle}</p>
        <p className="bb-note mt-2">{emptySubTitle}</p>
      </div>
    );
  }
  return (
    <ul aria-label="フレンド一覧">
      {items.map((friend) => (
        <li key={friend.uid} className="bb-friend">
          <Avatar variant="account" photoURL={friend.photoURL} displayName={friend.displayName} size={36} />
          <div className="min-w-0 flex-1 basis-24">
            <span className="block text-sm font-semibold">{friend.displayName}</span>
            <span className="bb-muted text-xs tracking-wider">
              {friend.friendCode.slice(0, 4)}-{friend.friendCode.slice(4)}
            </span>
          </div>
          {renderActions(friend)}
        </li>
      ))}
    </ul>
  );
}
