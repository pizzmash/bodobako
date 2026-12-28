import { X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Z } from "../styles/tokens";
import { SidebarAccountTab } from "./Sidebar/SidebarAccountTab";
import { SidebarFriendsTab } from "./Sidebar/SidebarFriendsTab";
import { useFriendsData } from "./Sidebar/hooks/useFriendsData";
import { Action } from "./ui/Action";
import { GoogleSignIn } from "./ui/GoogleSignIn";
import { Modal } from "./ui/Modal";
import { Spinner } from "./ui/Spinner";
import { Tabs } from "./ui/Tabs";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar(props: SidebarProps) {
  const { firebaseUser } = useAuth();
  // アカウントが変わったらフレンド一覧と入力途中のコードを引き継がない。
  return <AccountDrawer key={firebaseUser?.uid} {...props} />;
}

function AccountDrawer({ isOpen, onClose }: SidebarProps) {
  const { firebaseUser, idToken, isAuthLoading, isProfileLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<"account" | "friends">("account");
  const friendsData = useFriendsData(idToken);

  if (!isOpen) return null;

  return (
    <Modal title="アカウントメニュー" className="bb-drawer" onClose={onClose}>
      <div className="bb-modal-head" style={{ zIndex: Z.header }}>
        <h2>マイページ</h2>
        <Action kind="icon" onClick={onClose} aria-label="メニューを閉じる"><X size={18} /></Action>
      </div>
      {isAuthLoading || isProfileLoading ? (
        <div className="bb-note flex items-center justify-center gap-3 py-10">
          <Spinner size={22} />読み込み中…
        </div>
      ) : !firebaseUser ? (
        <div className="bb-divider text-center">
          <img src="/lobby/table-alpha.webp" width={1120} height={560} alt="" className="mx-auto mb-6 mt-12 w-3/4" />
          <p className="bb-note mx-auto mb-6 max-w-[20em]">
            <span className="inline-block">サインインすると、プロフィールの編集や</span>
            <span className="inline-block">フレンドの招待ができます。</span>
          </p>
          <GoogleSignIn />
        </div>
      ) : (
        <Tabs
          label="マイページ"
          value={activeTab}
          onSelect={setActiveTab}
          items={[
            { id: "account", label: "アカウント" },
            { id: "friends", label: "フレンド", count: friendsData.mutualFriends.length },
          ]}
        >
          {activeTab === "account"
            ? <SidebarAccountTab />
            : <SidebarFriendsTab isActive friendsData={friendsData} />}
        </Tabs>
      )}
    </Modal>
  );
}
