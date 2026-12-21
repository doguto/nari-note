'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ErrorMessage, LoadingSpinner } from '@/components/ui';
import { DeleteConfirmModal } from '@/components/molecules';
import { BoardEditorDialog } from '@/components/organisms';
import { parseBOD } from '@/lib/kif-player';
import type { PieceOwner } from '@/lib/kif-player';
import { useCreatePlaybook, useDeletePlaybook, useGetMyPlaybooks } from '@/lib/api';
import type { PlaybookSummaryDto } from '@/lib/api/types';
import { PageWithoutSidebar } from '@/features/global/organisms';
import { MyPlaybooksTemplate } from '../templates';
import { boardToSfen } from '../utils/sfen';

export function MyPlaybooksPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [rootBod, setRootBod] = useState<string | null>(null);
  const [rootTurn, setRootTurn] = useState<PieceOwner>('sente');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [pendingDelete, setPendingDelete] = useState<PlaybookSummaryDto | null>(null);

  const { data, isLoading, error, refetch } = useGetMyPlaybooks();
  const createPlaybook = useCreatePlaybook({
    onSuccess: (res) => router.push(`/playbooks/${res.id}`),
    onError: () => setErrorMessage('定跡を作成できませんでした。開始局面の玉の配置や手番を確認してください。'),
  });
  const deletePlaybook = useDeletePlaybook({
    onSuccess: () => setPendingDelete(null),
    onError: () => setErrorMessage('定跡を削除できませんでした。'),
  });

  if (isLoading) return <LoadingSpinner text="定跡を読み込み中..." />;
  if (error) return <ErrorMessage message="定跡の取得に失敗しました" onRetry={refetch} />;

  return (
    <PageWithoutSidebar>
      <MyPlaybooksTemplate
        playbooks={data?.playbooks ?? []}
        name={name}
        rootBod={rootBod}
        rootTurn={rootTurn}
        isCreating={createPlaybook.isPending}
        errorMessage={errorMessage}
        onNameChange={setName}
        onEditRoot={() => setIsEditorOpen(true)}
        onResetRoot={() => setRootBod(null)}
        onRootTurnChange={setRootTurn}
        onCreate={() => {
          setErrorMessage(undefined);
          const parsed = rootBod ? parseBOD(rootBod) : null;
          createPlaybook.mutate({
            name: name.trim(),
            rootSfen: parsed ? boardToSfen(parsed.board, parsed.captured, rootTurn) : undefined,
          });
        }}
        onDelete={setPendingDelete}
      />
      <BoardEditorDialog
        open={isEditorOpen}
        onOpenChange={setIsEditorOpen}
        initialBod={rootBod ?? undefined}
        confirmLabel="この局面から始める"
        onConfirm={setRootBod}
      />
      <DeleteConfirmModal
        open={pendingDelete !== null}
        title="定跡を削除しますか？"
        description={`「${pendingDelete?.name ?? ''}」の局面・手順・研究メモをすべて削除します。この操作は取り消せません。`}
        isPending={deletePlaybook.isPending}
        onConfirm={() => pendingDelete && deletePlaybook.mutate({ id: pendingDelete.id })}
        onCancel={() => setPendingDelete(null)}
      />
    </PageWithoutSidebar>
  );
}
