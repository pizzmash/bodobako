import { Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { FRIEND_CODE_INPUT_MAX_LENGTH } from "../../lib/constants";
import { Action } from "../ui/Action";
import { CopyButton } from "../ui/CopyButton";
import { Spinner } from "../ui/Spinner";
import { Tabs } from "../ui/Tabs";
import { FriendsList } from "./FriendsList";
import type { FriendsDataHandle } from "./hooks/useFriendsData";

interface SidebarFriendsTabProps {
  isActive: boolean;
  friendsData: FriendsDataHandle;
}

export function SidebarFriendsTab({ isActive, friendsData }: SidebarFriendsTabProps) {
  const { firebaseUser, idToken, friendCode } = useAuth();
  const [friendsSubTab, setFriendsSubTab] = useState<"mutual" | "outgoing" | "incoming">("mutual");
  const {
    followingLoading, followersLoading, mutualFriends, outgoingRequests, incomingRequests,
    addCode, setAddCode, isAdding, addError, setAddError, addSuccess, actionError, setActionError,
    removingUid, cancelingUid, approvingUid, rejectingUid, loadFollowing, loadFollowers, clearData,
    handleAddFriend, handleRemove, handleCancelRequest, handleApproveRequest, handleRejectRequest,
  } = friendsData;

  useEffect(() => {
    if (isActive && firebaseUser && idToken) {
      void loadFollowing();
      void loadFollowers();
    }
  }, [isActive, firebaseUser, idToken, loadFollowing, loadFollowers]);

  useEffect(() => {
    if (!firebaseUser) clearData();
  }, [firebaseUser, clearData]);

  return (
    <div className="pt-5">
      {friendCode && (
        <section className="mb-6">
          <h3 className="bb-label">フレンドコード</h3>
          <div className="bb-code-row">
            <span className="bb-code select-all text-xl" aria-label={`フレンドコード: ${friendCode}`}>
              {friendCode.slice(0, 4)}-{friendCode.slice(4)}
            </span>
            <CopyButton text={friendCode} label="フレンドコードをコピー" />
          </div>
        </section>
      )}

      <div className="bb-divider mb-6 pt-5">
        <label className="bb-label" htmlFor="friend-code">フレンド申請</label>
        <form onSubmit={(e) => {
          e.preventDefault();
          if (!isAdding && addCode.trim()) void handleAddFriend();
        }}>
          <input
            id="friend-code"
            className="bb-input uppercase"
            value={addCode}
            onChange={(e) => {
              setAddCode(e.target.value);
              setAddError(null);
            }}
            placeholder="ABCD-EFGH"
            maxLength={FRIEND_CODE_INPUT_MAX_LENGTH}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            type="text"
            aria-label="追加するフレンドのコード"
          />
          <Action type="submit" small disabled={isAdding || !addCode.trim()} aria-busy={isAdding}>
            {isAdding ? "申請中…" : "申請"}
          </Action>
        </form>
        {addError && <p className="bb-error mt-2" role="alert">{addError}</p>}
        {addSuccess && <p className="bb-saved mt-2" role="status">{addSuccess} に申請しました</p>}
      </div>

      {actionError && (
        <div className="bb-error flex items-center justify-between gap-2" role="alert">
          <span>{actionError}</span>
          <Action kind="icon" onClick={() => setActionError(null)} aria-label="エラーを閉じる">
            <X size={18} />
          </Action>
        </div>
      )}

      <Tabs
        label="フレンド管理"
        value={friendsSubTab}
        onSelect={setFriendsSubTab}
        items={[
          { id: "mutual", label: "フレンド", count: mutualFriends.length },
          { id: "outgoing", label: "申請中", count: outgoingRequests.length },
          { id: "incoming", label: "承認待ち", count: incomingRequests.length },
        ]}
      >
        {friendsSubTab === "mutual" && (
          <FriendsList
            loading={followersLoading}
            items={mutualFriends}
            emptyTitle="まだフレンドがいません"
            emptySubTitle="申請を承認するとフレンドになります"
            renderActions={(f) => (
              <Action
                kind="icon"
                onClick={() => void handleRemove(f.uid)}
                disabled={removingUid === f.uid}
                aria-label={`${f.displayName} をフレンド削除`}
                title="フレンド削除"
              >
                {removingUid === f.uid ? <Spinner size={16} /> : <Trash2 size={17} />}
              </Action>
            )}
          />
        )}
        {friendsSubTab === "outgoing" && (
          <FriendsList
            loading={followingLoading || followersLoading}
            items={outgoingRequests}
            emptyTitle="申請中のユーザーはいません"
            emptySubTitle="フレンドコードで申請できます"
            renderActions={(f) => (
              <Action
                kind="text"
                small
                onClick={() => void handleCancelRequest(f.uid)}
                disabled={cancelingUid === f.uid}
                aria-label={`${f.displayName} への申請を取り下げ`}
              >
                {cancelingUid === f.uid ? "処理中…" : "取り下げ"}
              </Action>
            )}
          />
        )}
        {friendsSubTab === "incoming" && (
          <FriendsList
            loading={followersLoading}
            items={incomingRequests}
            emptyTitle="承認待ちの申請はありません"
            emptySubTitle="申請が届くとここに表示されます"
            renderActions={(f) => (
              <div className="ml-auto flex gap-2">
                <Action
                  small
                  onClick={() => void handleApproveRequest(f)}
                  disabled={approvingUid === f.uid}
                  aria-label={`${f.displayName} の申請を承認`}
                >
                  {approvingUid === f.uid ? "承認中…" : "承認"}
                </Action>
                <Action
                  kind="icon"
                  onClick={() => void handleRejectRequest(f.uid)}
                  disabled={rejectingUid === f.uid}
                  aria-label={`${f.displayName} の申請を拒否`}
                  title="申請を拒否"
                >
                  {rejectingUid === f.uid ? <Spinner size={16} /> : <X size={18} />}
                </Action>
              </div>
            )}
          />
        )}
      </Tabs>
    </div>
  );
}
