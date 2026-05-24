import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useListBoards } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { KanbanSquare, Settings, CheckSquare, LayoutDashboard } from "lucide-react";

export function CommandPalette({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const [, setLocation] = useLocation();
  const { data: boards } = useListBoards();

  const runCommand = (command: () => void) => {
    onOpenChange(false);
    command();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Type a command or search..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        
        <CommandGroup heading="Navigation">
          <CommandItem onSelect={() => runCommand(() => setLocation("/"))}>
            <LayoutDashboard className="mr-2 h-4 w-4" />
            Dashboard
          </CommandItem>
          <CommandItem onSelect={() => runCommand(() => setLocation("/boards"))}>
            <KanbanSquare className="mr-2 h-4 w-4" />
            Boards
          </CommandItem>
          <CommandItem onSelect={() => runCommand(() => setLocation("/tasks"))}>
            <CheckSquare className="mr-2 h-4 w-4" />
            All Tasks
          </CommandItem>
          <CommandItem onSelect={() => runCommand(() => setLocation("/settings"))}>
            <Settings className="mr-2 h-4 w-4" />
            Settings
          </CommandItem>
        </CommandGroup>

        {boards && boards.length > 0 && (
          <CommandGroup heading="Boards">
            {boards.map(board => (
              <CommandItem key={board.id} onSelect={() => runCommand(() => setLocation(`/boards/${board.id}`))}>
                <KanbanSquare className="mr-2 h-4 w-4" style={{ color: board.color }} />
                {board.title}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
