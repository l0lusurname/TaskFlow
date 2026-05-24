import { useListBoards, useCreateBoard, useDeleteBoard, getListBoardsQueryKey } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

export default function Boards() {
  const { data: boards, isLoading } = useListBoards();
  const createBoard = useCreateBoard();
  const deleteBoard = useDeleteBoard();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [deletingBoard, setDeletingBoard] = useState<{ id: number; title: string } | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createBoard.mutate({ data: { title, color: "#4f46e5", icon: "KanbanSquare" } }, {
      onSuccess: (newBoard) => {
        setOpen(false);
        queryClient.invalidateQueries({ queryKey: ["/api/boards"] });
        setLocation(`/boards/${newBoard.id}`);
      }
    });
  };

  return (
    <div className="p-6 md:p-10 max-w-6xl mx-auto w-full">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">Boards</h1>
          <p className="text-muted-foreground">Manage your projects</p>
        </div>
        
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-2" /> New Board</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Board</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-1 block">Title</label>
                <Input value={title} onChange={e => setTitle(e.target.value)} autoFocus placeholder="e.g. Q3 Roadmap" />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createBoard.isPending || !title.trim()}>Create</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {isLoading ? (
          [1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-40 rounded-xl" />)
        ) : boards?.map(board => (
          <div key={board.id} className="group relative h-40 border rounded-xl bg-card hover:border-primary transition-all flex flex-col justify-between overflow-hidden">
            <Link href={`/boards/${board.id}`} className="flex-1 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-4 h-4 rounded" style={{ backgroundColor: board.color }} />
                  <h3 className="font-semibold text-lg">{board.title}</h3>
                </div>
                {board.description && (
                  <p className="text-sm text-muted-foreground line-clamp-2">{board.description}</p>
                )}
              </div>
            </Link>
            <button
              onClick={e => { e.preventDefault(); e.stopPropagation(); setDeletingBoard({ id: board.id, title: board.title }); }}
              className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              title="Delete board"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <Dialog open={!!deletingBoard} onOpenChange={open => !open && setDeletingBoard(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete board</DialogTitle>
            <DialogDescription>
              This will permanently delete <strong>{deletingBoard?.title}</strong> and all its columns and tasks. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeletingBoard(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={deleteBoard.isPending}
              onClick={() => {
                if (!deletingBoard) return;
                deleteBoard.mutate({ id: deletingBoard.id }, {
                  onSuccess: () => {
                    setDeletingBoard(null);
                    queryClient.invalidateQueries({ queryKey: getListBoardsQueryKey() });
                  }
                });
              }}
            >
              {deleteBoard.isPending ? "Deleting..." : "Delete board"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
